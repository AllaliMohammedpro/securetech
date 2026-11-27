package com.securetech.products.service;

import com.securetech.products.dto.ProductCategoryResponse;
import com.securetech.products.dto.ProductCreateRequest;
import com.securetech.products.dto.ProductResponse;

import java.util.List;

/**
 * Service métier pour la gestion et l'exposition du catalogue électronique SecureTech.
 */
public interface ProductService {

    /**
     * Récupère la liste des produits avec filtres optionnels, recherche et tri.
     */
    List<ProductResponse> getProducts(String category, String search, Boolean featured,
                                      Double minPrice, Double maxPrice, String sortBy);

    /**
     * Récupère un produit par son identifiant unique.
     */
    ProductResponse getProductById(String id);

    /**
     * Récupère les produits vedettes pour le hero banner et le tableau de bord.
     */
    List<ProductResponse> getFeaturedProducts();

    /**
     * Récupère les catégories électroniques disponibles avec statistiques de stock.
     */
    List<ProductCategoryResponse> getCategories();

    /**
     * Crée un nouveau produit électronique (Réservé aux administrateurs).
     */
    ProductResponse createProduct(ProductCreateRequest request);

    /**
     * Met à jour un produit existant (Réservé aux administrateurs).
     */
    ProductResponse updateProduct(String id, ProductCreateRequest request);

    /**
     * Supprime un produit par son identifiant (Réservé aux administrateurs).
     */
    void deleteProduct(String id);
}

