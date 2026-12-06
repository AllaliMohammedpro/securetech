package com.securetech.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Demande d'un lien de réinitialisation de mot de passe. */
public record ForgotPasswordRequest(
        @NotBlank(message = "L'adresse email est obligatoire.")
        @Email(message = "Format d'adresse email invalide.")
        @Size(max = 120, message = "L'adresse email ne doit pas dépasser 120 caractères.")
        String email
) {
    public String normalizedEmail() {
        return email != null ? email.trim().toLowerCase() : "";
    }
}
