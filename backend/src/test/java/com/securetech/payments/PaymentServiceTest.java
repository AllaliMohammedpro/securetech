package com.securetech.payments;

import com.securetech.exception.AppException;
import com.securetech.orders.OrderService;
import com.securetech.payments.dto.CreatePaymentRequest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PaymentServiceTest {
    @Mock PaymentRepository repository;
    @Mock OrderService orders;
    @Mock ObjectProvider<PaymentGateway> gatewayProvider;
    @InjectMocks PaymentService service;

    @Test
    void refusesCheckoutWhenNoGatewayIsConfigured() {
        when(orders.requireOrder("order-1")).thenReturn(order("user-1", "AWAITING_PAYMENT"));
        when(repository.findActiveForOrder("order-1")).thenReturn(null);
        when(gatewayProvider.getIfAvailable()).thenReturn(null);

        AppException error = assertThrows(AppException.class,
                () -> service.create("user-1", new CreatePaymentRequest("order-1", "CARD"), "key-1"));

        assertEquals(503, error.getStatus().value());
        verify(repository, never()).save(anyString(), anyMap());
    }

    @Test
    void hidesOrdersOwnedByAnotherUser() {
        when(orders.requireOrder("order-1")).thenReturn(order("user-2", "AWAITING_PAYMENT"));

        AppException error = assertThrows(AppException.class,
                () -> service.create("user-1", new CreatePaymentRequest("order-1", "CARD"), "key-1"));

        assertEquals(404, error.getStatus().value());
        verifyNoInteractions(gatewayProvider);
    }

    @Test
    void returnsExistingActivePaymentForOrderInsteadOfStartingAnotherCharge() {
        when(orders.requireOrder("order-1")).thenReturn(order("user-1", "AWAITING_PAYMENT"));
        when(repository.findActiveForOrder("order-1")).thenReturn(Map.of("id", "payment-1", "orderId", "order-1",
                "status", "PENDING", "method", "CARD", "provider", "test", "checkoutUrl", "https://pay.test/1",
                "currency", "MAD", "amountMinor", 900L));

        var payment = service.create("user-1", new CreatePaymentRequest("order-1", "CARD"), "key-1");

        assertEquals("payment-1", payment.id());
        assertEquals("PENDING", payment.status());
        verifyNoInteractions(gatewayProvider);
    }

    @Test
    void verifiedSuccessfulWebhookMarksOrderPaidAndPaymentSucceeded() {
        PaymentGateway gateway = mock(PaymentGateway.class);
        when(gatewayProvider.getIfAvailable()).thenReturn(gateway);
        when(gateway.verifyWebhook("raw", "valid-signature")).thenReturn(
                new PaymentGateway.VerifiedPaymentEvent("payment-1", "order-1", "provider-ref", "SUCCEEDED"));
        when(repository.find("payment-1")).thenReturn(Map.of("id", "payment-1", "orderId", "order-1",
                "providerReference", "provider-ref", "status", "PENDING"));

        service.handleWebhook("raw", "valid-signature");

        verify(orders).markPaid("order-1");
        verify(repository).updateStatus("payment-1", "SUCCEEDED", "provider-ref");
    }

    @Test
    void invalidWebhookSignatureDoesNotChangeOrderOrPayment() {
        PaymentGateway gateway = mock(PaymentGateway.class);
        when(gatewayProvider.getIfAvailable()).thenReturn(gateway);
        when(gateway.verifyWebhook(anyString(), anyString())).thenThrow(new IllegalArgumentException("invalid"));

        AppException error = assertThrows(AppException.class, () -> service.handleWebhook("raw", "invalid"));

        assertEquals(401, error.getStatus().value());
        verifyNoInteractions(repository, orders);
    }

    private Map<String,Object> order(String userId, String status) {
        return Map.of("userId", userId, "status", status, "totalMinor", 900L, "currency", "MAD");
    }
}
