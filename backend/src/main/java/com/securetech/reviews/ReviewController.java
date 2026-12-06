package com.securetech.reviews;

import com.securetech.exception.ResourceNotFoundException;
import com.securetech.products.service.ProductService;
import com.securetech.reviews.dto.CreateReviewRequest;
import com.securetech.reviews.dto.ReviewListResponse;
import com.securetech.reviews.dto.ReviewResponse;
import com.securetech.security.CurrentUser;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.regex.Pattern;

/**
 * Avis clients. Garanties AppSec portées ici :
 * - identifiant produit contrôlé (UUID) avant tout accès à la base (S2.7) ;
 * - limitation de débit des écritures par utilisateur ;
 * - note moyenne du produit rafraîchie après chaque écriture (affichée dans la liste du catalogue).
 */
@RestController
@RequestMapping("/api/reviews")
public class ReviewController {

    private static final Pattern UUID_PATTERN =
            Pattern.compile("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$");

    private final ReviewService service;
    private final CurrentUser currentUser;
    private final ReviewRateLimiter rateLimiter;
    private final ProductService productService;

    public ReviewController(ReviewService service, CurrentUser currentUser,
                            ReviewRateLimiter rateLimiter, ProductService productService) {
        this.service = service;
        this.currentUser = currentUser;
        this.rateLimiter = rateLimiter;
        this.productService = productService;
    }

    @GetMapping("/{productId}")
    public ReviewListResponse list(@PathVariable String productId) {
        return service.list(requireUuid(productId));
    }

    @GetMapping("/{productId}/mine")
    public org.springframework.http.ResponseEntity<ReviewResponse> mine(@PathVariable String productId) {
        ReviewResponse review = service.getForUser(currentUser.getId(), requireUuid(productId));
        return review == null ? org.springframework.http.ResponseEntity.noContent().build()
                : org.springframework.http.ResponseEntity.ok(review);
    }

    @PostMapping("/{productId}")
    @ResponseStatus(HttpStatus.CREATED)
    public ReviewResponse create(@PathVariable String productId, @Valid @RequestBody CreateReviewRequest request) {
        requireUuid(productId);
        String userId = currentUser.getId();
        rateLimiter.check(userId);
        ReviewResponse created = service.create(userId, productId, request);
        refreshRating(productId);
        return created;
    }

    @DeleteMapping("/{productId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable String productId) {
        requireUuid(productId);
        String userId = currentUser.getId();
        rateLimiter.check(userId);
        service.delete(userId, productId);
        refreshRating(productId);
    }

    /** Moyenne calculée sur les avis renvoyés par l'API (100 au maximum). */
    private void refreshRating(String productId) {
        ReviewListResponse summary = service.list(productId);
        productService.updateRating(productId, summary.averageRating(), summary.count());
    }

    private static String requireUuid(String productId) {
        if (productId == null || !UUID_PATTERN.matcher(productId).matches()) {
            throw new ResourceNotFoundException("Produit", String.valueOf(productId));
        }
        return productId;
    }
}
