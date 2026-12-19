package com.securetech.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * DTO de connexion utilisateur.
 */
public record LoginRequest(
        @NotBlank(message = "L'adresse email est obligatoire.")
        @Email(message = "Format d'adresse email invalide.")
        @Size(max = 120, message = "L'adresse email ne doit pas dépasser 120 caractères.")
        String email,

        @NotBlank(message = "Le mot de passe est obligatoire.")
        @Size(max = 64, message = "Le mot de passe ne doit pas dépasser 64 caractères.")
        String password
) {
    public String normalizedEmail() {
        return email != null ? email.trim().toLowerCase() : "";
    }
}
