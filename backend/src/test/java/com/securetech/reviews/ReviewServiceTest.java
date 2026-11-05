package com.securetech.reviews;

import com.securetech.exception.AppException;
import com.securetech.orders.OrderService;
import com.securetech.reviews.dto.CreateReviewRequest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ReviewServiceTest {
    @Mock ReviewRepository repository;
    @Mock OrderService orders;
    @InjectMocks ReviewService service;

    @Test
    void requiresDeliveredPurchaseBeforeCreatingReview() {
        when(orders.hasDeliveredPurchase("user-1", "product-1")).thenReturn(false);

        AppException error = assertThrows(AppException.class,
                () -> service.create("user-1", "product-1", new CreateReviewRequest(5, "Great")));

        assertEquals(403, error.getStatus().value());
        verifyNoInteractions(repository);
    }

    @Test
    void createsVerifiedReviewForDeliveredBuyer() {
        when(orders.hasDeliveredPurchase("user-1", "product-1")).thenReturn(true);
        when(repository.findById(anyString())).thenReturn(Map.of("id", "review-id", "productId", "product-1",
                "rating", 5, "comment", "Great", "verifiedPurchase", true));

        var result = service.create("user-1", "product-1", new CreateReviewRequest(5, " Great "));

        assertEquals(5, result.rating());
        assertTrue(result.verifiedPurchase());
        verify(repository).create(argThat(id -> id.matches("[a-f0-9]{64}")), argThat(data ->
                "user-1".equals(data.get("userId")) && "Great".equals(data.get("comment"))));
    }

    @Test
    void calculatesAverageRatingFromReturnedReviews() {
        when(repository.findByProduct("product-1")).thenReturn(List.of(
                Map.of("id", "r1", "productId", "product-1", "rating", 4, "verifiedPurchase", true),
                Map.of("id", "r2", "productId", "product-1", "rating", 5, "verifiedPurchase", true)));

        var result = service.list("product-1");

        assertEquals(2, result.count());
        assertEquals(4.5, result.averageRating());
    }

    @Test
    void deleteUsesOnlyTheCurrentUsersDeterministicReviewId() {
        when(repository.findById(anyString())).thenReturn(Map.of("userId", "user-1"));

        service.delete("user-1", "product-1");

        verify(repository).delete(argThat(id -> id.matches("[a-f0-9]{64}")));
    }
}
