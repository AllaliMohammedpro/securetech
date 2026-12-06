package com.securetech.orders;

import com.securetech.exception.RateLimitExceededException;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class PurchaseRateLimiterTest {

    @Test
    void cartIsLimitedPerUser() {
        PurchaseRateLimiter limiter = new PurchaseRateLimiter(3, 60, 10, 10);
        for (int i = 0; i < 3; i++) limiter.checkCart("user-1");

        RateLimitExceededException error = assertThrows(RateLimitExceededException.class, () -> limiter.checkCart("user-1"));

        assertEquals(429, error.getStatus().value());
        assertDoesNotThrow(() -> limiter.checkCart("user-2"));
    }

    @Test
    void orderValidationIsLimitedPerUser() {
        PurchaseRateLimiter limiter = new PurchaseRateLimiter(60, 60, 2, 10);
        limiter.checkOrder("user-1");
        limiter.checkOrder("user-1");

        RateLimitExceededException error = assertThrows(RateLimitExceededException.class, () -> limiter.checkOrder("user-1"));

        assertEquals(600, error.getRetryAfterSeconds());
        assertDoesNotThrow(() -> limiter.checkOrder("user-2"));
    }

    @Test
    void cartAndOrderQuotasAreIndependent() {
        PurchaseRateLimiter limiter = new PurchaseRateLimiter(1, 60, 1, 10);
        limiter.checkCart("user-1");

        assertDoesNotThrow(() -> limiter.checkOrder("user-1"));
    }
}
