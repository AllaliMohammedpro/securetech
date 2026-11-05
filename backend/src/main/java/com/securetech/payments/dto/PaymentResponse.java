package com.securetech.payments.dto;

import java.time.Instant;

public record PaymentResponse(String id, String orderId, String status, String method, String provider,
                              String checkoutUrl, String currency, long amountMinor, Instant createdAt) {}
