package com.securetech.payments;

import com.securetech.payments.dto.CreatePaymentRequest;
import com.securetech.payments.dto.PaymentResponse;
import com.securetech.security.CurrentUser;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {
    private final PaymentService service;
    private final CurrentUser currentUser;
    public PaymentController(PaymentService service, CurrentUser currentUser) { this.service = service; this.currentUser = currentUser; }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public PaymentResponse create(@Valid @RequestBody CreatePaymentRequest request,
                                  @RequestHeader(value="Idempotency-Key", required=false) String idempotencyKey) {
        return service.create(currentUser.getId(), request, idempotencyKey);
    }
    @GetMapping("/{id}") public PaymentResponse get(@PathVariable String id) { return service.getForUser(currentUser.getId(), id); }

}
