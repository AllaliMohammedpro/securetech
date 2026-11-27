package com.securetech.reviews;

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

@RestController
@RequestMapping("/api/reviews")
public class ReviewController {
    private final ReviewService service;
    private final CurrentUser currentUser;
    public ReviewController(ReviewService service, CurrentUser currentUser) { this.service = service; this.currentUser = currentUser; }
    @GetMapping("/{productId}") public ReviewListResponse list(@PathVariable String productId) { return service.list(productId); }
    @GetMapping("/{productId}/mine")
    public org.springframework.http.ResponseEntity<ReviewResponse> mine(@PathVariable String productId) {
        ReviewResponse review = service.getForUser(currentUser.getId(), productId);
        return review == null ? org.springframework.http.ResponseEntity.noContent().build() : org.springframework.http.ResponseEntity.ok(review);
    }
    @PostMapping("/{productId}") @ResponseStatus(HttpStatus.CREATED)
    public ReviewResponse create(@PathVariable String productId, @Valid @RequestBody CreateReviewRequest request) {
        return service.create(currentUser.getId(), productId, request);
    }
    @DeleteMapping("/{productId}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable String productId) { service.delete(currentUser.getId(), productId); }
}
