package com.securetech.products.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.util.Map;

/**
 * DTO de création et mise à jour d'un produit électronique avec validation stricte AppSec.
 */
public record ProductCreateRequest(
        @NotBlank(message = "Le nom du produit est obligatoire")
        @Size(max = 120, message = "Le nom ne doit pas dépasser 120 caractères")
        String name,

        @NotBlank(message = "La marque est obligatoire")
        @Size(max = 60, message = "La marque ne doit pas dépasser 60 caractères")
        String brand,

        @NotBlank(message = "La catégorie est obligatoire")
        @Size(max = 60, message = "La catégorie ne doit pas dépasser 60 caractères")
        String category,

        @NotBlank(message = "La description est obligatoire")
        @Size(max = 2000, message = "La description ne doit pas dépasser 2000 caractères")
        String description,

        @NotNull(message = "Le prix est obligatoire")
        @Positive(message = "Le prix doit être strictement supérieur à zéro")
        Double price,

        @PositiveOrZero(message = "Le prix d'origine doit être supérieur ou égal à zéro")
        Double originalPrice,

        @PositiveOrZero(message = "La quantité en stock doit être positive ou nulle")
        int stockQuantity,

        String imageUrl,

        String badge,

        boolean featured,

        Map<String, String> specs,

        String warranty
) {}

