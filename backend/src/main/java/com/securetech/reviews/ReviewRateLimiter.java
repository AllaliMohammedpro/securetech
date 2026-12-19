package com.securetech.reviews;

import com.securetech.exception.RateLimitExceededException;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.Refill;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Limitation de débit des écritures d'avis (publication et suppression) par utilisateur authentifié.
 * Menace du threat model : abus d'API / spam d'avis. L'identifiant vient du JWT, jamais de la requête.
 */
@Component
public class ReviewRateLimiter {

    private final int capacity;
    private final int durationMinutes;
    private final Map<String, Bucket> buckets = new ConcurrentHashMap<>();

    public ReviewRateLimiter(
            @Value("${securetech.security.rate-limit.review-capacity:5}") int capacity,
            @Value("${securetech.security.rate-limit.review-duration-minutes:10}") int durationMinutes
    ) {
        this.capacity = capacity;
        this.durationMinutes = durationMinutes;
    }

    public void check(String userId) {
        Bucket bucket = buckets.computeIfAbsent(userId, k -> Bucket.builder()
                .addLimit(Bandwidth.classic(capacity, Refill.intervally(capacity, Duration.ofMinutes(durationMinutes))))
                .build());
        if (!bucket.tryConsume(1)) {
            throw new RateLimitExceededException(
                    "Trop d'opérations sur les avis. Veuillez patienter avant de réessayer.",
                    (long) durationMinutes * 60);
        }
    }
}
