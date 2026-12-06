package com.securetech.payments;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.securetech.exception.AppException;
import com.securetech.payments.dto.SimulatePaymentRequest;
import com.securetech.security.CurrentUser;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** Authenticated project simulation flow; only this server-side route can emit signed outcomes. */
@RestController
@RequestMapping("/api/payments/simulation")
public class PaymentSimulationController {
    private final PaymentRepository payments;
    private final PaymentService service;
    private final CurrentUser currentUser;
    private final SimulatedPaymentGateway gateway;
    private final ObjectMapper objectMapper;

    public PaymentSimulationController(PaymentRepository payments, PaymentService service, CurrentUser currentUser,
                                       SimulatedPaymentGateway gateway, ObjectMapper objectMapper) {
        this.payments = payments;
        this.service = service;
        this.currentUser = currentUser;
        this.gateway = gateway;
        this.objectMapper = objectMapper;
    }

    @PostMapping("/{paymentId}/complete")
    public void complete(@PathVariable String paymentId, @Valid @RequestBody SimulatePaymentRequest request) {
        Map<String, Object> payment = payments.find(paymentId);
        if (!currentUser.getId().equals(payment.get("userId"))) {
            throw new AppException("Paiement introuvable.", HttpStatus.NOT_FOUND);
        }
        if (!"PENDING".equals(payment.get("status"))) {
            throw new AppException("Ce paiement n'est plus en attente.", HttpStatus.CONFLICT);
        }
        String checkoutToken = gateway.checkoutToken(paymentId, String.valueOf(payment.get("orderId")));
        if (!checkoutToken.equals(payment.get("checkoutToken"))) {
            throw new AppException("Session de paiement simulée invalide.", HttpStatus.CONFLICT);
        }
        Map<String, String> event = Map.of(
                "paymentId", paymentId,
                "orderId", String.valueOf(payment.get("orderId")),
                "providerReference", String.valueOf(payment.get("providerReference")),
                "status", request.outcome());
        try {
            String rawBody = objectMapper.writeValueAsString(event);
            service.handleWebhook(rawBody, gateway.sign(rawBody));
        } catch (JsonProcessingException ex) {
            throw new AppException("Impossible de finaliser la simulation de paiement.", HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }
}
