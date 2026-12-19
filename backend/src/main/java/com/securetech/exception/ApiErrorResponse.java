package com.securetech.exception;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;
import java.util.Map;

/**
 * Format uniforme pour toutes les réponses d'erreur HTTP de l'API.
 * Règle d'or AppSec : Jamais de stack trace, jamais de détails internes exposés.
 * Un identifiant de corrélation unique (correlationId) permet le diagnostic côté serveur via les logs.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiErrorResponse(
        Instant timestamp,
        int status,
        String error,
        String message,
        String path,
        String correlationId,
        Map<String, String> validationErrors
) {
    public static ApiErrorResponse of(int status, String error, String message, String path, String correlationId) {
        return new ApiErrorResponse(Instant.now(), status, error, message, path, correlationId, null);
    }

    public static ApiErrorResponse withValidation(int status, String error, String message, String path, String correlationId, Map<String, String> validationErrors) {
        return new ApiErrorResponse(Instant.now(), status, error, message, path, correlationId, validationErrors);
    }
}
