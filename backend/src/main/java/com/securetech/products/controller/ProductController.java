package com.securetech.products.controller;

import com.securetech.products.dto.ProductDto;
import com.securetech.products.dto.ProductPageResponse;
import com.securetech.products.service.ProductService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.List;

/**
 * Consultation publique du catalogue (lecture seule).
 */
@RestController
@RequestMapping("/api/products")
@Tag(name = "Catalogue", description = "Liste, recherche et détail des produits (public)")
public class ProductController {

    private final ProductService productService;
    private final PublicApiRateLimiter rateLimiter;

    public ProductController(ProductService productService, PublicApiRateLimiter rateLimiter) {
        this.productService = productService;
        this.rateLimiter = rateLimiter;
    }

    @GetMapping
    @Operation(summary = "Lister et rechercher les produits",
            description = "Pagination par curseur, recherche par préfixe de nom, filtres catégorie, marque et prix.")
    public ResponseEntity<ProductPageResponse> search(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String brand,
            @RequestParam(required = false) BigDecimal minPrice,
            @RequestParam(required = false) BigDecimal maxPrice,
            @RequestParam(defaultValue = "20") int limit,
            @RequestParam(required = false) String cursor,
            HttpServletRequest request
    ) {
        rateLimiter.check(request);
        return ResponseEntity.ok(productService.search(q, category, brand, minPrice, maxPrice, limit, cursor));
    }

    @GetMapping("/brands")
    @Operation(summary = "Lister les marques du catalogue")
    public ResponseEntity<List<String>> brands(HttpServletRequest request) {
        rateLimiter.check(request);
        return ResponseEntity.ok(productService.listBrands());
    }

    @GetMapping("/{id}")
    @Operation(summary = "Détail d'un produit")
    public ResponseEntity<ProductDto> getById(@PathVariable String id, HttpServletRequest request) {
        rateLimiter.check(request);
        return ResponseEntity.ok(productService.getById(id));
    }
}
