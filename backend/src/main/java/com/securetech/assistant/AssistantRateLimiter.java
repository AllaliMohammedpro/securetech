package com.securetech.assistant;

import com.securetech.exception.RateLimitExceededException;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.Refill;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Quotas de l'assistant par utilisateur et global (OWASP LLM10 : consommation non bornée). */
@Component
public class AssistantRateLimiter {

    private final int perUser;
    private final int perUserMinutes;
    private final Bucket daily;
    private final Map<String, Bucket> users = new ConcurrentHashMap<>();

    public AssistantRateLimiter(@Value("${securetech.assistant.user-capacity:10}") int perUser,
                                @Value("${securetech.assistant.user-duration-minutes:10}") int perUserMinutes,
                                @Value("${securetech.assistant.daily-capacity:500}") int dailyCapacity) {
        this.perUser = perUser;
        this.perUserMinutes = perUserMinutes;
        this.daily = bucket(dailyCapacity, Duration.ofDays(1));
    }

    public void check(String userId) {
        Bucket mine = users.computeIfAbsent(userId, k -> bucket(perUser, Duration.ofMinutes(perUserMinutes)));
        if (!mine.tryConsume(1) || !daily.tryConsume(1)) {
            throw new RateLimitExceededException(
                    "Quota de l'assistant atteint. Veuillez patienter avant de réessayer.",
                    (long) perUserMinutes * 60);
        }
    }

    private static Bucket bucket(int capacity, Duration period) {
        return Bucket.builder()
                .addLimit(Bandwidth.classic(capacity, Refill.intervally(capacity, period)))
                .build();
    }
}
