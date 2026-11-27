package com.securetech.users.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/**
 * Requête administrateur pour modifier le rôle d'un utilisateur.
 */
public record AdminUpdateUserRoleRequest(
        @NotBlank(message = "Le rôle est obligatoire.")
        @Pattern(regexp = "^(ROLE_CLIENT|ROLE_ADMIN)$", message = "Le rôle doit être soit 'ROLE_CLIENT' soit 'ROLE_ADMIN'.")
        String role
) {}
