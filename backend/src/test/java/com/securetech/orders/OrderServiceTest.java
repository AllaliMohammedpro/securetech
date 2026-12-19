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
import org.springframework.http.HttpStatus;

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
    @Mock StockService stock;
    @InjectMocks OrderService service;

    private void mockProduct(String id, Map<String, Object> data) {
        CollectionReference products = mock(CollectionReference.class);
        DocumentReference productRef = mock(DocumentReference.class);
        DocumentSnapshot product = mock(DocumentSnapshot.class);
        lenient().when(firestore.collection("products")).thenReturn(products);
        lenient().when(products.document(id)).thenReturn(productRef);
        lenient().when(productRef.get()).thenReturn(ApiFutures.immediateFuture(product));
        lenient().when(product.exists()).thenReturn(true);
        lenient().when(product.getData()).thenReturn(data);
    }

    private Map<String, Object> orderWith(String status) {
        Map<String, Object> data = orderDocument();
        data.put("status", status);
        return data;
    }

    @Test
    void reservesStockWhenOrderIsCreated() {
        when(carts.get("user-1")).thenReturn(new CartResponse(List.of(new CartItemResponse("p-1", 2, null)), null));
        mockProduct("p-1", Map.of("name", "Phone", "price", 12.34, "currency", "MAD", "available", true, "stock", 5));
        when(orders.create(anyMap())).thenReturn("order-1");
        when(orders.find("order-1")).thenReturn(orderDocument());

        service.create("user-1", request());

        verify(stock).reserve(List.of(new StockService.StockLine("p-1", 2)));
    }

    @Test
    void releasesStockWhenOrderCannotBeSaved() {
        when(carts.get("user-1")).thenReturn(new CartResponse(List.of(new CartItemResponse("p-1", 2, null)), null));
        mockProduct("p-1", Map.of("name", "Phone", "price", 12.34, "currency", "MAD", "available", true, "stock", 5));
        when(orders.create(anyMap())).thenThrow(new AppException("Impossible de créer la commande.", org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE));

        assertThrows(AppException.class, () -> service.create("user-1", request()));

        verify(stock).release(List.of(new StockService.StockLine("p-1", 2)));
        verify(carts, never()).clear(anyString());
    }

    @Test
    void purchaseStopsIfStockReservationFails() {
        when(orders.findIfExists(anyString())).thenReturn(null);
        var lines = List.of(new StockService.StockLine("p-1", 2));
        when(carts.get("user-1")).thenReturn(new CartResponse(List.of(new CartItemResponse("p-1", 2, null)), null));
        mockProduct("p-1", Map.of("price", 12.34, "stock", 5));
        doThrow(new AppException("Stock indisponible.", HttpStatus.CONFLICT)).when(stock).reserve(lines);

        assertEquals(HttpStatus.CONFLICT, assertThrows(AppException.class,
                () -> service.create("user-1", request(), "key-1")).getStatus());
        verify(orders, never()).createWithId(anyString(), anyMap());
        verify(stock, never()).release(anyList());
        verify(carts, never()).clear(anyString());
    }

    @Test
    void retryAfterCartClearFailsReturnsTheAlreadyCreatedOrder() {
        when(orders.findIfExists(anyString())).thenReturn(null, orderDocument());
        when(carts.get("user-1")).thenReturn(new CartResponse(List.of(new CartItemResponse("p-1", 2, null)), null));
        mockProduct("p-1", Map.of("price", 12.34, "stock", 5));
        when(orders.createWithId(anyString(), anyMap())).thenReturn(true);
        doThrow(new AppException("Panier indisponible.", HttpStatus.SERVICE_UNAVAILABLE)).when(carts).clear("user-1");

        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, assertThrows(AppException.class,
                () -> service.create("user-1", request(), "key-1")).getStatus());
        assertEquals("order-1", service.create("user-1", request(), "key-1").id());
        verify(orders, times(1)).createWithId(anyString(), anyMap());
        verify(stock, times(1)).reserve(anyList());
        verify(stock, never()).release(anyList());
        verify(carts, times(1)).clear("user-1");
    }

    @Test
    void sameIdempotencyKeyReturnsExistingOrderWithoutTouchingStock() {
        when(orders.findIfExists(anyString())).thenReturn(orderDocument());

        var result = service.create("user-1", request(), "key-1");

        assertEquals("order-1", result.id());
        verifyNoInteractions(stock);
        verify(orders, never()).create(anyMap());
        verify(orders, never()).createWithId(anyString(), anyMap());
        verifyNoInteractions(carts);
    }

    @Test
    void equivalentAddressReplaysAfterCartWasCleared() {
        when(orders.findIfExists(anyString())).thenReturn(orderDocument());
        var equivalent = new CreateOrderRequest(new ShippingAddressRequest(" Sam User ", " 10 Rue ", " ", "Rabat", "10000", "ma"));
        assertEquals("order-1", service.create("user-1", equivalent, "key-1").id());
        verifyNoInteractions(carts, stock);
    }

    @Test
    void aDifferentAddressWithTheSameKeyReturnsConflictBeforeReadingCart() {
        when(orders.findIfExists(anyString())).thenReturn(orderDocument());
        assertEquals(HttpStatus.CONFLICT, assertThrows(AppException.class,
                () -> service.create("user-1", otherAddress(), "key-1")).getStatus());
        verifyNoInteractions(carts, stock);
    }

    @Test
    void competingRequestWithDifferentAddressRestoresOnlyItsOwnReservation() {
        when(orders.findIfExists(anyString())).thenReturn(null);
        when(carts.get("user-1")).thenReturn(new CartResponse(List.of(new CartItemResponse("p-1", 2, null)), null));
        mockProduct("p-1", Map.of("price", 12.34, "stock", 5));
        when(orders.createWithId(anyString(), anyMap())).thenReturn(false);
        when(orders.find(anyString())).thenReturn(orderDocument());

        assertEquals(HttpStatus.CONFLICT, assertThrows(AppException.class,
                () -> service.create("user-1", otherAddress(), "key-1")).getStatus());
        var lines = List.of(new StockService.StockLine("p-1", 2));
        verify(stock, times(1)).reserve(lines);
        verify(stock, times(1)).release(lines);
        verify(carts, never()).clear(anyString());
    }

    @Test
    void concurrentDuplicateWithSameKeyGivesBackStockAndExistingOrder() {
        when(orders.findIfExists(anyString())).thenReturn(null);
        when(carts.get("user-1")).thenReturn(new CartResponse(List.of(new CartItemResponse("p-1", 2, null)), null));
        mockProduct("p-1", Map.of("name", "Phone", "price", 12.34, "currency", "MAD", "available", true, "stock", 5));
        when(orders.createWithId(anyString(), anyMap())).thenReturn(false);
        when(orders.find(anyString())).thenReturn(orderDocument());

        var result = service.create("user-1", request(), "key-1");

        assertEquals("order-1", result.id());
        verify(stock).reserve(anyList());
        verify(stock).release(List.of(new StockService.StockLine("p-1", 2)));
        verify(carts, never()).clear(anyString());
    }

    @Test
    void rejectsTooLongIdempotencyKey() {
        AppException error = assertThrows(AppException.class, () -> service.create("user-1", request(), "k".repeat(129)));
        assertEquals(400, error.getStatus().value());
    }

    @Test
    void customerCancelRestoresStockOnce() {
        when(orders.find("order-1")).thenReturn(orderWith("AWAITING_PAYMENT"));
        when(orders.updateStatusIfCurrent("order-1", "AWAITING_PAYMENT", "CANCELLED")).thenReturn(true);

        service.cancel("user-1", "order-1");

        verify(stock).release(List.of(new StockService.StockLine("p-1", 2)));
    }

    @Test
    void cancelLostRaceDoesNotRestoreStockTwice() {
        when(orders.find("order-1")).thenReturn(orderWith("AWAITING_PAYMENT"));
        when(orders.updateStatusIfCurrent("order-1", "AWAITING_PAYMENT", "CANCELLED")).thenReturn(false);

        AppException error = assertThrows(AppException.class, () -> service.cancel("user-1", "order-1"));

        assertEquals(409, error.getStatus().value());
        verifyNoInteractions(stock);
    }

    @Test
    void adminCancellingPaidOrderRestoresStock() {
        when(orders.find("order-1")).thenReturn(orderWith("PAID"));
        when(orders.updateStatusIfCurrent("order-1", "PAID", "CANCELLED")).thenReturn(true);

        service.updateStatus("order-1", "CANCELLED");

        verify(stock).release(List.of(new StockService.StockLine("p-1", 2)));
    }

    @Test
    void shippingAnOrderDoesNotTouchStock() {
        when(orders.find("order-1")).thenReturn(orderWith("PROCESSING"));
        when(orders.updateStatusIfCurrent("order-1", "PROCESSING", "SHIPPED")).thenReturn(true);

        service.updateStatus("order-1", "SHIPPED");

        verifyNoInteractions(stock);
    }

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

    private CreateOrderRequest otherAddress() {
        return new CreateOrderRequest(new ShippingAddressRequest("Sam User", "22 Rue", null, "Rabat", "10000", "MA"));
    }

    private Map<String,Object> orderDocument() {
        Map<String,Object> data = new HashMap<>();
        data.put("id", "order-1"); data.put("userId", "user-1"); data.put("status", "AWAITING_PAYMENT");
        data.put("currency", "MAD"); data.put("totalMinor", 2468L);
        data.put("items", List.of(Map.of("productId", "p-1", "name", "Phone", "quantity", 2,
                "unitPriceMinor", 1234L, "lineTotalMinor", 2468L)));
        data.put("shippingAddress", Map.of("recipient", "Sam User", "line1", "10 Rue", "city", "Rabat",
                "postalCode", "10000", "countryCode", "MA"));
        return data;
    }
}
