package com.securetech.orders.dto;

import java.time.Instant;
import java.util.List;
import java.util.Map;

public record OrderResponse(String id, String status, String currency, long totalMinor,
                            List<Map<String, Object>> items, Map<String, String> shippingAddress,
                            Instant createdAt, Instant updatedAt) {}
