package com.securetech.orders;

import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.securetech.exception.AppException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutionException;

/**
 * Gestion atomique du stock du catalogue (cahier F3.4, F3.6, S3.3).
 * Chaque opération est une transaction Firestore : lecture de tous les produits, puis écriture.
 * Deux commandes simultanées ne peuvent donc jamais rendre le stock négatif.
 */
@Service
public class StockService {

    /** Une ligne de commande : produit et quantité. */
    public record StockLine(String productId, int quantity) {}

    private final Firestore firestore;

    public StockService(Firestore firestore) {
        this.firestore = firestore;
    }

    /** Retire les quantités du stock ; refuse (409) si un produit n'en a pas assez. Tout ou rien. */
    public void reserve(List<StockLine> lines) {
        apply(lines, -1);
    }

    /** Remet les quantités en stock (annulation de commande). */
    public void release(List<StockLine> lines) {
        apply(lines, +1);
    }

    private void apply(List<StockLine> lines, int sign) {
        Map<String, Integer> totals = new LinkedHashMap<>();
        for (StockLine line : lines) {
            if (line.quantity() <= 0) throw new AppException("Quantité invalide.", HttpStatus.BAD_REQUEST);
            totals.merge(line.productId(), line.quantity(), Integer::sum);
        }
        if (totals.isEmpty()) return;
        try {
            firestore.runTransaction(tx -> {
                List<DocumentReference> refs = new ArrayList<>();
                List<DocumentSnapshot> snapshots = new ArrayList<>();
                for (String productId : totals.keySet()) {
                    DocumentReference ref = firestore.collection("products").document(productId);
                    refs.add(ref);
                    snapshots.add(tx.get(ref).get());
                }
                int index = 0;
                List<Map<String, Object>> updates = new ArrayList<>();
                for (Map.Entry<String, Integer> entry : totals.entrySet()) {
                    DocumentSnapshot snapshot = snapshots.get(index++);
                    if (!snapshot.exists()) throw new AppException("Un produit du panier n'existe plus.", HttpStatus.CONFLICT);
                    Object raw = snapshot.get("stock");
                    long current = raw instanceof Number n ? n.longValue() : 0L;
                    long next = current + (long) sign * entry.getValue();
                    if (next < 0) throw new AppException("Le stock est insuffisant pour un produit du panier.", HttpStatus.CONFLICT);
                    Map<String, Object> update = new LinkedHashMap<>();
                    update.put("stock", next);
                    update.put("available", next > 0);
                    update.put("updatedAt", System.currentTimeMillis());
                    updates.add(update);
                }
                for (int i = 0; i < refs.size(); i++) tx.update(refs.get(i), updates.get(i));
                return null;
            }).get();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new AppException("Mise à jour du stock interrompue.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (ExecutionException ex) {
            for (Throwable cause = ex.getCause(); cause != null; cause = cause.getCause()) {
                if (cause instanceof AppException app) throw app;
            }
            throw new AppException("Stock momentanément indisponible.", HttpStatus.SERVICE_UNAVAILABLE);
        }
    }
}
