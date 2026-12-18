package com.securetech.auth.service;

import com.google.cloud.Timestamp;
import com.securetech.auth.model.EmailVerificationTokenDocument;
import com.securetech.auth.model.UserDocument;
import com.securetech.auth.repository.FirestoreAuditLogRepository;
import com.securetech.auth.repository.FirestoreEmailVerificationTokenRepository;
import com.securetech.auth.repository.FirestorePasswordResetTokenRepository;
import com.securetech.auth.repository.FirestoreRefreshTokenRepository;
import com.securetech.auth.repository.FirestoreUserRepository;
import com.securetech.exception.BusinessRuleException;
import com.securetech.exception.RateLimitExceededException;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.Refill;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Mot de passe oublié (cahier F1.10) : lien à usage unique envoyé par email (simulé en local).
 * Garanties AppSec :
 * 1. Réponse identique que le compte existe ou non (anti-énumération).
 * 2. Jeton aléatoire long, stocké uniquement haché (SHA-256), valable peu de temps, usage unique.
 * 3. Limitation de débit par adresse IP.
 * 4. Politique de mot de passe identique à l'inscription, et toutes les sessions sont révoquées après le changement.
 */
@Service
public class PasswordResetService {

    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);
    static final String GENERIC_MESSAGE = "Si un compte actif correspond à cette adresse, un email de réinitialisation vient d'être envoyé.";
    static final String INVALID_TOKEN_MESSAGE = "Ce lien de réinitialisation est invalide, expiré ou déjà utilisé.";

    private final FirestoreUserRepository userRepository;
    private final FirestorePasswordResetTokenRepository tokenRepository;
    private final FirestoreRefreshTokenRepository refreshTokenRepository;
    private final FirestoreAuditLogRepository auditLogRepository;
    private final EmailService emailService;
    private final PasswordService passwordService;
    private final int validityMinutes;
    private final int forgotCapacity;
    private final int resetCapacity;
    private final int windowMinutes;
    private final Map<String, Bucket> forgotBuckets = new ConcurrentHashMap<>();
    private final Map<String, Bucket> resetBuckets = new ConcurrentHashMap<>();

    public PasswordResetService(FirestoreUserRepository userRepository,
                                FirestorePasswordResetTokenRepository tokenRepository,
                                FirestoreRefreshTokenRepository refreshTokenRepository,
                                FirestoreAuditLogRepository auditLogRepository,
                                EmailService emailService,
                                PasswordService passwordService,
                                @Value("${securetech.mail.reset-token-validity-minutes:30}") int validityMinutes,
                                @Value("${securetech.rate-limit.password-reset.forgot-capacity:5}") int forgotCapacity,
                                @Value("${securetech.rate-limit.password-reset.reset-capacity:10}") int resetCapacity,
                                @Value("${securetech.rate-limit.password-reset.window-minutes:15}") int windowMinutes) {
        this.userRepository = userRepository;
        this.tokenRepository = tokenRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.auditLogRepository = auditLogRepository;
        this.emailService = emailService;
        this.passwordService = passwordService;
        this.validityMinutes = validityMinutes;
        this.forgotCapacity = forgotCapacity;
        this.resetCapacity = resetCapacity;
        this.windowMinutes = windowMinutes;
    }

    public Map<String, Object> requestReset(String normalizedEmail, String clientIp) {
        checkLimit(forgotBuckets, clientIp, forgotCapacity);

        Optional<UserDocument> userOpt = userRepository.findByEmail(normalizedEmail);
        if (userOpt.isPresent() && "ACTIVE".equals(userOpt.get().getStatus())) {
            UserDocument user = userOpt.get();
            String rawToken = UUID.randomUUID().toString().replace("-", "") + UUID.randomUUID().toString().replace("-", "");
            Instant expiry = Instant.now().plus(validityMinutes, ChronoUnit.MINUTES);
            tokenRepository.save(new EmailVerificationTokenDocument(
                    UUID.randomUUID().toString(), user.getId(), normalizedEmail,
                    FirestoreEmailVerificationTokenRepository.hashToken(rawToken), false,
                    Timestamp.ofTimeSecondsAndNanos(expiry.getEpochSecond(), expiry.getNano()), Timestamp.now()));
            emailService.sendPasswordResetEmail(normalizedEmail, user.getFirstName(), rawToken);
            auditLogRepository.logSecurityEvent("AUTH_PASSWORD_RESET_REQUESTED", user.getId(), user.getId(), clientIp,
                    Map.of("email", normalizedEmail));
        } else {
            log.info("[AppSec] Réinitialisation demandée pour une adresse inconnue ou inactive (réponse générique renvoyée).");
        }
        return Map.of("success", true, "message", GENERIC_MESSAGE);
    }

    public Map<String, Object> resetPassword(String rawToken, String newPassword, String clientIp) {
        checkLimit(resetBuckets, clientIp, resetCapacity);

        String tokenHash = FirestoreEmailVerificationTokenRepository.hashToken(rawToken.trim());
        EmailVerificationTokenDocument token = tokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new BusinessRuleException(INVALID_TOKEN_MESSAGE, HttpStatus.BAD_REQUEST));
        if (token.isUsed() || token.getExpiresAt().compareTo(Timestamp.now()) < 0) {
            throw new BusinessRuleException(INVALID_TOKEN_MESSAGE, HttpStatus.BAD_REQUEST);
        }
        UserDocument user = userRepository.findById(token.getUserId())
                .filter(u -> "ACTIVE".equals(u.getStatus()))
                .orElseThrow(() -> new BusinessRuleException(INVALID_TOKEN_MESSAGE, HttpStatus.BAD_REQUEST));

        passwordService.validatePasswordPolicy(newPassword);
        if (!tokenRepository.markAsUsed(token.getId())) {
            throw new BusinessRuleException(INVALID_TOKEN_MESSAGE, HttpStatus.BAD_REQUEST);
        }

        user.setPasswordHash(passwordService.hashPassword(newPassword));
        userRepository.updateWithOptimisticLocking(user);
        refreshTokenRepository.revokeAllUserTokens(user.getId());
        auditLogRepository.logSecurityEvent("AUTH_PASSWORD_RESET_COMPLETED", user.getId(), user.getId(), clientIp,
                Map.of("email", user.getEmail()));

        return Map.of("success", true, "message", "Votre mot de passe a été modifié. Vous pouvez maintenant vous connecter.");
    }

    private void checkLimit(Map<String, Bucket> buckets, String key, int capacity) {
        Bucket bucket = buckets.computeIfAbsent(key == null ? "unknown" : key, k -> Bucket.builder()
                .addLimit(Bandwidth.classic(capacity, Refill.intervally(capacity, Duration.ofMinutes(windowMinutes))))
                .build());
        if (!bucket.tryConsume(1)) {
            throw new RateLimitExceededException("Trop de tentatives. Veuillez patienter avant de réessayer.", (long) windowMinutes * 60);
        }
    }
}
