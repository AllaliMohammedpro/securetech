package com.securetech.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Choix d'un nouveau mot de passe avec le jeton reçu par email (la politique complète est vérifiée côté service). */
public record ResetPasswordRequest(
        @NotBlank(message = "Le jeton est obligatoire.")
        @Size(max = 200, message = "Jeton invalide.")
        String token,

        @NotBlank(message = "Le nouveau mot de passe est obligatoire.")
        @Size(min = 12, max = 64, message = "Le mot de passe doit comporter entre 12 et 64 caractères.")
        String newPassword
) {}
