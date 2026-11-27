package com.securetech.users.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Requête de mise à jour du profil utilisateur connecté.
 * Règles AppSec :
 * 1. Zéro modification de rôle ou d'email via ce DTO (Anti-Mass Assignment / Anti-Privilege Escalation).
 * 2. Contrôle strict de longueur et validation du format de téléphone.
 */
public record UpdateProfileRequest(
        @NotBlank(message = "Le prénom est obligatoire.")
        @Size(min = 2, max = 50, message = "Le prénom doit comporter entre 2 et 50 caractères.")
        String firstName,

        @NotBlank(message = "Le nom est obligatoire.")
        @Size(min = 2, max = 50, message = "Le nom doit comporter entre 2 et 50 caractères.")
        String lastName,

        @Pattern(regexp = "^$|^\\+?[0-9]{7,15}$", message = "Format de numéro de téléphone invalide (7 à 15 chiffres, indicatif optionnel).")
        String phoneNumber
) {}
