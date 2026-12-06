package com.securetech.products.controller;

import com.securetech.exception.RateLimitExceededException;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.Refill;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Limitation de débit des lectures publiques du catalogue (OWASP API4 : consommation de ressources).
 * Clé = adresse de la connexion TCP (getRemoteAddr) : l'en-tête X-Forwarded-For, falsifiable par le client, est ignoré.
 * La table est bornée pour éviter qu'un attaquant ne sature la mémoire avec de fausses sources.
 */
@Component
public class PublicApiRateLimiter {

    private static final int MAX_TRACKED_CLIENTS = 10_000;

    private final int capacity;
    private final int durationSeconds;
    private final Map<String, Bucket> buckets = new ConcurrentHashMap<>();

    public PublicApiRateLimiter(
            @Value("${securetech.security.rate-limit.catalog-capacity:120}") int capacity,
            @Value("${securetech.security.rate-limit.catalog-duration-seconds:60}") int durationSeconds
    ) {
        this.capacity = capacity;
        this.durationSeconds = durationSeconds;
    }

    public void check(HttpServletRequest request) {
        if (buckets.size() > MAX_TRACKED_CLIENTS) {
            buckets.clear();
        }
        Bucket bucket = buckets.computeIfAbsent(request.getRemoteAddr(), k -> Bucket.builder()
                .addLimit(Bandwidth.classic(capacity, Refill.intervally(capacity, Duration.ofSeconds(durationSeconds))))
                .build());
        if (!bucket.tryConsume(1)) {
            throw new RateLimitExceededException(
                    "Trop de requêtes sur le catalogue. Veuillez patienter avant de réessayer.", durationSeconds);
        }
    }
}
