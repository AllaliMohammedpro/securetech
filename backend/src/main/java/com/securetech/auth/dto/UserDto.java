package com.securetech.auth.dto;

/**
 * DTO public représentant le profil d'un utilisateur sans aucune donnée sensible.
 * Règle d'or AppSec : Zéro fuite de hash, statut de verrouillage ou token interne.
 */
public record UserDto(
        String id,
        String email,
        String firstName,
        String lastName,
        String phoneNumber,
        String role,
        String status,
        boolean emailVerified,
        String createdAt,
        String lastLoginAt
) {
    public UserDto(String id, String email, String firstName, String lastName, String role) {
        this(id, email, firstName, lastName, null, role, "ACTIVE", false, null, null);
    }

    public UserDto(String id, String email, String firstName, String lastName, String role, boolean emailVerified) {
        this(id, email, firstName, lastName, null, role, "ACTIVE", emailVerified, null, null);
    }

    public UserDto(String id, String email, String firstName, String lastName, String phoneNumber, String role, String status, String createdAt, String lastLoginAt) {
        this(id, email, firstName, lastName, phoneNumber, role, status, false, createdAt, lastLoginAt);
    }
}
