package com.securetech.cart;

import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QueryDocumentSnapshot;
import com.google.cloud.firestore.Transaction;
import com.google.api.core.ApiFuture;
import com.securetech.exception.AppException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Repository;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutionException;

@Repository
public class CartRepository {
    private static final String COLLECTION = "carts";
    private final Firestore firestore;

    public CartRepository(Firestore firestore) { this.firestore = firestore; }

    public List<Map<String, Object>> findItems(String userId) {
        try {
            List<Map<String, Object>> result = new ArrayList<>();
            for (QueryDocumentSnapshot doc : cartRef(userId).collection("items").get().get().getDocuments()) {
                Map<String, Object> item = new HashMap<>(doc.getData());
                item.put("productId", doc.getId());
                result.add(item);
            }
            return result;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new AppException("Lecture du panier interrompue.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (ExecutionException ex) {
            throw new AppException("Impossible de lire le panier.", HttpStatus.SERVICE_UNAVAILABLE);
        }
    }

    public Map<String, Object> setQuantity(String userId, String productId, int quantity) {
        DocumentReference cart = cartRef(userId);
        DocumentReference item = cart.collection("items").document(productId);
        try {
            return firestore.runTransaction(tx -> {
                Timestamp now = Timestamp.now();
                tx.set(cart, Map.of("userId", userId, "updatedAt", now));
                Map<String, Object> value = Map.of("quantity", quantity, "updatedAt", now);
                tx.set(item, value);
                return value;
            }).get();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new AppException("Mise à jour du panier interrompue.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (ExecutionException ex) {
            throw new AppException("Impossible de mettre à jour le panier.", HttpStatus.SERVICE_UNAVAILABLE);
        }
    }

    public void remove(String userId, String productId) {
        try { cartRef(userId).collection("items").document(productId).delete().get(); }
        catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new AppException("Suppression du panier interrompue.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (ExecutionException ex) { throw new AppException("Impossible de modifier le panier.", HttpStatus.SERVICE_UNAVAILABLE); }
    }

    public void clear(String userId) {
        try {
            List<ApiFuture<com.google.cloud.firestore.WriteResult>> deletes = new ArrayList<>();
            for (QueryDocumentSnapshot doc : cartRef(userId).collection("items").get().get().getDocuments()) deletes.add(doc.getReference().delete());
            for (ApiFuture<com.google.cloud.firestore.WriteResult> delete : deletes) delete.get();
            cartRef(userId).set(Map.of("userId", userId, "updatedAt", Timestamp.now())).get();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new AppException("Vidage du panier interrompu.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (ExecutionException ex) { throw new AppException("Impossible de vider le panier.", HttpStatus.SERVICE_UNAVAILABLE); }
    }

    private DocumentReference cartRef(String userId) { return firestore.collection(COLLECTION).document(userId); }
}
