package com.securetech.products.service;

import com.securetech.categories.repository.FirestoreCategoryRepository;
import com.securetech.exception.BusinessRuleException;
import com.securetech.exception.ResourceNotFoundException;
import com.securetech.products.dto.ProductDto;
import com.securetech.products.dto.ProductPageResponse;
import com.securetech.products.dto.ProductRequest;
import com.securetech.products.model.ProductDocument;
import com.securetech.products.repository.FirestoreProductRepository;
import com.securetech.products.repository.ProductPage;
import com.securetech.products.repository.ProductSearchCriteria;
import com.securetech.security.CurrentUser;
import com.securetech.security.InputSanitizer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Logique métier du catalogue produits.
 * Garanties AppSec :
 * 1. Toutes les entrées de recherche sont validées, normalisées et plafonnées avant la requête.
 * 2. Les textes saisis par l'administrateur sont nettoyés (XSS stocké).
 * 3. Les identifiants sont contrôlés (UUID) avant tout accès à la base.
 * 4. Les prix sont manipulés en centimes entiers.
 */
@Service
public class ProductService {

    private static final Logger log = LoggerFactory.getLogger(ProductService.class);
    private static final int MAX_LIMIT = 50;
    private static final int MAX_QUERY_LENGTH = 50;
    private static final Pattern UUID_PATTERN =
            Pattern.compile("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$");
    private static final Pattern FILTER_VALUE = Pattern.compile("^[\\p{L}0-9 &'.-]{1,50}$");

    private final FirestoreProductRepository repository;
    private final FirestoreCategoryRepository categories;

    public ProductService(FirestoreProductRepository repository, FirestoreCategoryRepository categories) {
        this.repository = repository;
        this.categories = categories;
    }

    public ProductPageResponse search(String q, String category, String brand,
                                      BigDecimal minPrice, BigDecimal maxPrice,
                                      int limit, String cursor) {
        int safeLimit = Math.min(Math.max(limit, 1), MAX_LIMIT);
        Long minCents = toCentsOrNull(minPrice);
        Long maxCents = toCentsOrNull(maxPrice);
        if (minCents != null && maxCents != null && minCents > maxCents) {
            throw new BusinessRuleException("Le prix minimum ne peut pas dépasser le prix maximum.", HttpStatus.BAD_REQUEST);
        }
        ProductSearchCriteria criteria = new ProductSearchCriteria(
                normalizeQuery(q),
                normalizeFilter(category, "catégorie"),
                normalizeFilter(brand, "marque"),
                minCents,
                maxCents);
        String safeCursor = cursor != null && UUID_PATTERN.matcher(cursor).matches() ? cursor : null;

        ProductPage page = repository.search(criteria, safeLimit, safeCursor);
        List<ProductDto> dtos = page.items().stream().map(this::toDto).toList();
        return new ProductPageResponse(dtos, page.nextCursor(), page.nextCursor() != null, dtos.size());
    }

    /** Marques présentes au catalogue (liste dérivée des produits : pas de marque sans produit). */
    public List<String> listBrands() {
        return repository.findDistinctBrands();
    }

    /**
     * Rafraîchit la note moyenne affichée dans le catalogue. Appelé par le module avis ;
     * l'identifiant et les valeurs sont contrôlés avant écriture.
     */
    public void updateRating(String productId, double average, long count) {
        if (productId == null || !UUID_PATTERN.matcher(productId).matches()) {
            return;
        }
        double safeAverage = Math.min(5.0, Math.max(0.0, average));
        int safeCount = (int) Math.min(Integer.MAX_VALUE, Math.max(0L, count));
        repository.updateRating(productId, safeAverage, safeCount);
    }

    public ProductDto getById(String id) {
        return toDto(findOrThrow(id));
    }

    public ProductDto create(CurrentUser admin, ProductRequest request) {
        long now = System.currentTimeMillis();
        ProductDocument product = new ProductDocument();
        product.setId(UUID.randomUUID().toString());
        product.setCreatedAt(now);
        apply(product, request, now);
        repository.save(product);
        log.info("[AppSec] Produit [{}] créé par l'administrateur [{}]", product.getId(), admin.getId());
        return toDto(product);
    }

    public ProductDto update(CurrentUser admin, String id, ProductRequest request) {
        ProductDocument product = findOrThrow(id);
        apply(product, request, System.currentTimeMillis());
        repository.save(product);
        log.info("[AppSec] Produit [{}] modifié par l'administrateur [{}]", product.getId(), admin.getId());
        return toDto(product);
    }

    public void delete(CurrentUser admin, String id) {
        ProductDocument product = findOrThrow(id);
        repository.deleteById(product.getId());
        log.info("[AppSec] Produit [{}] supprimé par l'administrateur [{}]", product.getId(), admin.getId());
    }

    private ProductDocument findOrThrow(String id) {
        if (id == null || !UUID_PATTERN.matcher(id).matches()) {
            throw new ResourceNotFoundException("Produit", String.valueOf(id));
        }
        return repository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Produit", id));
    }

    private void apply(ProductDocument product, ProductRequest request, long now) {
        String name = InputSanitizer.sanitize(request.name());
        String description = InputSanitizer.sanitize(request.description());
        if (name.isEmpty() || description.isEmpty()) {
            throw new BusinessRuleException("Le nom et la description doivent contenir du texte valide.", HttpStatus.BAD_REQUEST);
        }
        product.setName(name);
        product.setNameLower(name.toLowerCase(Locale.ROOT));
        product.setDescription(description);
        String category = InputSanitizer.sanitize(request.category());
        // Une catégorie inchangée (produit existant) reste acceptée ; toute autre doit exister dans le référentiel (F2.5).
        if (!category.equals(product.getCategory()) && !categories.existsByNameLower(category.toLowerCase(Locale.ROOT))) {
            throw new BusinessRuleException("Catégorie inconnue : créez-la d'abord dans la gestion des catégories.", HttpStatus.BAD_REQUEST);
        }
        product.setCategory(category);
        product.setBrand(InputSanitizer.sanitize(request.brand()));
        product.setPriceCents(request.price().movePointRight(2).longValueExact());
        product.setPrice(request.price().doubleValue());
        if (request.originalPrice() == null) {
            product.setOriginalPriceCents(null);
        } else {
            if (request.originalPrice().compareTo(request.price()) <= 0) {
                throw new BusinessRuleException("L'ancien prix doit être supérieur au prix actuel.", HttpStatus.BAD_REQUEST);
            }
            product.setOriginalPriceCents(request.originalPrice().movePointRight(2).longValueExact());
        }
        product.setStock(request.stock());
        product.setAvailable(request.stock() > 0);
        product.setImageUrl(request.imageUrl() == null ? "" : request.imageUrl());
        product.setUpdatedAt(now);
    }

    private ProductDto toDto(ProductDocument p) {
        return new ProductDto(
                p.getId(), p.getName(), p.getDescription(), p.getCategory(), p.getBrand(),
                BigDecimal.valueOf(p.getPriceCents(), 2),
                p.getOriginalPriceCents() == null ? null : BigDecimal.valueOf(p.getOriginalPriceCents(), 2),
                p.getStock(), p.getImageUrl(),
                p.getRatingAverage(), p.getRatingCount());
    }

    private static String normalizeQuery(String q) {
        if (q == null || q.isBlank()) {
            return null;
        }
        String cleaned = InputSanitizer.sanitize(q).toLowerCase(Locale.ROOT);
        if (cleaned.isEmpty()) {
            return null;
        }
        return cleaned.length() > MAX_QUERY_LENGTH ? cleaned.substring(0, MAX_QUERY_LENGTH) : cleaned;
    }

    private static String normalizeFilter(String value, String label) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        if (!FILTER_VALUE.matcher(trimmed).matches()) {
            throw new BusinessRuleException("Filtre " + label + " invalide.", HttpStatus.BAD_REQUEST);
        }
        return trimmed;
    }

    private static Long toCentsOrNull(BigDecimal price) {
        if (price == null) {
            return null;
        }
        if (price.signum() < 0 || price.compareTo(new BigDecimal("1000000")) > 0) {
            throw new BusinessRuleException("Prix de filtre invalide.", HttpStatus.BAD_REQUEST);
        }
        return price.movePointRight(2).setScale(0, java.math.RoundingMode.HALF_UP).longValueExact();
    }
}
