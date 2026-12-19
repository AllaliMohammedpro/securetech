package com.securetech.categories.repository;

import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QueryDocumentSnapshot;
import com.securetech.categories.model.CategoryDocument;
import com.securetech.config.FirestoreConfig;
import com.securetech.exception.AppException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Repository;

import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;

/**
 * Accès Firestore pour la collection "categories" (mode mémoire pour la CI hors-ligne).
 * Le nombre de catégories est borné : la liste est lue en une seule requête plafonnée.
 */
@Repository
public class FirestoreCategoryRepository {

    private static final Logger log = LoggerFactory.getLogger(FirestoreCategoryRepository.class);
    private static final String COLLECTION = "categories";
    public static final int MAX_CATEGORIES = 200;

    private final Firestore firestore;
    private final ConcurrentHashMap<String, CategoryDocument> memory = new ConcurrentHashMap<>();

    public FirestoreCategoryRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    public CategoryDocument save(CategoryDocument category) {
        if (FirestoreConfig.isOfflineMode()) {
            memory.put(category.getId(), category);
            return category;
        }
        try {
            firestore.collection(COLLECTION).document(category.getId()).set(category).get();
            return category;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (ExecutionException e) {
            throw unavailable(e);
        }
    }

    public Optional<CategoryDocument> findById(String id) {
        if (FirestoreConfig.isOfflineMode()) {
            return Optional.ofNullable(memory.get(id));
        }
        try {
            DocumentSnapshot snapshot = firestore.collection(COLLECTION).document(id).get().get();
            return snapshot.exists() ? Optional.ofNullable(snapshot.toObject(CategoryDocument.class)) : Optional.empty();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (ExecutionException e) {
            throw unavailable(e);
        }
    }

    public List<CategoryDocument> findAll() {
        if (FirestoreConfig.isOfflineMode()) {
            return memory.values().stream()
                    .sorted(Comparator.comparing(CategoryDocument::getNameLower))
                    .limit(MAX_CATEGORIES).toList();
        }
        try {
            List<QueryDocumentSnapshot> docs = firestore.collection(COLLECTION)
                    .orderBy("nameLower").limit(MAX_CATEGORIES).get().get().getDocuments();
            return docs.stream().map(d -> d.toObject(CategoryDocument.class)).toList();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (ExecutionException e) {
            throw unavailable(e);
        }
    }

    /** Vrai si une catégorie porte ce nom (comparaison en minuscules, requête typée). */
    public boolean existsByNameLower(String nameLower) {
        if (FirestoreConfig.isOfflineMode()) {
            return memory.values().stream().anyMatch(c -> nameLower.equals(c.getNameLower()));
        }
        try {
            return !firestore.collection(COLLECTION).whereEqualTo("nameLower", nameLower).limit(1)
                    .get().get().isEmpty();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (ExecutionException e) {
            throw unavailable(e);
        }
    }

    public void deleteById(String id) {
        if (FirestoreConfig.isOfflineMode()) {
            memory.remove(id);
            return;
        }
        try {
            firestore.collection(COLLECTION).document(id).delete().get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (ExecutionException e) {
            throw unavailable(e);
        }
    }

    private static AppException unavailable() {
        return new AppException("Service des catégories momentanément indisponible.", HttpStatus.SERVICE_UNAVAILABLE);
    }

    private static AppException unavailable(ExecutionException e) {
        Throwable cause = e.getCause() == null ? e : e.getCause();
        log.error("[AppSec] Échec de la requête Firestore sur les catégories : {}", cause.toString());
        return unavailable();
    }
}
