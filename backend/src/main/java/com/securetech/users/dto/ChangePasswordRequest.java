package com.securetech.users.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Requête de modification de mot de passe utilisateur.
 * Règles AppSec :
 * 1. Ancien mot de passe obligatoire pour prouver la possession du compte.
 * 2. Nouveau mot de passe entre 12 et 64 caractères (conforme OWASP ASVS v4.0).
 */
public record ChangePasswordRequest(
        @NotBlank(message = "Le mot de passe actuel est obligatoire.")
        String currentPassword,

        @NotBlank(message = "Le nouveau mot de passe est obligatoire.")
        @Size(min = 12, max = 64, message = "Le nouveau mot de passe doit comporter entre 12 et 64 caractères.")
        String newPassword,

        @NotBlank(message = "La confirmation du nouveau mot de passe est obligatoire.")
        String confirmNewPassword
) {}
