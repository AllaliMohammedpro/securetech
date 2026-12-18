package com.securetech.payments;

import com.google.cloud.Timestamp;
import com.securetech.exception.AppException;
import com.securetech.orders.OrderService;
import com.securetech.payments.dto.CreatePaymentRequest;
import com.securetech.payments.dto.PaymentResponse;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.Map;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Objects;

@Service
public class PaymentService {
    private final PaymentRepository repository;
    private final OrderService orders;
    private final ObjectProvider<PaymentGateway> gatewayProvider;

    public PaymentService(PaymentRepository repository, OrderService orders, ObjectProvider<PaymentGateway> gatewayProvider) {
        this.repository = repository; this.orders = orders; this.gatewayProvider = gatewayProvider;
    }

    public PaymentResponse create(String userId, CreatePaymentRequest request, String idempotencyKey) {
        Map<String,Object> order = orders.requireOrder(request.orderId());
        if (!userId.equals(order.get("userId"))) throw new AppException("Commande introuvable.", HttpStatus.NOT_FOUND);
        if (!"AWAITING_PAYMENT".equals(order.get("status"))) throw new AppException("Cette commande n'attend pas de paiement.", HttpStatus.CONFLICT);
        Map<String,Object> active = repository.findActiveForOrder(request.orderId());
        if (active != null) return view(active);
        PaymentGateway gateway = gatewayProvider.getIfAvailable();
        if (gateway == null) throw new AppException("Aucun fournisseur de paiement n'est configuré.", HttpStatus.SERVICE_UNAVAILABLE);
        String safeKey = idempotencyKey == null || idempotencyKey.isBlank() ? java.util.UUID.randomUUID().toString() : idempotencyKey.trim();
        if (safeKey.length() > 128) throw new AppException("La clé d'idempotence est trop longue.", HttpStatus.BAD_REQUEST);
        String paymentId = digest(userId + ":" + safeKey);
        Map<String,Object> existing = repository.findIfExists(paymentId);
        if (existing != null) return view(existing);
        PaymentGateway.CheckoutSession session = gateway.createCheckout(paymentId, request.orderId(),
                ((Number)order.get("totalMinor")).longValue(), String.valueOf(order.get("currency")), safeKey);
        if (session == null || session.providerReference() == null || session.checkoutUrl() == null)
            throw new AppException("Le fournisseur de paiement a retourné une réponse invalide.", HttpStatus.BAD_GATEWAY);
        Timestamp now = Timestamp.now();
        Map<String,Object> doc = new HashMap<>();
        doc.put("orderId", request.orderId()); doc.put("userId", userId); doc.put("status", "PENDING");
        doc.put("method", request.method().trim().toUpperCase()); doc.put("provider", session.provider());
        doc.put("providerReference", session.providerReference()); doc.put("checkoutUrl", session.checkoutUrl());
        if (gateway instanceof SimulatedPaymentGateway simulatedGateway) {
            doc.put("checkoutToken", simulatedGateway.checkoutToken(paymentId, request.orderId()));
        }
        doc.put("currency", order.get("currency")); doc.put("amountMinor", order.get("totalMinor"));
        doc.put("idempotencyKey", safeKey); doc.put("createdAt", now); doc.put("updatedAt", now);
        repository.save(paymentId, doc);
        return view(repository.find(paymentId));
    }

    public PaymentResponse getForUser(String userId, String id) {
        Map<String,Object> payment = repository.find(id);
        if (!userId.equals(payment.get("userId"))) throw new AppException("Paiement introuvable.", HttpStatus.NOT_FOUND);
        return view(payment);
    }

    public void handleWebhook(String rawBody, String signature) {
        PaymentGateway gateway = gatewayProvider.getIfAvailable();
        if (gateway == null) throw new AppException("Aucun fournisseur de paiement n'est configuré.", HttpStatus.SERVICE_UNAVAILABLE);
        PaymentGateway.VerifiedPaymentEvent event;
        try { event = gateway.verifyWebhook(rawBody, signature); }
        catch (RuntimeException ex) { throw new AppException("Signature ou événement de paiement invalide.", HttpStatus.UNAUTHORIZED); }
        if (event == null || event.paymentId() == null || event.orderId() == null)
            throw new AppException("Événement de paiement invalide.", HttpStatus.BAD_REQUEST);
        Map<String,Object> payment = repository.find(event.paymentId());
        if (!event.orderId().equals(payment.get("orderId"))
                || !Objects.equals(event.providerReference(), payment.get("providerReference")))
            throw new AppException("L'événement ne correspond pas au paiement attendu.", HttpStatus.CONFLICT);
        if (!"PENDING".equals(payment.get("status"))) return;
        if ("SUCCEEDED".equals(event.status())) {
            orders.markPaid(event.orderId());
            repository.updateStatus(event.paymentId(), "SUCCEEDED", event.providerReference());
        } else if ("FAILED".equals(event.status())) {
            repository.updateStatus(event.paymentId(), "FAILED", event.providerReference());
        } else {
            throw new AppException("Statut de paiement non pris en charge.", HttpStatus.BAD_REQUEST);
        }
    }

    private PaymentResponse view(Map<String,Object> data) {
        Object timestamp = data.get("createdAt");
        return new PaymentResponse((String)data.get("id"), (String)data.get("orderId"), (String)data.get("status"),
                (String)data.get("method"), (String)data.get("provider"), (String)data.get("checkoutUrl"),
                (String)data.get("currency"), ((Number)data.get("amountMinor")).longValue(),
                timestamp instanceof Timestamp t ? t.toDate().toInstant() : null);
    }
    private String digest(String value) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); }
        catch (NoSuchAlgorithmException ex) { throw new IllegalStateException("SHA-256 indisponible", ex); }
    }
}
