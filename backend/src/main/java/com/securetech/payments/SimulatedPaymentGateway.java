package com.securetech.payments;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.UUID;

/** Local project payment simulation. It never collects or stores card details. */
@Component
public class SimulatedPaymentGateway implements PaymentGateway {
    private final ObjectMapper objectMapper;
    private final byte[] signingKey;

    public SimulatedPaymentGateway(ObjectMapper objectMapper,
                                   @Value("${securetech.payments.simulation.signing-secret}") String signingSecret) {
        this.objectMapper = objectMapper;
        this.signingKey = signingSecret.getBytes(StandardCharsets.UTF_8);
        if (signingKey.length < 32) {
            throw new IllegalArgumentException("La clé de signature de paiement simulé doit contenir au moins 32 octets.");
        }
    }

    @Override
    public CheckoutSession createCheckout(String paymentId, String orderId, long amountMinor,
                                          String currency, String idempotencyKey) {
        String reference = "sim_" + paymentId.substring(0, Math.min(16, paymentId.length()));
        return new CheckoutSession("SIMULATED", reference,
                "/api/payments/simulation/checkout/" + paymentId);
    }

    @Override
    public VerifiedPaymentEvent verifyWebhook(String rawBody, String signature) {
        if (rawBody == null || signature == null || !signature.matches("[a-fA-F0-9]{64}")) {
            throw new IllegalArgumentException("Signature absente ou mal formée.");
        }
        String expected = sign(rawBody);
        if (!MessageDigest.isEqual(expected.getBytes(StandardCharsets.US_ASCII),
                signature.toLowerCase().getBytes(StandardCharsets.US_ASCII))) {
            throw new IllegalArgumentException("Signature invalide.");
        }
        try {
            JsonNode body = objectMapper.readTree(rawBody);
            String paymentId = text(body, "paymentId");
            String orderId = text(body, "orderId");
            String reference = text(body, "providerReference");
            String status = text(body, "status");
            if (!"SUCCEEDED".equals(status) && !"FAILED".equals(status)) {
                throw new IllegalArgumentException("Statut de simulation non accepté.");
            }
            return new VerifiedPaymentEvent(paymentId, orderId, reference, status);
        } catch (IllegalArgumentException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalArgumentException("Corps de callback invalide.", ex);
        }
    }

    /** Stable checkout token for a payment; used to sign the local simulation callback. */
    public String checkoutToken(String paymentId, String orderId) {
        return sign("checkout:" + paymentId + ":" + orderId);
    }

    /** The callback signature must be sent only by the backend simulation endpoint. */
    public String sign(String rawBody) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(signingKey, "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(rawBody.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException("Impossible de signer le callback de simulation.", ex);
        }
    }

    private String text(JsonNode body, String field) {
        JsonNode value = body.get(field);
        if (value == null || !value.isTextual() || value.asText().isBlank()) {
            throw new IllegalArgumentException("Champ de callback invalide: " + field);
        }
        return value.asText();
    }
}
