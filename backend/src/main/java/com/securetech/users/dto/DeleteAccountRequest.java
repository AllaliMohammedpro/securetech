package com.securetech.users.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Requête de suppression de son propre compte utilisateur (Droit à l'oubli RGPD).
 * Règle AppSec : Confirmation explicite du mot de passe requise pour éviter les attaques CSRF / clickjacking.
 */
public record DeleteAccountRequest(
        @NotBlank(message = "Le mot de passe de confirmation est obligatoire pour supprimer le compte.")
        String password
) {}
