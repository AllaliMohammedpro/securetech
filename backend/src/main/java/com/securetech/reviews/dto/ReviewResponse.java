package com.securetech.reviews.dto;

import java.time.Instant;

public record ReviewResponse(String id, String productId, int rating, String comment,
                             boolean verifiedPurchase, Instant createdAt, Instant updatedAt) {}
