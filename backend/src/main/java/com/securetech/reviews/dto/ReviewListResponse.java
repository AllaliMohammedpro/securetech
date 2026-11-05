package com.securetech.reviews.dto;

import java.util.List;

public record ReviewListResponse(String productId, long count, double averageRating, List<ReviewResponse> reviews) {}
