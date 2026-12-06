package com.securetech.categories.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/**
 * Création / renommage d'une catégorie (réservé à l'administrateur).
 * Le motif est identique à celui du champ "category" d'un produit.
 */
public record CategoryRequest(
        @NotBlank(message = "Le nom est obligatoire.")
        @Pattern(regexp = "^[\\p{L}0-9 &'-]{1,50}$", message = "Nom de catégorie invalide.")
        String name
) {}
