package com.securetech.products.controller;

import com.securetech.products.dto.ProductDto;
import com.securetech.products.dto.ProductRequest;
import com.securetech.products.service.ProductService;
import com.securetech.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * CRUD du catalogue réservé aux administrateurs.
 * Règle d'or AppSec : contrôle d'accès côté serveur via @PreAuthorize("hasRole('ADMIN')").
 */
@RestController
@RequestMapping("/api/admin/products")
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Administration (Produits)", description = "Création, modification et suppression de produits (Réservé ROLE_ADMIN)")
public class AdminProductController {

    private final ProductService productService;
    private final CurrentUser currentUser;

    public AdminProductController(ProductService productService, CurrentUser currentUser) {
        this.productService = productService;
        this.currentUser = currentUser;
    }

    @PostMapping
    @Operation(summary = "Créer un produit")
    public ResponseEntity<ProductDto> create(@Valid @RequestBody ProductRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(productService.create(currentUser, request));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Modifier un produit")
    public ResponseEntity<ProductDto> update(@PathVariable String id, @Valid @RequestBody ProductRequest request) {
        return ResponseEntity.ok(productService.update(currentUser, id, request));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Supprimer un produit")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        productService.delete(currentUser, id);
        return ResponseEntity.noContent().build();
    }
}
