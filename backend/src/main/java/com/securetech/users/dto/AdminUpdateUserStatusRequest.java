package com.securetech.users.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/**
 * Requête administrateur pour modifier le statut d'un utilisateur.
 */
public record AdminUpdateUserStatusRequest(
        @NotBlank(message = "Le statut est obligatoire.")
        @Pattern(regexp = "^(ACTIVE|SUSPENDED|DISABLED)$", message = "Le statut doit être 'ACTIVE', 'SUSPENDED' ou 'DISABLED'.")
        String status
) {}
