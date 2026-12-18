package com.securetech.reviews;

import com.google.cloud.Timestamp;
import com.securetech.exception.AppException;
import com.securetech.orders.OrderService;
import com.securetech.reviews.dto.CreateReviewRequest;
import com.securetech.reviews.dto.ReviewListResponse;
import com.securetech.reviews.dto.ReviewResponse;
import com.securetech.security.InputSanitizer;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.HexFormat;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class ReviewService {
    private final ReviewRepository repository;
    private final OrderService orders;
    public ReviewService(ReviewRepository repository, OrderService orders) { this.repository = repository; this.orders = orders; }

    public ReviewListResponse list(String productId) {
        List<ReviewResponse> reviews = repository.findByProduct(productId).stream().map(this::view).toList();
        double average = reviews.stream().mapToInt(ReviewResponse::rating).average().orElse(0.0);
        return new ReviewListResponse(productId, reviews.size(), Math.round(average * 100.0) / 100.0, reviews);
    }

    public ReviewResponse getForUser(String userId, String productId) {
        Map<String,Object> review = repository.findIfExists(reviewId(userId, productId));
        return review == null ? null : view(review);
    }

    public ReviewResponse create(String userId, String productId, CreateReviewRequest request) {
        if (!orders.hasDeliveredPurchase(userId, productId))
            throw new AppException("Un avis est réservé aux acheteurs ayant reçu ce produit.", HttpStatus.FORBIDDEN);
        String id = reviewId(userId, productId);
        Timestamp now = Timestamp.now();
        Map<String,Object> data = new HashMap<>();
        data.put("productId", productId); data.put("userId", userId); data.put("rating", request.rating());
        data.put("comment", request.comment() == null ? "" : InputSanitizer.sanitize(request.comment()));
        data.put("verifiedPurchase", true); data.put("createdAt", now); data.put("updatedAt", now);
        repository.create(id, data);
        return view(repository.findById(id));
    }

    public void delete(String userId, String productId) {
        String id = reviewId(userId, productId);
        Map<String,Object> review = repository.findById(id);
        if (!userId.equals(review.get("userId"))) throw new AppException("Avis introuvable.", HttpStatus.NOT_FOUND);
        repository.delete(id);
    }

    private ReviewResponse view(Map<String,Object> data) {
        return new ReviewResponse((String)data.get("id"), (String)data.get("productId"),
                ((Number)data.getOrDefault("rating", 0)).intValue(), (String)data.getOrDefault("comment", ""),
                Boolean.TRUE.equals(data.get("verifiedPurchase")), instant(data.get("createdAt")), instant(data.get("updatedAt")));
    }
    private Instant instant(Object value) { return value instanceof Timestamp t ? t.toDate().toInstant() : null; }
    private String reviewId(String userId, String productId) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest((userId + ":" + productId).getBytes(StandardCharsets.UTF_8))); }
        catch (NoSuchAlgorithmException ex) { throw new IllegalStateException("SHA-256 indisponible", ex); }
    }
}
