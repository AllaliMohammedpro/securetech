package com.securetech.categories.service;

import com.securetech.categories.dto.CategoryDto;
import com.securetech.categories.dto.CategoryRequest;
import com.securetech.categories.model.CategoryDocument;
import com.securetech.categories.repository.FirestoreCategoryRepository;
import com.securetech.exception.BusinessRuleException;
import com.securetech.exception.ResourceNotFoundException;
import com.securetech.products.repository.FirestoreProductRepository;
import com.securetech.security.CurrentUser;
import com.securetech.security.InputSanitizer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Gestion des catégories (F2.5). Écriture réservée à l'ADMIN (contrôle porté par le contrôleur).
 * Garanties AppSec : nom nettoyé et unique, identifiant UUID contrôlé avant accès base,
 * renommage / suppression refusés tant qu'un produit utilise la catégorie (pas de produit orphelin).
 */
@Service
public class CategoryService {

    private static final Logger log = LoggerFactory.getLogger(CategoryService.class);
    private static final Pattern UUID_PATTERN =
            Pattern.compile("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$");

    private final FirestoreCategoryRepository repository;
    private final FirestoreProductRepository products;

    public CategoryService(FirestoreCategoryRepository repository, FirestoreProductRepository products) {
        this.repository = repository;
        this.products = products;
    }

    public List<CategoryDto> list() {
        return repository.findAll().stream().map(CategoryService::toDto).toList();
    }

    public CategoryDto create(CurrentUser admin, CategoryRequest request) {
        String name = cleanName(request);
        ensureUnique(name, null);
        CategoryDocument category = new CategoryDocument();
        category.setId(UUID.randomUUID().toString());
        category.setCreatedAt(System.currentTimeMillis());
        category.setName(name);
        category.setNameLower(name.toLowerCase(Locale.ROOT));
        repository.save(category);
        log.info("[AppSec] Catégorie [{}] créée par l'administrateur [{}]", category.getId(), admin.getId());
        return toDto(category);
    }

    public CategoryDto rename(CurrentUser admin, String id, CategoryRequest request) {
        CategoryDocument category = findOrThrow(id);
        String name = cleanName(request);
        ensureUnique(name, id);
        if (!name.equals(category.getName()) && products.existsByCategory(category.getName())) {
            throw new BusinessRuleException("Cette catégorie est utilisée par des produits : renommage refusé.", HttpStatus.CONFLICT);
        }
        category.setName(name);
        category.setNameLower(name.toLowerCase(Locale.ROOT));
        repository.save(category);
        log.info("[AppSec] Catégorie [{}] modifiée par l'administrateur [{}]", category.getId(), admin.getId());
        return toDto(category);
    }

    public void delete(CurrentUser admin, String id) {
        CategoryDocument category = findOrThrow(id);
        if (products.existsByCategory(category.getName())) {
            throw new BusinessRuleException("Cette catégorie est utilisée par des produits : suppression refusée.", HttpStatus.CONFLICT);
        }
        repository.deleteById(category.getId());
        log.info("[AppSec] Catégorie [{}] supprimée par l'administrateur [{}]", category.getId(), admin.getId());
    }

    private CategoryDocument findOrThrow(String id) {
        if (id == null || !UUID_PATTERN.matcher(id).matches()) {
            throw new ResourceNotFoundException("Catégorie", String.valueOf(id));
        }
        return repository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Catégorie", id));
    }

    private static String cleanName(CategoryRequest request) {
        String name = InputSanitizer.sanitize(request.name());
        if (name == null || name.isEmpty()) {
            throw new BusinessRuleException("Le nom de la catégorie doit contenir du texte valide.", HttpStatus.BAD_REQUEST);
        }
        return name;
    }

    private void ensureUnique(String name, String ignoredId) {
        String lower = name.toLowerCase(Locale.ROOT);
        boolean taken = repository.findAll().stream()
                .anyMatch(c -> c.getNameLower().equals(lower) && !c.getId().equals(ignoredId));
        if (taken) {
            throw new BusinessRuleException("Une catégorie portant ce nom existe déjà.", HttpStatus.CONFLICT);
        }
    }

    private static CategoryDto toDto(CategoryDocument c) {
        return new CategoryDto(c.getId(), c.getName());
    }
}
