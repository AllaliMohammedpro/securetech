package com.securetech.cart.dto;

import java.time.Instant;
import java.util.List;

public record CartResponse(List<CartItemResponse> items, Instant updatedAt) {}
