package com.securetech.categories.controller;

import com.securetech.categories.dto.CategoryDto;
import com.securetech.categories.service.CategoryService;
import com.securetech.products.controller.PublicApiRateLimiter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Liste publique des catégories (lecture seule).
 */
@RestController
@RequestMapping("/api/categories")
@Tag(name = "Catalogue", description = "Catégories de produits (public)")
public class CategoryController {

    private final CategoryService categoryService;

    private final PublicApiRateLimiter rateLimiter;

    public CategoryController(CategoryService categoryService, PublicApiRateLimiter rateLimiter) {
        this.categoryService = categoryService;
        this.rateLimiter = rateLimiter;
    }

    @GetMapping
    @Operation(summary = "Lister les catégories")
    public ResponseEntity<List<CategoryDto>> list(HttpServletRequest request) {
        rateLimiter.check(request);
        return ResponseEntity.ok(categoryService.list());
    }
}
