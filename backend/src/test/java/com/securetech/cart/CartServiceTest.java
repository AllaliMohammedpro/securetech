package com.securetech.cart;

import com.google.cloud.Timestamp;
import com.securetech.cart.dto.CartItemRequest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CartServiceTest {
    @Mock CartRepository repository;
    @InjectMocks CartService service;

    @Test
    void getMapsStoredItemsToCartResponse() {
        Timestamp updated = Timestamp.now();
        when(repository.findItems("user-1")).thenReturn(List.of(
                Map.of("productId", "product-1", "quantity", 2, "updatedAt", updated)));

        var result = service.get("user-1");

        assertEquals(1, result.items().size());
        assertEquals("product-1", result.items().get(0).productId());
        assertEquals(2, result.items().get(0).quantity());
        assertEquals(updated.toDate().toInstant(), result.updatedAt());
    }

    @Test
    void putStoresRequestedQuantityAndReturnsUpdatedCart() {
        when(repository.findItems("user-1")).thenReturn(List.of());

        var result = service.put("user-1", new CartItemRequest("product-1", 3));

        verify(repository).setQuantity("user-1", "product-1", 3);
        assertTrue(result.items().isEmpty());
    }

    @Test
    void removeAndClearDelegateOnlyForRequestedUser() {
        when(repository.findItems("user-1")).thenReturn(List.of());

        service.remove("user-1", "product-1");
        service.clear("user-1");

        verify(repository).remove("user-1", "product-1");
        verify(repository).clear("user-1");
    }
}
