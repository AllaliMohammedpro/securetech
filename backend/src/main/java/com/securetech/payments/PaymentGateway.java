package com.securetech.payments;

/** Implement this port in a provider-specific adapter. Raw card data must never enter this API. */
public interface PaymentGateway {
    CheckoutSession createCheckout(String paymentId, String orderId, long amountMinor, String currency, String idempotencyKey);
    /** Verify the provider signature and parse its raw callback. Never trust callback fields before verification. */
    VerifiedPaymentEvent verifyWebhook(String rawBody, String signature);
    record CheckoutSession(String provider, String providerReference, String checkoutUrl) {}
    record VerifiedPaymentEvent(String paymentId, String orderId, String providerReference, String status) {}
}
