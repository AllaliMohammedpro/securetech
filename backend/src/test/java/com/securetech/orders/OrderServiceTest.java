package com.securetech.orders;

import com.google.api.core.ApiFutures;
import com.google.cloud.firestore.CollectionReference;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.securetech.cart.CartService;
import com.securetech.cart.dto.CartItemResponse;
import com.securetech.cart.dto.CartResponse;
import com.securetech.exception.AppException;
import com.securetech.orders.dto.CreateOrderRequest;
import com.securetech.orders.dto.ShippingAddressRequest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OrderServiceTest {
    @Mock OrderRepository orders;
    @Mock CartService carts;
    @Mock Firestore firestore;
    @InjectMocks OrderService service;

    @Test
    void createsOrderWithServerPriceSnapshotAndClearsCart() throws Exception {
        when(carts.get("user-1")).thenReturn(new CartResponse(List.of(new CartItemResponse("p-1", 2, null)), null));
        CollectionReference products = mock(CollectionReference.class);
        DocumentReference productRef = mock(DocumentReference.class);
        DocumentSnapshot product = mock(DocumentSnapshot.class);
        when(firestore.collection("products")).thenReturn(products);
        when(products.document("p-1")).thenReturn(productRef);
        when(productRef.get()).thenReturn(ApiFutures.immediateFuture(product));
        when(product.exists()).thenReturn(true);
        when(product.getData()).thenReturn(Map.of("name", "Phone", "price", 12.34, "currency", "MAD", "available", true, "stock", 5));
        when(orders.create(anyMap())).thenReturn("order-1");
        when(orders.find("order-1")).thenReturn(orderDocument());

        var result = service.create("user-1", request());

        assertEquals("order-1", result.id());
        assertEquals("AWAITING_PAYMENT", result.status());
        assertEquals("MAD", result.currency());
        assertEquals(2468L, result.totalMinor());
        assertEquals(1234L, result.items().get(0).get("unitPriceMinor"));
        verify(carts).clear("user-1");
    }

    @Test
    void rejectsEmptyCartWithoutReadingCatalogueOrCreatingOrder() {
        when(carts.get("user-1")).thenReturn(new CartResponse(List.of(), null));

        AppException error = assertThrows(AppException.class, () -> service.create("user-1", request()));

        assertEquals(422, error.getStatus().value());
        verifyNoInteractions(firestore);
        verify(orders, never()).create(anyMap());
    }

    @Test
    void rejectsInsufficientStockWithoutCreatingOrder() throws Exception {
        when(carts.get("user-1")).thenReturn(new CartResponse(List.of(new CartItemResponse("p-1", 3, null)), null));
        CollectionReference products = mock(CollectionReference.class);
        DocumentReference productRef = mock(DocumentReference.class);
        DocumentSnapshot product = mock(DocumentSnapshot.class);
        when(firestore.collection("products")).thenReturn(products);
        when(products.document("p-1")).thenReturn(productRef);
        when(productRef.get()).thenReturn(ApiFutures.immediateFuture(product));
        when(product.exists()).thenReturn(true);
        when(product.getData()).thenReturn(Map.of("price", 10, "stock", 2));

        AppException error = assertThrows(AppException.class, () -> service.create("user-1", request()));

        assertEquals(409, error.getStatus().value());
        verify(orders, never()).create(anyMap());
    }

    @Test
    void allowsOnlyValidAdminStatusTransitions() {
        when(orders.find("order-1")).thenReturn(Map.of("id", "order-1", "status", "SHIPPED", "userId", "user-1"));

        AppException error = assertThrows(AppException.class, () -> service.updateStatus("order-1", "PAID"));

        assertEquals(409, error.getStatus().value());
        verify(orders, never()).updateStatus(anyString(), anyString());
    }

    private CreateOrderRequest request() {
        return new CreateOrderRequest(new ShippingAddressRequest("Sam User", "10 Rue", null, "Rabat", "10000", "MA"));
    }

    private Map<String,Object> orderDocument() {
        Map<String,Object> data = new HashMap<>();
        data.put("id", "order-1"); data.put("userId", "user-1"); data.put("status", "AWAITING_PAYMENT");
        data.put("currency", "MAD"); data.put("totalMinor", 2468L);
        data.put("items", List.of(Map.of("productId", "p-1", "name", "Phone", "quantity", 2,
                "unitPriceMinor", 1234L, "lineTotalMinor", 2468L)));
        data.put("shippingAddress", Map.of("recipient", "Sam User"));
        return data;
    }
}
