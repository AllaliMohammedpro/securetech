package com.securetech.payments;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class SimulatedPaymentGatewayTest {
    private final SimulatedPaymentGateway gateway = new SimulatedPaymentGateway(new ObjectMapper(),
            "unit-test-simulation-signing-secret-longer-than-32-bytes");

    @Test
    void createsLocalCheckoutAndStableReference() {
        var checkout = gateway.createCheckout("12345678901234567890", "order-1", 1200, "MAD", "key-1");

        assertEquals("SIMULATED", checkout.provider());
        assertEquals("sim_1234567890123456", checkout.providerReference());
        assertEquals("/api/payments/simulation/checkout/12345678901234567890", checkout.checkoutUrl());
    }

    @Test
    void verifiesSignedSuccessEvent() {
        String body = "{\"paymentId\":\"payment-1\",\"orderId\":\"order-1\",\"providerReference\":\"sim-ref\",\"status\":\"SUCCEEDED\"}";

        var event = gateway.verifyWebhook(body, gateway.sign(body));

        assertEquals("payment-1", event.paymentId());
        assertEquals("order-1", event.orderId());
        assertEquals("sim-ref", event.providerReference());
        assertEquals("SUCCEEDED", event.status());
    }

    @Test
    void rejectsInvalidSignatureAndUnsupportedOutcome() {
        String body = "{\"paymentId\":\"p\",\"orderId\":\"o\",\"providerReference\":\"r\",\"status\":\"PAID\"}";

        assertThrows(IllegalArgumentException.class, () -> gateway.verifyWebhook(body, "0".repeat(64)));
        assertThrows(IllegalArgumentException.class, () -> gateway.verifyWebhook(body, gateway.sign(body)));
    }

    @Test
    void requiresSufficientSigningSecretEntropyLength() {
        assertThrows(IllegalArgumentException.class,
                () -> new SimulatedPaymentGateway(new ObjectMapper(), "too-short"));
    }
}
