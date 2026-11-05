package com.securetech.products.service;

import com.google.cloud.Timestamp;
import com.securetech.exception.ResourceNotFoundException;
import com.securetech.products.dto.ProductCategoryResponse;
import com.securetech.products.dto.ProductCreateRequest;
import com.securetech.products.dto.ProductResponse;
import com.securetech.products.model.ProductDocument;
import com.securetech.products.repository.FirestoreProductRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Implémentation du service des produits électroniques SecureTech.
 */
@Service
public class ProductServiceImpl implements ProductService {

    private static final Logger log = LoggerFactory.getLogger(ProductServiceImpl.class);

    private final FirestoreProductRepository productRepository;

    public ProductServiceImpl(FirestoreProductRepository productRepository) {
        this.productRepository = productRepository;
    }

    @Override
    public List<ProductResponse> getProducts(String category, String search, Boolean featured,
                                            Double minPrice, Double maxPrice, String sortBy) {
        List<ProductDocument> docs = productRepository.findAll();

        return docs.stream()
                .filter(p -> {
                    if (category != null && !category.trim().isEmpty() && !"all".equalsIgnoreCase(category)) {
                        if (!category.equalsIgnoreCase(p.getCategory())) {
                            return false;
                        }
                    }
                    if (featured != null && p.isFeatured() != featured) {
                        return false;
                    }
                    if (minPrice != null && (p.getPrice() == null || p.getPrice() < minPrice)) {
                        return false;
                    }
                    if (maxPrice != null && (p.getPrice() == null || p.getPrice() > maxPrice)) {
                        return false;
                    }
                    if (search != null && !search.trim().isEmpty()) {
                        String query = search.trim().toLowerCase();
                        boolean matchName = p.getName() != null && p.getName().toLowerCase().contains(query);
                        boolean matchBrand = p.getBrand() != null && p.getBrand().toLowerCase().contains(query);
                        boolean matchDesc = p.getDescription() != null && p.getDescription().toLowerCase().contains(query);
                        return matchName || matchBrand || matchDesc;
                    }
                    return true;
                })
                .sorted(getComparator(sortBy))
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    private Comparator<ProductDocument> getComparator(String sortBy) {
        if ("price_asc".equalsIgnoreCase(sortBy)) {
            return Comparator.comparing(p -> p.getPrice() != null ? p.getPrice() : 0.0);
        } else if ("price_desc".equalsIgnoreCase(sortBy)) {
            return Comparator.comparing((ProductDocument p) -> p.getPrice() != null ? p.getPrice() : 0.0).reversed();
        } else if ("rating".equalsIgnoreCase(sortBy)) {
            return Comparator.comparing((ProductDocument p) -> p.getRating() != null ? p.getRating() : 0.0).reversed();
        }
        // Par défaut : du plus récent au plus ancien ou selon le badge
        return (p1, p2) -> {
            if (p1.isFeatured() != p2.isFeatured()) {
                return p1.isFeatured() ? -1 : 1;
            }
            if (p1.getRating() != null && p2.getRating() != null) {
                return Double.compare(p2.getRating(), p1.getRating());
            }
            return 0;
        };
    }

    @Override
    public ProductResponse getProductById(String id) {
        return productRepository.findById(id)
                .map(this::mapToResponse)
                .orElseThrow(() -> new ResourceNotFoundException("Produit", id));
    }

    @Override
    public List<ProductResponse> getFeaturedProducts() {
        return getProducts(null, null, true, null, null, null);
    }

    @Override
    public List<ProductCategoryResponse> getCategories() {
        List<ProductDocument> allProducts = productRepository.findAll();

        Map<String, String> categoryLabels = new LinkedHashMap<>();
        categoryLabels.put("phones", "Smartphones & Téléphones");
        categoryLabels.put("computers", "Ordinateurs & Laptops");
        categoryLabels.put("printers", "Imprimantes & Scanners");
        categoryLabels.put("audio", "Audio & Écouteurs");

        Map<String, String> categoryIcons = Map.of(
                "phones", "smartphone",
                "computers", "laptop",
                "printers", "printer",
                "audio", "headphones"
        );

        Map<String, String> categoryDescriptions = Map.of(
                "phones", "Smartphones 5G haut de gamme, iPhone, Galaxy et Pixel",
                "computers", "MacBook Pro, stations de travail nomades et PC portables",
                "printers", "Imprimantes laser couleur haute productivité et réservoirs EcoTank",
                "audio", "Casques à réduction de bruit active et son haute résolution"
        );

        List<ProductCategoryResponse> responses = new ArrayList<>();
        categoryLabels.forEach((catKey, catName) -> {
            long count = allProducts.stream()
                    .filter(p -> catKey.equalsIgnoreCase(p.getCategory()))
                    .count();
            responses.add(new ProductCategoryResponse(
                    catKey,
                    catName,
                    categoryIcons.getOrDefault(catKey, "cpu"),
                    categoryDescriptions.getOrDefault(catKey, ""),
                    count
            ));
        });

        return responses;
    }

    @Override
    public ProductResponse createProduct(ProductCreateRequest request) {
        ProductDocument doc = new ProductDocument();
        mapRequestToDocument(request, doc);
        ProductDocument saved = productRepository.save(doc);
        log.info("[ProductCatalog] Nouveau produit électronique créé : {} ({})", saved.getName(), saved.getId());
        return mapToResponse(saved);
    }

    @Override
    public ProductResponse updateProduct(String id, ProductCreateRequest request) {
        ProductDocument existing = productRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Produit", id));

        mapRequestToDocument(request, existing);
        ProductDocument updated = productRepository.save(existing);
        log.info("[ProductCatalog] Produit mis à jour : {} ({})", updated.getName(), updated.getId());
        return mapToResponse(updated);
    }

    @Override
    public void deleteProduct(String id) {
        if (productRepository.findById(id).isEmpty()) {
            throw new ResourceNotFoundException("Produit", id);
        }
        productRepository.deleteById(id);
        log.info("[ProductCatalog] Produit supprimé : {}", id);
    }

    private void mapRequestToDocument(ProductCreateRequest request, ProductDocument doc) {
        doc.setName(request.name());
        doc.setBrand(request.brand());
        doc.setCategory(request.category().toLowerCase());
        doc.setDescription(request.description());
        doc.setPrice(request.price());
        doc.setOriginalPrice(request.originalPrice() != null ? request.originalPrice() : request.price());
        doc.setStockQuantity(request.stockQuantity());
        doc.setImageUrl(request.imageUrl());
        doc.setBadge(request.badge());
        doc.setFeatured(request.featured());
        doc.setSpecs(request.specs());
        doc.setWarranty(request.warranty());
        if (doc.getRating() == null) {
            doc.setRating(5.0);
            doc.setReviewCount(1);
        }
    }

    private ProductResponse mapToResponse(ProductDocument doc) {
        Integer discount = null;
        if (doc.getOriginalPrice() != null && doc.getPrice() != null && doc.getOriginalPrice() > doc.getPrice()) {
            discount = (int) Math.round(((doc.getOriginalPrice() - doc.getPrice()) / doc.getOriginalPrice()) * 100);
        }

        String createdAtStr = doc.getCreatedAt() != null ? doc.getCreatedAt().toDate().toInstant().toString() : Instant.now().toString();

        return new ProductResponse(
                doc.getId(),
                doc.getName(),
                doc.getBrand(),
                doc.getCategory(),
                doc.getDescription(),
                doc.getPrice(),
                doc.getOriginalPrice(),
                discount,
                doc.getStockQuantity(),
                doc.getStockQuantity() > 0,
                doc.getImageUrl(),
                doc.getRating() != null ? doc.getRating() : 5.0,
                doc.getReviewCount(),
                doc.getBadge(),
                doc.isFeatured(),
                doc.getSpecs(),
                doc.getWarranty() != null ? doc.getWarranty() : "2 Ans Garantie SecureTech",
                createdAtStr
        );
    }
}

