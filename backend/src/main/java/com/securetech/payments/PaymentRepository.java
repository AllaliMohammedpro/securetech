package com.securetech.payments;

import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.securetech.exception.AppException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Repository;

import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutionException;

@Repository
public class PaymentRepository {
    private final Firestore firestore;
    public PaymentRepository(Firestore firestore) { this.firestore = firestore; }
    public String save(String id, Map<String,Object> data) {
        try { firestore.collection("payments").document(id).set(data).get(); return id; }
        catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new AppException("Création du paiement interrompue.", HttpStatus.INTERNAL_SERVER_ERROR); }
        catch (ExecutionException ex) { throw new AppException("Impossible de créer le paiement.", HttpStatus.SERVICE_UNAVAILABLE); }
    }
    public Map<String,Object> find(String id) {
        try {
            DocumentSnapshot doc = firestore.collection("payments").document(id).get().get();
            if (!doc.exists()) throw new AppException("Paiement introuvable.", HttpStatus.NOT_FOUND);
            Map<String,Object> data = new HashMap<>(doc.getData()); data.put("id", doc.getId()); return data;
        } catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new AppException("Lecture du paiement interrompue.", HttpStatus.INTERNAL_SERVER_ERROR); }
        catch (ExecutionException ex) { throw new AppException("Impossible de lire le paiement.", HttpStatus.SERVICE_UNAVAILABLE); }
    }

    public Map<String,Object> findIfExists(String id) {
        try {
            DocumentSnapshot doc = firestore.collection("payments").document(id).get().get();
            if (!doc.exists()) return null;
            Map<String,Object> data = new HashMap<>(doc.getData()); data.put("id", doc.getId()); return data;
        } catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new AppException("Recherche de paiement interrompue.", HttpStatus.INTERNAL_SERVER_ERROR); }
        catch (ExecutionException ex) { throw new AppException("Impossible de vérifier la clé idempotente.", HttpStatus.SERVICE_UNAVAILABLE); }
    }

    public Map<String,Object> findActiveForOrder(String orderId) {
        try {
            var docs = firestore.collection("payments").whereEqualTo("orderId", orderId).get().get().getDocuments();
            for (var doc : docs) {
                String status = doc.getString("status");
                if ("PENDING".equals(status) || "SUCCEEDED".equals(status)) {
                    Map<String,Object> data = new HashMap<>(doc.getData()); data.put("id", doc.getId()); return data;
                }
            }
            return null;
        } catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new AppException("Recherche du paiement interrompue.", HttpStatus.INTERNAL_SERVER_ERROR); }
        catch (ExecutionException ex) { throw new AppException("Impossible de vérifier les paiements de la commande.", HttpStatus.SERVICE_UNAVAILABLE); }
    }

    public void updateStatus(String id, String status, String providerReference) {
        Map<String,Object> update = new HashMap<>(); update.put("status", status); update.put("updatedAt", Timestamp.now());
        if (providerReference != null) update.put("providerReference", providerReference);
        try { firestore.collection("payments").document(id).update(update).get(); }
        catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new AppException("Mise à jour de paiement interrompue.", HttpStatus.INTERNAL_SERVER_ERROR); }
        catch (ExecutionException ex) { throw new AppException("Impossible de mettre à jour le paiement.", HttpStatus.SERVICE_UNAVAILABLE); }
    }
}
