package com.securetech.auth;

import com.google.cloud.Timestamp;
import com.securetech.auth.model.EmailVerificationTokenDocument;
import com.securetech.auth.model.UserDocument;
import com.securetech.auth.repository.FirestoreAuditLogRepository;
import com.securetech.auth.repository.FirestoreEmailVerificationTokenRepository;
import com.securetech.auth.repository.FirestorePasswordResetTokenRepository;
import com.securetech.auth.repository.FirestoreRefreshTokenRepository;
import com.securetech.auth.repository.FirestoreUserRepository;
import com.securetech.auth.service.EmailService;
import com.securetech.auth.service.PasswordResetService;
import com.securetech.auth.service.PasswordService;
import com.securetech.exception.BusinessRuleException;
import com.securetech.exception.RateLimitExceededException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PasswordResetServiceTest {

    private static final String STRONG_PASSWORD = "NouveauMotDePasse#2026";

    @Mock private FirestoreUserRepository userRepository;
    @Mock private FirestorePasswordResetTokenRepository tokenRepository;
    @Mock private FirestoreRefreshTokenRepository refreshTokenRepository;
    @Mock private FirestoreAuditLogRepository auditLogRepository;
    @Mock private EmailService emailService;

    private PasswordService passwordService;
    private PasswordResetService service;
    private UserDocument user;

    @BeforeEach
    void setUp() {
        passwordService = new PasswordService(4);
        service = new PasswordResetService(userRepository, tokenRepository, refreshTokenRepository, auditLogRepository,
                emailService, passwordService, 30, 3, 3, 15);
        user = new UserDocument("user-1", "client@securetech.local", passwordService.hashPassword("AncienMotDePasse#2025"),
                "Client", "Test", null, "ROLE_CLIENT", "ACTIVE", 0, null, 1L, Timestamp.now(), Timestamp.now(), null);
    }

    private EmailVerificationTokenDocument token(String raw, boolean used, long expiresInSeconds) {
        return new EmailVerificationTokenDocument("token-1", "user-1", "client@securetech.local",
                FirestoreEmailVerificationTokenRepository.hashToken(raw), used,
                Timestamp.ofTimeSecondsAndNanos(Timestamp.now().getSeconds() + expiresInSeconds, 0), Timestamp.now());
    }

    @Test
    @DisplayName("[F1.10] Demande pour un compte actif : jeton haché enregistré et email envoyé")
    void requestForActiveAccountSendsEmailAndStoresOnlyHash() {
        when(userRepository.findByEmail("client@securetech.local")).thenReturn(Optional.of(user));

        Map<String, Object> response = service.requestReset("client@securetech.local", "1.1.1.1");

        assertEquals(true, response.get("success"));
        ArgumentCaptor<EmailVerificationTokenDocument> saved = ArgumentCaptor.forClass(EmailVerificationTokenDocument.class);
        verify(tokenRepository).save(saved.capture());
        ArgumentCaptor<String> rawToken = ArgumentCaptor.forClass(String.class);
        verify(emailService).sendPasswordResetEmail(eq("client@securetech.local"), eq("Client"), rawToken.capture());
        assertNotEquals(rawToken.getValue(), saved.getValue().getTokenHash());
        assertEquals(FirestoreEmailVerificationTokenRepository.hashToken(rawToken.getValue()), saved.getValue().getTokenHash());
        assertTrue(saved.getValue().getExpiresAt().compareTo(Timestamp.now()) > 0);
    }

    @Test
    @DisplayName("[Anti-énumération] Compte inconnu : même réponse, aucun email, aucun jeton")
    void requestForUnknownAccountGivesSameResponseAndSendsNothing() {
        when(userRepository.findByEmail("inconnu@securetech.local")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("client@securetech.local")).thenReturn(Optional.of(user));

        Map<String, Object> unknown = service.requestReset("inconnu@securetech.local", "1.1.1.1");
        Map<String, Object> known = service.requestReset("client@securetech.local", "1.1.1.2");

        assertEquals(known, unknown);
        verify(emailService).sendPasswordResetEmail(anyString(), anyString(), anyString());
    }

    @Test
    @DisplayName("Compte suspendu ou supprimé : aucun email envoyé")
    void requestForSuspendedAccountSendsNothing() {
        user.setStatus("SUSPENDED");
        when(userRepository.findByEmail("client@securetech.local")).thenReturn(Optional.of(user));

        service.requestReset("client@securetech.local", "1.1.1.1");

        verifyNoInteractions(emailService);
        verify(tokenRepository, never()).save(any());
    }

    @Test
    @DisplayName("[Rate limiting] Trop de demandes depuis la même IP : 429")
    void requestIsRateLimitedPerIp() {
        when(userRepository.findByEmail(anyString())).thenReturn(Optional.empty());
        for (int i = 0; i < 3; i++) service.requestReset("a@securetech.local", "9.9.9.9");

        assertThrows(RateLimitExceededException.class, () -> service.requestReset("a@securetech.local", "9.9.9.9"));
        service.requestReset("a@securetech.local", "8.8.8.8");
    }

    @Test
    @DisplayName("[F1.10] Réinitialisation valide : nouveau hash, jeton consommé, sessions révoquées")
    void resetWithValidTokenChangesPasswordAndRevokesSessions() {
        when(tokenRepository.findByTokenHash(FirestoreEmailVerificationTokenRepository.hashToken("raw-token")))
                .thenReturn(Optional.of(token("raw-token", false, 600)));
        when(userRepository.findById("user-1")).thenReturn(Optional.of(user));
        when(tokenRepository.markAsUsed("token-1")).thenReturn(true);
        String oldHash = user.getPasswordHash();

        service.resetPassword("raw-token", STRONG_PASSWORD, "1.1.1.1");

        verify(userRepository).updateWithOptimisticLocking(user);
        assertNotEquals(oldHash, user.getPasswordHash());
        assertTrue(passwordService.verifyPassword(STRONG_PASSWORD, user.getPasswordHash()));
        verify(refreshTokenRepository).revokeAllUserTokens("user-1");
        verify(auditLogRepository).logSecurityEvent(eq("AUTH_PASSWORD_RESET_COMPLETED"), eq("user-1"), eq("user-1"), eq("1.1.1.1"), anyMap());
    }

    @Test
    @DisplayName("Jeton inconnu : 400 générique")
    void resetWithUnknownTokenFails() {
        when(tokenRepository.findByTokenHash(anyString())).thenReturn(Optional.empty());

        BusinessRuleException error = assertThrows(BusinessRuleException.class,
                () -> service.resetPassword("n-importe-quoi", STRONG_PASSWORD, "1.1.1.1"));

        assertEquals(400, error.getStatus().value());
        verify(userRepository, never()).updateWithOptimisticLocking(any());
    }

    @Test
    @DisplayName("Jeton expiré : 400 et mot de passe inchangé")
    void resetWithExpiredTokenFails() {
        when(tokenRepository.findByTokenHash(anyString())).thenReturn(Optional.of(token("raw-token", false, -10)));

        assertThrows(BusinessRuleException.class, () -> service.resetPassword("raw-token", STRONG_PASSWORD, "1.1.1.1"));

        verify(userRepository, never()).updateWithOptimisticLocking(any());
    }

    @Test
    @DisplayName("Jeton déjà utilisé : 400 (usage unique)")
    void resetWithUsedTokenFails() {
        when(tokenRepository.findByTokenHash(anyString())).thenReturn(Optional.of(token("raw-token", true, 600)));

        assertThrows(BusinessRuleException.class, () -> service.resetPassword("raw-token", STRONG_PASSWORD, "1.1.1.1"));

        verify(userRepository, never()).updateWithOptimisticLocking(any());
    }

    @Test
    @DisplayName("Course sur le jeton : si markAsUsed échoue, le mot de passe n'est pas changé")
    void resetLosingTheRaceDoesNotChangePassword() {
        when(tokenRepository.findByTokenHash(anyString())).thenReturn(Optional.of(token("raw-token", false, 600)));
        when(userRepository.findById("user-1")).thenReturn(Optional.of(user));
        when(tokenRepository.markAsUsed("token-1")).thenReturn(false);

        assertThrows(BusinessRuleException.class, () -> service.resetPassword("raw-token", STRONG_PASSWORD, "1.1.1.1"));

        verify(userRepository, never()).updateWithOptimisticLocking(any());
    }

    @Test
    @DisplayName("Politique de mot de passe appliquée : mot de passe faible refusé, jeton non consommé")
    void resetWithWeakPasswordFailsWithoutConsumingToken() {
        when(tokenRepository.findByTokenHash(anyString())).thenReturn(Optional.of(token("raw-token", false, 600)));
        when(userRepository.findById("user-1")).thenReturn(Optional.of(user));

        assertThrows(RuntimeException.class, () -> service.resetPassword("raw-token", "aaaaaaaaaaaa", "1.1.1.1"));

        verify(tokenRepository, never()).markAsUsed(anyString());
        verify(userRepository, never()).updateWithOptimisticLocking(any());
    }
}
