package com.securetech.cart.dto;

import java.time.Instant;

public record CartItemResponse(String productId, int quantity, Instant updatedAt) {}
