package com.securetech.categories.controller;

import com.securetech.categories.dto.CategoryDto;
import com.securetech.categories.dto.CategoryRequest;
import com.securetech.categories.service.CategoryService;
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
 * Gestion des catégories réservée aux administrateurs (contrôle d'accès côté serveur).
 */
@RestController
@RequestMapping("/api/admin/categories")
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Administration (Catégories)", description = "Création, renommage et suppression de catégories (Réservé ROLE_ADMIN)")
public class AdminCategoryController {

    private final CategoryService categoryService;
    private final CurrentUser currentUser;

    public AdminCategoryController(CategoryService categoryService, CurrentUser currentUser) {
        this.categoryService = categoryService;
        this.currentUser = currentUser;
    }

    @PostMapping
    @Operation(summary = "Créer une catégorie")
    public ResponseEntity<CategoryDto> create(@Valid @RequestBody CategoryRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(categoryService.create(currentUser, request));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Renommer une catégorie")
    public ResponseEntity<CategoryDto> rename(@PathVariable String id, @Valid @RequestBody CategoryRequest request) {
        return ResponseEntity.ok(categoryService.rename(currentUser, id, request));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Supprimer une catégorie")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        categoryService.delete(currentUser, id);
        return ResponseEntity.noContent().build();
    }
}
