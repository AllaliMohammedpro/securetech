package com.securetech.products.dto;

/**
 * DTO d'information de catégorie de produits électroniques (téléphones, ordinateurs, imprimantes, etc.).
 */
public record ProductCategoryResponse(
        String id,
        String name,
        String icon,
        String description,
        long productCount
) {}

