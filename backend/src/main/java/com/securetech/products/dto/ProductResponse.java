package com.securetech.products.dto;

import java.util.Map;

/**
 * DTO de réponse pour un produit électronique.
 * Conçu pour fournir les informations complètes nécessaires aux vues e-commerce modernes.
 */
public record ProductResponse(
        String id,
        String name,
        String brand,
        String category,
        String description,
        Double price,
        Double originalPrice,
        Integer discountPercentage,
        int stockQuantity,
        boolean inStock,
        String imageUrl,
        Double rating,
        int reviewCount,
        String badge,
        boolean featured,
        Map<String, String> specs,
        String warranty,
        String createdAt
) {}

