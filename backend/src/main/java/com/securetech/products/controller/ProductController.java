package com.securetech.products.controller;

import com.securetech.products.dto.ProductCategoryResponse;
import com.securetech.products.dto.ProductCreateRequest;
import com.securetech.products.dto.ProductResponse;
import com.securetech.products.service.ProductService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Contrôleur REST pour le catalogue de produits électroniques SecureTech.
 * - Endpoints GET : Publics (Phones, Ordinateurs, Imprimantes, etc. consultables par tous).
 * - Endpoints POST / PUT / DELETE : Strictement réservés aux administrateurs (ROLE_ADMIN).
 */
@RestController
@RequestMapping("/api/products")
@Tag(name = "Produits Électroniques", description = "Catalogue de produits électroniques : smartphones, ordinateurs, imprimantes et accessoires")
public class ProductController {

    private final ProductService productService;

    public ProductController(ProductService productService) {
        this.productService = productService;
    }

    @GetMapping
    @Operation(summary = "Lister les produits électroniques", description = "Retourne le catalogue complet avec filtres par catégorie (phones, computers, printers...), mot-clé de recherche, prix et tri.")
    public ResponseEntity<List<ProductResponse>> getProducts(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Boolean featured,
            @RequestParam(required = false) Double minPrice,
            @RequestParam(required = false) Double maxPrice,
            @RequestParam(required = false, defaultValue = "featured") String sortBy
    ) {
        return ResponseEntity.ok(productService.getProducts(category, search, featured, minPrice, maxPrice, sortBy));
    }

    @GetMapping("/featured")
    @Operation(summary = "Produits vedettes du tableau de bord", description = "Retourne la sélection des produits électroniques phares pour la bannière d'accueil.")
    public ResponseEntity<List<ProductResponse>> getFeaturedProducts() {
        return ResponseEntity.ok(productService.getFeaturedProducts());
    }

    @GetMapping("/categories")
    @Operation(summary = "Lister les catégories électroniques", description = "Retourne les catégories d'équipements disponibles (téléphones, ordinateurs, imprimantes, audio) avec compteurs.")
    public ResponseEntity<List<ProductCategoryResponse>> getCategories() {
        return ResponseEntity.ok(productService.getCategories());
    }

    @GetMapping("/{id}")
    @Operation(summary = "Détails d'un produit électronique", description = "Retourne les spécifications techniques complètes, le stock et la garantie du produit.")
    public ResponseEntity<ProductResponse> getProductById(@PathVariable String id) {
        return ResponseEntity.ok(productService.getProductById(id));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Créer un produit électronique (ADMIN)", description = "Ajoute une nouvelle référence matérielle au catalogue officiel SecureTech.")
    public ResponseEntity<ProductResponse> createProduct(@Valid @RequestBody ProductCreateRequest request) {
        ProductResponse created = productService.createProduct(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Modifier un produit électronique (ADMIN)", description = "Met à jour les informations, le prix ou les spécifications d'un équipement existant.")
    public ResponseEntity<ProductResponse> updateProduct(
            @PathVariable String id,
            @Valid @RequestBody ProductCreateRequest request
    ) {
        return ResponseEntity.ok(productService.updateProduct(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Supprimer un produit électronique (ADMIN)", description = "Retire un produit du catalogue SecureTech.")
    public ResponseEntity<Void> deleteProduct(@PathVariable String id) {
        productService.deleteProduct(id);
        return ResponseEntity.noContent().build();
    }
}

