package com.securetech.payments.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record SimulatePaymentRequest(@NotBlank @Pattern(regexp = "SUCCEEDED|FAILED") String outcome) {}
