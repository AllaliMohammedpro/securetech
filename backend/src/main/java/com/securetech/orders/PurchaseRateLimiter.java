package com.securetech.orders;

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
 * Limitation de débit par utilisateur sur le panier et la validation de commande
 * (cahier S3.4, OWASP API4 : consommation de ressources non maîtrisée).
 */
@Component
public class PurchaseRateLimiter {

    private final int cartCapacity;
    private final int cartSeconds;
    private final int orderCapacity;
    private final int orderMinutes;
    private final Map<String, Bucket> cartBuckets = new ConcurrentHashMap<>();
    private final Map<String, Bucket> orderBuckets = new ConcurrentHashMap<>();

    public PurchaseRateLimiter(@Value("${securetech.rate-limit.cart.capacity:60}") int cartCapacity,
                               @Value("${securetech.rate-limit.cart.duration-seconds:60}") int cartSeconds,
                               @Value("${securetech.rate-limit.orders.capacity:10}") int orderCapacity,
                               @Value("${securetech.rate-limit.orders.duration-minutes:10}") int orderMinutes) {
        this.cartCapacity = cartCapacity;
        this.cartSeconds = cartSeconds;
        this.orderCapacity = orderCapacity;
        this.orderMinutes = orderMinutes;
    }

    public void checkCart(String userId) {
        Bucket bucket = cartBuckets.computeIfAbsent(userId, k -> bucket(cartCapacity, Duration.ofSeconds(cartSeconds)));
        if (!bucket.tryConsume(1))
            throw new RateLimitExceededException("Trop d'actions sur le panier. Veuillez patienter un instant.", cartSeconds);
    }

    public void checkOrder(String userId) {
        Bucket bucket = orderBuckets.computeIfAbsent(userId, k -> bucket(orderCapacity, Duration.ofMinutes(orderMinutes)));
        if (!bucket.tryConsume(1))
            throw new RateLimitExceededException("Trop de validations de commande. Veuillez patienter avant de réessayer.", (long) orderMinutes * 60);
    }

    private static Bucket bucket(int capacity, Duration period) {
        return Bucket.builder()
                .addLimit(Bandwidth.classic(capacity, Refill.intervally(capacity, period)))
                .build();
    }
}
