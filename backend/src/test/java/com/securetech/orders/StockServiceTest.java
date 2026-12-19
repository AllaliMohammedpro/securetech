package com.securetech.orders;

import com.google.api.core.ApiFutures;
import com.google.cloud.firestore.CollectionReference;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Transaction;
import com.securetech.exception.AppException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Le stock ne peut jamais devenir négatif et une commande est « tout ou rien » (cahier S3.3). */
class StockServiceTest {

    private Firestore firestore;
    private Transaction tx;
    private CollectionReference products;
    private StockService service;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        firestore = mock(Firestore.class);
        tx = mock(Transaction.class);
        products = mock(CollectionReference.class);
        when(firestore.collection("products")).thenReturn(products);
        when(firestore.runTransaction(any(Transaction.Function.class))).thenAnswer(invocation -> {
            Transaction.Function<Object> function = invocation.getArgument(0);
            try { return ApiFutures.immediateFuture(function.updateCallback(tx)); }
            catch (Exception ex) { return ApiFutures.immediateFailedFuture(ex); }
        });
        service = new StockService(firestore);
    }

    private DocumentReference product(String id, Long stock, boolean exists) {
        DocumentReference ref = mock(DocumentReference.class);
        DocumentSnapshot snapshot = mock(DocumentSnapshot.class);
        when(products.document(id)).thenReturn(ref);
        when(tx.get(ref)).thenReturn(ApiFutures.immediateFuture(snapshot));
        when(snapshot.exists()).thenReturn(exists);
        when(snapshot.get("stock")).thenReturn(stock);
        return ref;
    }

    @Test
    @SuppressWarnings("unchecked")
    void reserveDecrementsStock() {
        DocumentReference ref = product("p-1", 5L, true);

        service.reserve(List.of(new StockService.StockLine("p-1", 2)));

        org.mockito.ArgumentCaptor<Map<String, Object>> update = org.mockito.ArgumentCaptor.forClass(Map.class);
        verify(tx).update(org.mockito.ArgumentMatchers.eq(ref), update.capture());
        assertEquals(3L, update.getValue().get("stock"));
        assertEquals(true, update.getValue().get("available"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void reservingLastItemsMarksProductUnavailable() {
        DocumentReference ref = product("p-1", 2L, true);

        service.reserve(List.of(new StockService.StockLine("p-1", 2)));

        org.mockito.ArgumentCaptor<Map<String, Object>> update = org.mockito.ArgumentCaptor.forClass(Map.class);
        verify(tx).update(org.mockito.ArgumentMatchers.eq(ref), update.capture());
        assertEquals(0L, update.getValue().get("stock"));
        assertEquals(false, update.getValue().get("available"));
    }

    @Test
    void reserveRefusesNegativeStockAndWritesNothing() {
        product("p-1", 5L, true);
        product("p-2", 1L, true);

        AppException error = assertThrows(AppException.class,
                () -> service.reserve(List.of(new StockService.StockLine("p-1", 2), new StockService.StockLine("p-2", 3))));

        assertEquals(409, error.getStatus().value());
        verify(tx, never()).update(any(DocumentReference.class), anyMap());
    }

    @Test
    void reserveRefusesMissingProduct() {
        product("p-1", 5L, false);

        AppException error = assertThrows(AppException.class, () -> service.reserve(List.of(new StockService.StockLine("p-1", 1))));

        assertEquals(409, error.getStatus().value());
    }

    @Test
    void sameProductTwiceIsSummedBeforeChecking() {
        product("p-1", 3L, true);

        assertThrows(AppException.class, () -> service.reserve(
                List.of(new StockService.StockLine("p-1", 2), new StockService.StockLine("p-1", 2))));
    }

    @Test
    @SuppressWarnings("unchecked")
    void releaseGivesStockBackAndMakesProductAvailableAgain() {
        DocumentReference ref = product("p-1", 0L, true);

        service.release(List.of(new StockService.StockLine("p-1", 2)));

        org.mockito.ArgumentCaptor<Map<String, Object>> update = org.mockito.ArgumentCaptor.forClass(Map.class);
        verify(tx).update(org.mockito.ArgumentMatchers.eq(ref), update.capture());
        assertEquals(2L, update.getValue().get("stock"));
        assertEquals(true, update.getValue().get("available"));
    }

    @Test
    void rejectsNonPositiveQuantity() {
        AppException error = assertThrows(AppException.class, () -> service.reserve(List.of(new StockService.StockLine("p-1", 0))));
        assertEquals(400, error.getStatus().value());
    }
}
