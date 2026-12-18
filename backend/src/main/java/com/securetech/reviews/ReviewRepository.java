package com.securetech.reviews;

import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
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
public class ReviewRepository {
    private final Firestore firestore;
    public ReviewRepository(Firestore firestore) { this.firestore = firestore; }

    public List<Map<String,Object>> findByProduct(String productId) {
        try {
            List<Map<String,Object>> result = new ArrayList<>();
            for (QueryDocumentSnapshot doc : firestore.collection("reviews").whereEqualTo("productId", productId)
                    .limit(100).get().get().getDocuments()) {
                Map<String,Object> data = new HashMap<>(doc.getData()); data.put("id", doc.getId()); result.add(data);
            }
            return result;
        } catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new AppException("Lecture des avis interrompue.", HttpStatus.INTERNAL_SERVER_ERROR); }
        catch (ExecutionException ex) { throw new AppException("Impossible de lire les avis.", HttpStatus.SERVICE_UNAVAILABLE); }
    }

    public void create(String id, Map<String,Object> data) {
        try { firestore.collection("reviews").document(id).create(data).get(); }
        catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new AppException("Création de l'avis interrompue.", HttpStatus.INTERNAL_SERVER_ERROR); }
        catch (ExecutionException ex) { throw new AppException("Un avis existe déjà pour ce produit.", HttpStatus.CONFLICT); }
    }

    public void delete(String id) {
        try { firestore.collection("reviews").document(id).delete().get(); }
        catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new AppException("Suppression de l'avis interrompue.", HttpStatus.INTERNAL_SERVER_ERROR); }
        catch (ExecutionException ex) { throw new AppException("Impossible de supprimer l'avis.", HttpStatus.SERVICE_UNAVAILABLE); }
    }

    public Map<String,Object> findById(String id) {
        try {
            var doc = firestore.collection("reviews").document(id).get().get();
            if (!doc.exists()) throw new AppException("Avis introuvable.", HttpStatus.NOT_FOUND);
            Map<String,Object> data = new HashMap<>(doc.getData()); data.put("id", doc.getId()); return data;
        } catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new AppException("Lecture de l'avis interrompue.", HttpStatus.INTERNAL_SERVER_ERROR); }
        catch (ExecutionException ex) { throw new AppException("Impossible de lire l'avis.", HttpStatus.SERVICE_UNAVAILABLE); }
    }

    public Map<String,Object> findIfExists(String id) {
        try {
            var doc = firestore.collection("reviews").document(id).get().get();
            if (!doc.exists()) return null;
            Map<String,Object> data = new HashMap<>(doc.getData()); data.put("id", doc.getId()); return data;
        } catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new AppException("Lecture de l'avis interrompue.", HttpStatus.INTERNAL_SERVER_ERROR); }
        catch (ExecutionException ex) { throw new AppException("Impossible de lire l'avis.", HttpStatus.SERVICE_UNAVAILABLE); }
    }
}
