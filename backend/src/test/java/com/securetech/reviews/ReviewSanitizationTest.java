package com.securetech.reviews;

import com.securetech.orders.OrderService;
import com.securetech.reviews.dto.CreateReviewRequest;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * S2.2 : nettoyage des avis à l'entrée contre le XSS stocké.
 */
@ExtendWith(MockitoExtension.class)
class ReviewSanitizationTest {

    @Mock
    ReviewRepository repository;
    @Mock
    OrderService orders;
    @InjectMocks
    ReviewService service;

    @Test
    @DisplayName("[SEC-P2-60] Le commentaire d'un avis est nettoyé avant stockage (XSS stocké)")
    void commentIsSanitizedBeforeStorage() {
        when(orders.hasDeliveredPurchase("user-1", "product-1")).thenReturn(true);
        when(repository.findById(anyString())).thenReturn(Map.of("id", "r", "productId", "product-1",
                "rating", 4, "comment", "x", "verifiedPurchase", true));

        service.create("user-1", "product-1",
                new CreateReviewRequest(4, "Super <script>alert(1)</script><img src=x onerror=alert(2)> produit"));

        verify(repository).create(anyString(), argThat(data -> {
            String stored = String.valueOf(data.get("comment"));
            assertEquals("Super alert(1) produit", stored);
            return !stored.contains("<") && !stored.contains(">");
        }));
    }
}
