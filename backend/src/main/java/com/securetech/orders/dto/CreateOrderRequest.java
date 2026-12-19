package com.securetech.orders.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record CreateOrderRequest(@NotNull @Valid ShippingAddressRequest shippingAddress) {}
