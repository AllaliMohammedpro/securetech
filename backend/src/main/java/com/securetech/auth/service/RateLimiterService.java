package com.securetech.auth.service;

import com.securetech.exception.RateLimitExceededException;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.Refill;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Service de limitation de débit (Rate Limiting) avec Bucket4j.
 * Protège contre le bruteforce, le credential stuffing et les attaques par déni de service.
 */
@Service
public class RateLimiterService {

    private final int capacity;
    private final int durationMinutes;

    private final Map<String, Bucket> ipBuckets = new ConcurrentHashMap<>();
    private final Map<String, Bucket> accountBuckets = new ConcurrentHashMap<>();

    public RateLimiterService(
            @Value("${securetech.security.rate-limit.login-capacity:5}") int capacity,
            @Value("${securetech.security.rate-limit.login-duration-minutes:15}") int durationMinutes
    ) {
        this.capacity = capacity;
        this.durationMinutes = durationMinutes;
    }

    private Bucket createBucket() {
        Refill refill = Refill.intervally(capacity, Duration.ofMinutes(durationMinutes));
        Bandwidth limit = Bandwidth.classic(capacity, refill);
        return Bucket.builder().addLimit(limit).build();
    }

    public void checkLoginRateLimit(String clientIp, String email) {
        long retryAfterSeconds = (long) durationMinutes * 60;

        // 1. Contrôle par adresse IP
        String safeIp = (clientIp != null && !clientIp.isBlank()) ? clientIp : "127.0.0.1";
        Bucket ipBucket = ipBuckets.computeIfAbsent(safeIp, k -> createBucket());
        if (!ipBucket.tryConsume(1)) {
            throw new RateLimitExceededException(
                    "Trop de tentatives depuis cette adresse IP. Veuillez patienter avant de réessayer.",
                    retryAfterSeconds
            );
        }

        // 2. Contrôle par compte (email normalisé)
        if (email != null && !email.isBlank()) {
            String normalizedEmail = email.trim().toLowerCase();
            Bucket accountBucket = accountBuckets.computeIfAbsent(normalizedEmail, k -> createBucket());
            if (!accountBucket.tryConsume(1)) {
                throw new RateLimitExceededException(
                        "Trop de tentatives pour ce compte. Veuillez patienter avant de réessayer.",
                        retryAfterSeconds
                );
            }
        }
    }

    public void checkRegistrationRateLimit(String clientIp) {
        long retryAfterSeconds = (long) durationMinutes * 60;
        String safeIp = (clientIp != null && !clientIp.isBlank()) ? clientIp : "127.0.0.1";
        Bucket ipBucket = ipBuckets.computeIfAbsent("reg:" + safeIp, k -> createBucket());
        if (!ipBucket.tryConsume(1)) {
            throw new RateLimitExceededException(
                    "Trop de demandes de création de compte depuis cette IP. Veuillez patienter.",
                    retryAfterSeconds
            );
        }
    }

    public void checkRefreshRateLimit(String clientIp) {
        long retryAfterSeconds = 60; // 1 minute
        String safeIp = (clientIp != null && !clientIp.isBlank()) ? clientIp : "127.0.0.1";
        Bucket ipBucket = ipBuckets.computeIfAbsent("ref:" + safeIp, k -> {
            Refill refill = Refill.intervally(20, Duration.ofMinutes(1));
            return Bucket.builder().addLimit(Bandwidth.classic(20, refill)).build();
        });
        if (!ipBucket.tryConsume(1)) {
            throw new RateLimitExceededException(
                    "Fréquence de rafraîchissement excessive. Veuillez patienter.",
                    retryAfterSeconds
            );
        }
    }

    public void clearRateLimits() {
        ipBuckets.clear();
        accountBuckets.clear();
    }
}
