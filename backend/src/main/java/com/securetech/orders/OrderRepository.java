package com.securetech.orders;

import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QueryDocumentSnapshot;
import com.securetech.exception.AppException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Repository;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutionException;

@Repository
public class OrderRepository {
    private final Firestore firestore;
    public OrderRepository(Firestore firestore) { this.firestore = firestore; }

    public String create(Map<String, Object> data) {
        DocumentReference ref = firestore.collection("orders").document();
        try { ref.set(data).get(); return ref.getId(); }
        catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new AppException("Création de la commande interrompue.", HttpStatus.INTERNAL_SERVER_ERROR); }
        catch (ExecutionException ex) { throw new AppException("Impossible de créer la commande.", HttpStatus.SERVICE_UNAVAILABLE); }
    }

    /** Crée la commande sous un identifiant imposé (idempotence). Retourne false si elle existe déjà. */
    public boolean createWithId(String id, Map<String, Object> data) {
        try { firestore.collection("orders").document(id).create(data).get(); return true; }
        catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new AppException("Création de la commande interrompue.", HttpStatus.INTERNAL_SERVER_ERROR); }
        catch (ExecutionException ex) {
            if (ex.getCause() instanceof com.google.api.gax.rpc.AlreadyExistsException) return false;
            throw new AppException("Impossible de créer la commande.", HttpStatus.SERVICE_UNAVAILABLE);
        }
    }

    /** Retourne la commande si elle existe, sinon null. */
    public Map<String, Object> findIfExists(String id) {
        try {
            DocumentSnapshot snapshot = firestore.collection("orders").document(id).get().get();
            if (!snapshot.exists()) return null;
            Map<String, Object> data = new HashMap<>(snapshot.getData()); data.put("id", snapshot.getId()); return data;
        } catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new AppException("Lecture de la commande interrompue.", HttpStatus.INTERNAL_SERVER_ERROR); }
        catch (ExecutionException ex) { throw new AppException("Impossible de lire la commande.", HttpStatus.SERVICE_UNAVAILABLE); }
    }

    /** Change le statut seulement si le statut actuel est celui attendu (transaction). Retourne false sinon. */
    public boolean updateStatusIfCurrent(String id, String expected, String next) {
        DocumentReference ref = firestore.collection("orders").document(id);
        try {
            return firestore.runTransaction(tx -> {
                DocumentSnapshot snapshot = tx.get(ref).get();
                if (!snapshot.exists() || !expected.equals(snapshot.getString("status"))) return false;
                tx.update(ref, Map.of("status", next, "updatedAt", Timestamp.now()));
                return true;
            }).get();
        } catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new AppException("Mise à jour de commande interrompue.", HttpStatus.INTERNAL_SERVER_ERROR); }
        catch (ExecutionException ex) { throw new AppException("Impossible de mettre à jour la commande.", HttpStatus.SERVICE_UNAVAILABLE); }
    }

    public Map<String, Object> find(String id) {
        try {
            DocumentSnapshot snapshot = firestore.collection("orders").document(id).get().get();
            if (!snapshot.exists()) throw new AppException("Commande introuvable.", HttpStatus.NOT_FOUND);
            Map<String, Object> data = new HashMap<>(snapshot.getData()); data.put("id", snapshot.getId()); return data;
        } catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new AppException("Lecture de la commande interrompue.", HttpStatus.INTERNAL_SERVER_ERROR); }
        catch (ExecutionException ex) { throw new AppException("Impossible de lire la commande.", HttpStatus.SERVICE_UNAVAILABLE); }
    }

    public List<Map<String, Object>> findByUser(String userId) {
        try {
            List<Map<String, Object>> result = new ArrayList<>();
            for (QueryDocumentSnapshot doc : firestore.collection("orders").whereEqualTo("userId", userId).get().get().getDocuments()) {
                Map<String, Object> data = new HashMap<>(doc.getData()); data.put("id", doc.getId()); result.add(data);
            }
            return result;
        } catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new AppException("Lecture des commandes interrompue.", HttpStatus.INTERNAL_SERVER_ERROR); }
        catch (ExecutionException ex) { throw new AppException("Impossible de lire les commandes.", HttpStatus.SERVICE_UNAVAILABLE); }
    }

    public List<Map<String, Object>> findAll() {
        try {
            List<Map<String, Object>> result = new ArrayList<>();
            for (QueryDocumentSnapshot doc : firestore.collection("orders").limit(200).get().get().getDocuments()) {
                Map<String, Object> data = new HashMap<>(doc.getData()); data.put("id", doc.getId()); result.add(data);
            }
            return result;
        } catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new AppException("Lecture des commandes interrompue.", HttpStatus.INTERNAL_SERVER_ERROR); }
        catch (ExecutionException ex) { throw new AppException("Impossible de lire les commandes.", HttpStatus.SERVICE_UNAVAILABLE); }
    }

    public void updateStatus(String id, String status) {
        try { firestore.collection("orders").document(id).update(Map.of("status", status, "updatedAt", Timestamp.now())).get(); }
        catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new AppException("Mise à jour de commande interrompue.", HttpStatus.INTERNAL_SERVER_ERROR); }
        catch (ExecutionException ex) { throw new AppException("Impossible de mettre à jour la commande.", HttpStatus.SERVICE_UNAVAILABLE); }
    }

    public Firestore firestore() { return firestore; }
}
