package com.securetech.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * DTO d'inscription client.
 * Règles d'or AppSec :
 * 1. Zéro champ 'role' : Le client ne peut jamais s'attribuer le rôle ADMIN (Protection Anti-Mass Assignment).
 * 2. Politique de mot de passe stricte : min 12, max 64 caractères (Anti-DoS CPU BCrypt).
 * 3. Normalisation d'email (nettoyé et converti en minuscules).
 */
public record RegisterRequest(
        @NotBlank(message = "L'adresse email est obligatoire.")
        @Email(message = "Format d'adresse email invalide.")
        @Size(max = 120, message = "L'adresse email ne doit pas dépasser 120 caractères.")
        String email,

        @NotBlank(message = "Le mot de passe est obligatoire.")
        @Size(min = 12, max = 64, message = "Le mot de passe doit comporter entre 12 et 64 caractères.")
        @Pattern(
                regexp = "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[-@$!%*?&#^()_+=\\[\\]{};':\"\\\\|,.<>/?]).*$",
                message = "Le mot de passe doit contenir au moins une majuscule, une minuscule, un chiffre et un caractère spécial."
        )
        String password,

        @NotBlank(message = "Le prénom est obligatoire.")
        @Size(min = 2, max = 50, message = "Le prénom doit comporter entre 2 et 50 caractères.")
        String firstName,

        @NotBlank(message = "Le nom est obligatoire.")
        @Size(min = 2, max = 50, message = "Le nom doit comporter entre 2 et 50 caractères.")
        String lastName
) {
    public String normalizedEmail() {
        return email != null ? email.trim().toLowerCase() : "";
    }
}
