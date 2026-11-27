package com.securetech.exception;

import org.springframework.http.HttpStatus;

/**
 * Exception déclenchée lors du dépassement du quota de requêtes (Rate Limiting).
 * Renvoie un code HTTP 429 Too Many Requests avec le délai d'attente (Retry-After).
 */
public class RateLimitExceededException extends AppException {

    private final long retryAfterSeconds;

    public RateLimitExceededException(String message, long retryAfterSeconds) {
        super(message, HttpStatus.TOO_MANY_REQUESTS);
        this.retryAfterSeconds = retryAfterSeconds;
    }

    public long getRetryAfterSeconds() {
        return retryAfterSeconds;
    }
}
