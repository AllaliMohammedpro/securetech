package com.securetech.products;

import com.securetech.exception.RateLimitExceededException;
import com.securetech.products.controller.PublicApiRateLimiter;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

class PublicApiRateLimiterTest {

    private static MockHttpServletRequest from(String ip) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr(ip);
        return request;
    }

    @Test
    @DisplayName("[SEC-P2-60] Au-delà du quota, la lecture publique renvoie 429 (RateLimitExceeded)")
    void exceedingQuotaIsRejected() {
        PublicApiRateLimiter limiter = new PublicApiRateLimiter(3, 60);
        MockHttpServletRequest request = from("10.0.0.1");
        for (int i = 0; i < 3; i++) {
            assertDoesNotThrow(() -> limiter.check(request));
        }
        assertThrows(RateLimitExceededException.class, () -> limiter.check(request));
    }

    @Test
    @DisplayName("[SEC-P2-61] Le quota est par client et l'en-tête X-Forwarded-For falsifié est ignoré")
    void quotaIsPerClientAndIgnoresSpoofedHeader() {
        PublicApiRateLimiter limiter = new PublicApiRateLimiter(1, 60);
        MockHttpServletRequest first = from("10.0.0.1");
        limiter.check(first);

        MockHttpServletRequest spoofed = from("10.0.0.1");
        spoofed.addHeader("X-Forwarded-For", "203.0.113.9");
        assertThrows(RateLimitExceededException.class, () -> limiter.check(spoofed));

        assertDoesNotThrow(() -> limiter.check(from("10.0.0.2")));
    }
}
