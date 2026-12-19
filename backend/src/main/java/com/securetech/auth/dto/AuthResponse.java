package com.securetech.auth.dto;

/**
 * Réponse d'authentification renvoyée après connexion ou inscription réussie.
 * Si l'inscription exige une confirmation, le compte est renvoyé sans session
 * avec accessToken et tokenType nuls et expiresInSeconds à zéro.
 * Note de sécurité : Le refresh token est délivré via un cookie HttpOnly Secure et n'apparaît pas dans le corps JSON.
 */
public record AuthResponse(
        String accessToken,
        String tokenType,
        long expiresInSeconds,
        UserDto user
) {
    public static AuthResponse of(String accessToken, long expiresInSeconds, UserDto user) {
        return new AuthResponse(accessToken, "Bearer", expiresInSeconds, user);
    }
}
