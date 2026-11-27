package com.securetech.auth;

import com.securetech.auth.service.RateLimiterService;
import com.securetech.exception.RateLimitExceededException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class RateLimiterServiceTest {

    private RateLimiterService rateLimiterService;

    @BeforeEach
    void setUp() {
        // Capacité de 5 requêtes par 15 minutes
        rateLimiterService = new RateLimiterService(5, 15);
        rateLimiterService.clearRateLimits();
    }

    @Test
    @DisplayName("[SEC-013] Les 5 premières tentatives de connexion sont autorisées")
    void testFirstRequestsAllowed() {
        String ip = "192.168.1.100";
        String email = "target@securetech.local";

        for (int i = 0; i < 5; i++) {
            assertDoesNotThrow(() -> rateLimiterService.checkLoginRateLimit(ip, email));
        }
    }

    @Test
    @DisplayName("[SEC-013] La 6ème tentative déclenche RateLimitExceededException (429) avec délai Retry-After")
    void testSixthRequestBlocked() {
        String ip = "192.168.1.101";
        String email = "victim@securetech.local";

        for (int i = 0; i < 5; i++) {
            rateLimiterService.checkLoginRateLimit(ip, email);
        }

        RateLimitExceededException ex = assertThrows(RateLimitExceededException.class, () ->
                rateLimiterService.checkLoginRateLimit(ip, email)
        );

        assertEquals(900L, ex.getRetryAfterSeconds());
        assertEquals(429, ex.getStatus().value());
    }

    @Test
    @DisplayName("[SEC-013] Rate limiting par IP bloque même avec des comptes différents (Attaque Credential Stuffing)")
    void testCredentialStuffingBlockedByIp() {
        String attackerIp = "10.0.0.99";

        for (int i = 0; i < 5; i++) {
            rateLimiterService.checkLoginRateLimit(attackerIp, "user" + i + "@securetech.local");
        }

        assertThrows(RateLimitExceededException.class, () ->
                rateLimiterService.checkLoginRateLimit(attackerIp, "anotherUser@securetech.local")
        );
    }
}
