package com.securetech.products.dto;

import java.math.BigDecimal;

/**
 * Représentation publique d'un produit.
 */
public record ProductDto(
        String id,
        String name,
        String description,
        String category,
        String brand,
        BigDecimal price,
        BigDecimal originalPrice,
        int stock,
        String imageUrl,
        double ratingAverage,
        int ratingCount
) {}
