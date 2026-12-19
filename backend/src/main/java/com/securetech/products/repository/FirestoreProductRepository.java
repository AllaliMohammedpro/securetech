package com.securetech.products.repository;

import com.google.cloud.firestore.CollectionReference;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Query;
import com.google.cloud.firestore.QueryDocumentSnapshot;
import com.securetech.config.FirestoreConfig;
import com.securetech.exception.AppException;
import com.securetech.products.model.ProductDocument;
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
 * Accès Firestore pour la collection "products".
 * Garanties AppSec :
 * 1. Requêtes typées (whereEqualTo, whereGreaterThanOrEqualTo) : aucune concaténation de chaîne.
 * 2. Pagination par curseur avec limite plafonnée côté service.
 * 3. Mode mémoire pour la CI hors-ligne.
 */
@Repository
public class FirestoreProductRepository {

    private static final Logger log = LoggerFactory.getLogger(FirestoreProductRepository.class);
    private static final String COLLECTION = "products";
    private static final String FIELD_NAME_LOWER = "nameLower";
    private static final String FIELD_PRICE = "priceCents";
    private static final char SURROGATE_START = '\uD800';
    private static final int MAX_BRAND_SCAN = 1000;
    private static final int MAX_FILTER_SCAN = 1000;

    private final Firestore firestore;
    private final ConcurrentHashMap<String, ProductDocument> memoryProducts = new ConcurrentHashMap<>();

    public FirestoreProductRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    public ProductDocument save(ProductDocument product) {
        if (FirestoreConfig.isOfflineMode()) {
            memoryProducts.put(product.getId(), product);
            return product;
        }
        try {
            firestore.collection(COLLECTION).document(product.getId()).set(product).get();
            return product;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (ExecutionException e) {
            throw unavailable(e);
        }
    }

    public Optional<ProductDocument> findById(String id) {
        if (FirestoreConfig.isOfflineMode()) {
            return Optional.ofNullable(memoryProducts.get(id));
        }
        try {
            DocumentSnapshot snapshot = firestore.collection(COLLECTION).document(id).get().get();
            return snapshot.exists() ? Optional.ofNullable(snapshot.toObject(ProductDocument.class)) : Optional.empty();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (ExecutionException e) {
            throw unavailable(e);
        }
    }

    public void deleteById(String id) {
        if (FirestoreConfig.isOfflineMode()) {
            memoryProducts.remove(id);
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

    /**
     * Marques distinctes du catalogue, triées. Lecture plafonnée (seul le champ "brand" est chargé).
     */
    public List<String> findDistinctBrands() {
        if (FirestoreConfig.isOfflineMode()) {
            return memoryProducts.values().stream().map(ProductDocument::getBrand)
                    .filter(b -> b != null && !b.isBlank()).distinct().sorted().limit(MAX_BRAND_SCAN).toList();
        }
        try {
            return firestore.collection(COLLECTION).select("brand").limit(MAX_BRAND_SCAN).get().get().getDocuments()
                    .stream().map(d -> d.getString("brand"))
                    .filter(b -> b != null && !b.isBlank()).distinct().sorted().toList();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (ExecutionException e) {
            throw unavailable(e);
        }
    }

    /**
     * Met à jour uniquement la note moyenne et le nombre d'avis (sans réécrire le document produit).
     * Sans effet si le produit n'existe plus.
     */
    public void updateRating(String id, double average, int count) {
        if (FirestoreConfig.isOfflineMode()) {
            ProductDocument product = memoryProducts.get(id);
            if (product != null) {
                product.setRatingAverage(average);
                product.setRatingCount(count);
            }
            return;
        }
        try {
            DocumentReference ref = firestore.collection(COLLECTION).document(id);
            if (ref.get().get().exists()) {
                ref.update("ratingAverage", average, "ratingCount", count).get();
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (ExecutionException e) {
            throw unavailable(e);
        }
    }

    public boolean existsByCategory(String category) {
        if (FirestoreConfig.isOfflineMode()) {
            return memoryProducts.values().stream().anyMatch(p -> category.equals(p.getCategory()));
        }
        try {
            return !firestore.collection(COLLECTION).whereEqualTo("category", category).limit(1)
                    .get().get().isEmpty();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (ExecutionException e) {
            throw unavailable(e);
        }
    }

    public ProductPage search(ProductSearchCriteria criteria, int limit, String cursorId) {
        if (FirestoreConfig.isOfflineMode()) {
            return searchInMemory(criteria, limit, cursorId);
        }
        try {
            CollectionReference collection = firestore.collection(COLLECTION);
            if (criteria.category() != null || criteria.brand() != null) {
                return searchWithEqualityFilters(collection, criteria, limit, cursorId);
            }
            Query query = buildQuery(collection, criteria);
            if (cursorId != null) {
                DocumentSnapshot cursor = collection.document(cursorId).get().get();
                if (cursor.exists()) {
                    query = query.startAfter(cursor);
                }
            }
            List<QueryDocumentSnapshot> documents = query.limit(limit).get().get().getDocuments();
            List<ProductDocument> items = documents.stream()
                    .map(d -> d.toObject(ProductDocument.class))
                    .filter(p -> matchesPrefix(p, criteria) && matchesPrice(p, criteria))
                    .toList();
            String nextCursor = documents.size() >= limit ? documents.get(documents.size() - 1).getId() : null;
            return new ProductPage(items, nextCursor);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (ExecutionException e) {
            throw unavailable(e);
        }
    }

    /**
     * Filtre par catégorie et/ou marque : la requête Firestore ne porte que sur des égalités, qui n'exigent
     * aucun index composite (les index de champ simple suffisent). Le tri (nom ou prix), le préfixe de nom et
     * la fourchette de prix sont appliqués en mémoire sur au plus MAX_FILTER_SCAN produits, puis la page est
     * découpée. Les documents sans "nameLower" (ancien format) sont ignorés, comme dans le catalogue complet.
     */
    private ProductPage searchWithEqualityFilters(CollectionReference collection, ProductSearchCriteria c,
                                                  int limit, String cursorId)
            throws InterruptedException, ExecutionException {
        Query query = collection;
        if (c.category() != null) {
            query = query.whereEqualTo("category", c.category());
        }
        if (c.brand() != null) {
            query = query.whereEqualTo("brand", c.brand());
        }
        boolean sortByPrice = c.queryPrefix() == null && (c.minPriceCents() != null || c.maxPriceCents() != null);
        Comparator<ProductDocument> order = sortByPrice
                ? Comparator.comparingLong(ProductDocument::getPriceCents)
                : Comparator.comparing(ProductDocument::getNameLower);
        List<ProductDocument> sorted = query.limit(MAX_FILTER_SCAN).get().get().getDocuments().stream()
                .map(FirestoreProductRepository::toProductOrNull)
                .filter(p -> p != null && p.getNameLower() != null && p.getId() != null)
                .filter(p -> matchesPrefix(p, c) && matchesPrice(p, c))
                .sorted(order.thenComparing(ProductDocument::getId))
                .toList();
        return paginate(sorted, limit, cursorId);
    }

    private static ProductDocument toProductOrNull(QueryDocumentSnapshot snapshot) {
        try {
            return snapshot.toObject(ProductDocument.class);
        } catch (RuntimeException e) {
            log.warn("[AppSec] Document produit {} ignoré (format inattendu).", snapshot.getId());
            return null;
        }
    }

    /**
     * Firestore n'autorise qu'un tri principal : le préfixe de nom impose le tri par nom,
     * donc le filtre de prix est alors appliqué sur la page lue (voir matchesPrice).
     * Cette requête ne reçoit jamais de filtre catégorie/marque (voir searchWithEqualityFilters).
     */
    private Query buildQuery(CollectionReference collection, ProductSearchCriteria c) {
        Query query = collection;
        if (c.queryPrefix() != null) {
            query = query.whereGreaterThanOrEqualTo(FIELD_NAME_LOWER, c.queryPrefix());
            String upperBound = prefixUpperBound(c.queryPrefix());
            if (upperBound != null) {
                query = query.whereLessThan(FIELD_NAME_LOWER, upperBound);
            }
            return query.orderBy(FIELD_NAME_LOWER);
        }
        if (c.minPriceCents() != null || c.maxPriceCents() != null) {
            if (c.minPriceCents() != null) {
                query = query.whereGreaterThanOrEqualTo(FIELD_PRICE, c.minPriceCents());
            }
            if (c.maxPriceCents() != null) {
                query = query.whereLessThanOrEqualTo(FIELD_PRICE, c.maxPriceCents());
            }
            return query.orderBy(FIELD_PRICE);
        }
        return query.orderBy(FIELD_NAME_LOWER);
    }

    private ProductPage searchInMemory(ProductSearchCriteria c, int limit, String cursorId) {
        List<ProductDocument> sorted = memoryProducts.values().stream()
                .filter(p -> c.category() == null || c.category().equals(p.getCategory()))
                .filter(p -> c.brand() == null || c.brand().equals(p.getBrand()))
                .filter(p -> matchesPrefix(p, c))
                .filter(p -> matchesPrice(p, c))
                .sorted(Comparator.comparing(ProductDocument::getNameLower))
                .toList();
        return paginate(sorted, limit, cursorId);
    }

    private static ProductPage paginate(List<ProductDocument> sorted, int limit, String cursorId) {
        int start = 0;
        if (cursorId != null) {
            for (int i = 0; i < sorted.size(); i++) {
                if (sorted.get(i).getId().equals(cursorId)) {
                    start = i + 1;
                    break;
                }
            }
        }
        int end = Math.min(start + limit, sorted.size());
        List<ProductDocument> items = sorted.subList(start, end);
        String nextCursor = end < sorted.size() ? items.get(items.size() - 1).getId() : null;
        return new ProductPage(items, nextCursor);
    }

    /**
     * Borne exclusive d'une recherche par préfixe : le dernier caractère est incrémenté.
     * Retourne null si l'incrément sortirait de la plage sûre (le filtre startsWith prend alors le relais).
     */
    private static String prefixUpperBound(String prefix) {
        char last = prefix.charAt(prefix.length() - 1);
        if (last >= SURROGATE_START) {
            return null;
        }
        return prefix.substring(0, prefix.length() - 1) + (char) (last + 1);
    }

    private static boolean matchesPrefix(ProductDocument p, ProductSearchCriteria c) {
        return c.queryPrefix() == null
                || (p.getNameLower() != null && p.getNameLower().startsWith(c.queryPrefix()));
    }

    private static boolean matchesPrice(ProductDocument p, ProductSearchCriteria c) {
        return (c.minPriceCents() == null || p.getPriceCents() >= c.minPriceCents())
                && (c.maxPriceCents() == null || p.getPriceCents() <= c.maxPriceCents());
    }

    private static AppException unavailable() {
        return new AppException("Service du catalogue momentanément indisponible.", HttpStatus.SERVICE_UNAVAILABLE);
    }

    private static AppException unavailable(ExecutionException e) {
        Throwable cause = e.getCause() == null ? e : e.getCause();
        log.error("[AppSec] Échec de la requête Firestore sur le catalogue : {}", cause.toString());
        return unavailable();
    }
}
