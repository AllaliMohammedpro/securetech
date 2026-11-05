package com.securetech.payments;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Public callback route; the configured gateway adapter must verify the signature before processing. */
@RestController
@RequestMapping("/api/public/payments")
public class PaymentWebhookController {
    private final PaymentService service;
    public PaymentWebhookController(PaymentService service) { this.service = service; }

    @PostMapping("/webhook") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void webhook(@RequestBody String rawBody, @RequestHeader("X-Payment-Signature") String signature) {
        service.handleWebhook(rawBody, signature);
    }
}
