package com.securetech.payments.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreatePaymentRequest(@NotBlank String orderId, @NotBlank @Size(max=40) String method) {}
