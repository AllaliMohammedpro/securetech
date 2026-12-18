package com.securetech.products.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

/**
 * Requête de création / modification d'un produit (réservée à l'administrateur).
 */
public record ProductRequest(
        @NotBlank(message = "Le nom est obligatoire.")
        @Size(max = 120, message = "Le nom ne doit pas dépasser 120 caractères.")
        String name,

        @NotBlank(message = "La description est obligatoire.")
        @Size(max = 2000, message = "La description ne doit pas dépasser 2000 caractères.")
        String description,

        @NotBlank(message = "La catégorie est obligatoire.")
        @Pattern(regexp = "^[\\p{L}0-9 &'-]{1,50}$", message = "Catégorie invalide.")
        String category,

        @NotBlank(message = "La marque est obligatoire.")
        @Pattern(regexp = "^[\\p{L}0-9 &'.-]{1,50}$", message = "Marque invalide.")
        String brand,

        @NotNull(message = "Le prix est obligatoire.")
        @DecimalMin(value = "0.01", message = "Le prix doit être strictement positif.")
        @DecimalMax(value = "1000000.00", message = "Prix trop élevé.")
        @Digits(integer = 7, fraction = 2, message = "Le prix doit avoir au plus 2 décimales.")
        BigDecimal price,

        @NotNull(message = "Le stock est obligatoire.")
        @Min(value = 0, message = "Le stock ne peut pas être négatif.")
        @Max(value = 100000, message = "Stock trop élevé.")
        Integer stock,

        @Size(max = 500, message = "URL d'image trop longue.")
        @Pattern(regexp = "^$|^https://[^\\s<>\"']+$", message = "L'image doit être une URL https valide.")
        String imageUrl,

        @DecimalMin(value = "0.01", message = "L'ancien prix doit être strictement positif.")
        @DecimalMax(value = "1000000.00", message = "Ancien prix trop élevé.")
        @Digits(integer = 7, fraction = 2, message = "L'ancien prix doit avoir au plus 2 décimales.")
        BigDecimal originalPrice
) {}
