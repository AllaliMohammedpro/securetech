package com.securetech.auth;

import com.google.cloud.Timestamp;
import com.securetech.auth.model.EmailVerificationTokenDocument;
import com.securetech.auth.model.UserDocument;
import com.securetech.auth.repository.FirestoreAuditLogRepository;
import com.securetech.auth.repository.FirestoreEmailVerificationTokenRepository;
import com.securetech.auth.repository.FirestoreRefreshTokenRepository;
import com.securetech.auth.repository.FirestoreUserRepository;
import com.securetech.auth.service.AuthService;
import com.securetech.auth.service.EmailService;
import com.securetech.auth.service.PasswordService;
import com.securetech.auth.service.RateLimiterService;
import com.securetech.exception.BusinessRuleException;
import com.securetech.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class EmailVerificationTest {

    @Mock
    private FirestoreUserRepository userRepository;

    @Mock
    private FirestoreRefreshTokenRepository refreshTokenRepository;

    @Mock
    private FirestoreAuditLogRepository auditLogRepository;

    @Mock
    private FirestoreEmailVerificationTokenRepository emailVerificationTokenRepository;

    @Mock
    private EmailService emailService;

    private PasswordService passwordService;
    private JwtService jwtService;
    private RateLimiterService rateLimiterService;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        passwordService = new PasswordService(12);
        jwtService = new JwtService(
                "c2VjdXJldGVjaC1zdXBlci1zZWNyZXQta2V5LXdpdGgtYXQtbGVhc3QtNTEyLWJpdHMtb2YtZW50cm9weS1mb3Itc2VjdXJpdHktZXhjZWxsZW5jZQ==",
                15,
                "securetech-auth-service",
                "securetech-web-clients"
        );
        rateLimiterService = new RateLimiterService(5, 15);

        authService = new AuthService(
                userRepository,
                refreshTokenRepository,
                auditLogRepository,
                emailVerificationTokenRepository,
                emailService,
                passwordService,
                jwtService,
                rateLimiterService,
                5,
                15,
                7,
                24,
                true
        );
    }

    @Test
    @DisplayName("Validation réussie d'une adresse email avec token valide et actif")
    void testVerifyEmailSuccessfully() {
        String rawToken = "valid-raw-verification-token-123456789";
        String tokenHash = FirestoreEmailVerificationTokenRepository.hashToken(rawToken);

        Instant futureExpiry = Instant.now().plus(12, ChronoUnit.HOURS);
        EmailVerificationTokenDocument tokenDoc = new EmailVerificationTokenDocument(
                "token-doc-id",
                "user-123",
                "customer@test.com",
                tokenHash,
                false,
                Timestamp.ofTimeSecondsAndNanos(futureExpiry.getEpochSecond(), futureExpiry.getNano()),
                Timestamp.now()
        );

        UserDocument user = new UserDocument();
        user.setId("user-123");
        user.setEmail("customer@test.com");
        user.setFirstName("Alex");
        user.setEmailVerified(false);

        when(emailVerificationTokenRepository.findByTokenHash(tokenHash)).thenReturn(Optional.of(tokenDoc));
        when(userRepository.findById("user-123")).thenReturn(Optional.of(user));

        Map<String, Object> result = authService.verifyEmail(rawToken, "127.0.0.1");

        assertTrue((Boolean) result.get("success"));
        assertEquals("customer@test.com", result.get("email"));
        verify(userRepository).setEmailVerified("user-123", true);
        verify(emailVerificationTokenRepository).markAsUsed("token-doc-id");
    }

    @Test
    @DisplayName("Échec si token de vérification inexistant")
    void testVerifyEmailFailsWhenTokenNotFound() {
        String rawToken = "unknown-token";
        String tokenHash = FirestoreEmailVerificationTokenRepository.hashToken(rawToken);

        when(emailVerificationTokenRepository.findByTokenHash(tokenHash)).thenReturn(Optional.empty());

        assertThrows(BusinessRuleException.class, () -> authService.verifyEmail(rawToken, "127.0.0.1"));
    }

    @Test
    @DisplayName("Échec si token de vérification déjà consommé")
    void testVerifyEmailFailsWhenTokenAlreadyUsed() {
        String rawToken = "used-token";
        String tokenHash = FirestoreEmailVerificationTokenRepository.hashToken(rawToken);

        EmailVerificationTokenDocument tokenDoc = new EmailVerificationTokenDocument(
                "token-doc-id",
                "user-123",
                "customer@test.com",
                tokenHash,
                true, // déjà utilisé
                Timestamp.now(),
                Timestamp.now()
        );

        when(emailVerificationTokenRepository.findByTokenHash(tokenHash)).thenReturn(Optional.of(tokenDoc));

        assertThrows(BusinessRuleException.class, () -> authService.verifyEmail(rawToken, "127.0.0.1"));
    }

    @Test
    @DisplayName("Échec si token de vérification a expiré")
    void testVerifyEmailFailsWhenTokenExpired() {
        String rawToken = "expired-token";
        String tokenHash = FirestoreEmailVerificationTokenRepository.hashToken(rawToken);

        Instant pastExpiry = Instant.now().minus(2, ChronoUnit.HOURS);
        EmailVerificationTokenDocument tokenDoc = new EmailVerificationTokenDocument(
                "token-doc-id",
                "user-123",
                "customer@test.com",
                tokenHash,
                false,
                Timestamp.ofTimeSecondsAndNanos(pastExpiry.getEpochSecond(), pastExpiry.getNano()),
                Timestamp.now()
        );

        when(emailVerificationTokenRepository.findByTokenHash(tokenHash)).thenReturn(Optional.of(tokenDoc));

        assertThrows(BusinessRuleException.class, () -> authService.verifyEmail(rawToken, "127.0.0.1"));
    }
}
