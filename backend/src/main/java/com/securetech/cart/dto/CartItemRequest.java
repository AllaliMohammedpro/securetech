package com.securetech.cart.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CartItemRequest(@NotBlank @Size(max=128) @Pattern(regexp="^[^/]+$") String productId,
                              @Min(1) @Max(99) int quantity) {}
