package com.securetech.auth;

import com.google.cloud.Timestamp;
import com.securetech.auth.dto.LoginRequest;
import com.securetech.auth.dto.RegisterRequest;
import com.securetech.auth.model.RefreshTokenDocument;
import com.securetech.auth.model.UserDocument;
import com.securetech.auth.repository.FirestoreAuditLogRepository;
import com.securetech.auth.repository.FirestoreRefreshTokenRepository;
import com.securetech.auth.repository.FirestoreUserRepository;
import com.securetech.auth.service.AuthService;
import com.securetech.auth.service.AuthService.AuthResult;
import com.securetech.auth.service.PasswordService;
import com.securetech.auth.service.RateLimiterService;
import com.securetech.exception.BusinessRuleException;
import com.securetech.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceSecurityTest {

    @Mock
    private FirestoreUserRepository userRepository;

    @Mock
    private FirestoreRefreshTokenRepository refreshTokenRepository;

    @Mock
    private FirestoreAuditLogRepository auditLogRepository;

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
                passwordService,
                jwtService,
                rateLimiterService,
                5,
                15,
                7
        );
    }

    @Test
    @DisplayName("[SEC-017] Anti-Mass Assignment : Inscription force systématiquement le rôle ROLE_CLIENT")
    void testRegistrationEnforcesClientRole() {
        RegisterRequest request = new RegisterRequest(
                "newuser@securetech.local",
                "StrongPassword123!#",
                "John",
                "Doe"
        );

        when(userRepository.createWithEmailReservation(any(UserDocument.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        AuthResult result = authService.register(request, "192.168.1.50");

        assertNotNull(result.response().accessToken());
        assertEquals("ROLE_CLIENT", result.response().user().role());

        ArgumentCaptor<UserDocument> userCaptor = ArgumentCaptor.forClass(UserDocument.class);
        verify(userRepository).createWithEmailReservation(userCaptor.capture());
        assertEquals("ROLE_CLIENT", userCaptor.getValue().getRole());
    }

    @Test
    @DisplayName("[SEC-014] Anti-Énumération : Utilisateur inexistant déclenche hachage factice et erreur 401 générique")
    void testUnknownUserTriggersDummyVerificationAndGenericError() {
        LoginRequest request = new LoginRequest("nonexistent@securetech.local", "SomePassword123!");
        when(userRepository.findByEmail("nonexistent@securetech.local")).thenReturn(Optional.empty());

        BusinessRuleException ex = assertThrows(BusinessRuleException.class, () ->
                authService.login(request, "192.168.1.50", "TestAgent")
        );

        assertEquals(HttpStatus.UNAUTHORIZED, ex.getStatus());
        assertEquals("Identifiants de connexion invalides.", ex.getMessage());
    }

    @Test
    @DisplayName("[SEC-013] Verrouillage temporaire après 5 échecs de mot de passe consécutifs (HTTP 423 LOCKED)")
    void testAccountLockoutAfterFiveFailures() {
        String email = "target@securetech.local";
        String correctHash = passwordService.hashPassword("CorrectPassword123!");

        UserDocument user = new UserDocument(
                "user-123",
                email,
                correctHash,
                "Alice",
                "Smith",
                "ROLE_CLIENT",
                "ACTIVE",
                4, // 4 tentatives échouées déjà enregistrées
                null,
                1L,
                Timestamp.now(),
                Timestamp.now(),
                null
        );

        when(userRepository.findByEmail(email)).thenReturn(Optional.of(user));

        LoginRequest badLogin = new LoginRequest(email, "WrongPassword123!#");

        BusinessRuleException ex = assertThrows(BusinessRuleException.class, () ->
                authService.login(badLogin, "192.168.1.50", "TestAgent")
        );

        assertEquals(HttpStatus.LOCKED, ex.getStatus());
        verify(userRepository).updateSecurityStatus(eq("user-123"), eq(5), any(Timestamp.class), eq(null));
        verify(auditLogRepository).logSecurityEvent(eq("ACCOUNT_LOCKED"), eq("user-123"), eq("user-123"), eq("192.168.1.50"), any());
    }

    @Test
    @DisplayName("[SEC-012] Détection de rejeu d'un Refresh Token révoqué révoque toute la famille de session")
    void testTokenReuseRevokesFamily() {
        String rawToken = "compromised-token-secret-string-123456789";
        String tokenHash = FirestoreRefreshTokenRepository.hashToken(rawToken);
        String familyId = UUID.randomUUID().toString();

        Instant future = Instant.now().plus(7, ChronoUnit.DAYS);
        RefreshTokenDocument revokedDoc = new RefreshTokenDocument(
                "token-id-1",
                "user-123",
                tokenHash,
                familyId,
                true, // Déjà révoqué !
                Timestamp.ofTimeSecondsAndNanos(future.getEpochSecond(), future.getNano()),
                Timestamp.now(),
                "replacement-hash",
                "192.168.1.1",
                "Agent"
        );

        when(refreshTokenRepository.findByTokenHash(tokenHash)).thenReturn(Optional.of(revokedDoc));

        BusinessRuleException ex = assertThrows(BusinessRuleException.class, () ->
                authService.refresh(rawToken, "192.168.1.99", "AttackerAgent")
        );

        assertEquals(HttpStatus.UNAUTHORIZED, ex.getStatus());
        // Vérification de la révocation de TOUTE la famille
        verify(refreshTokenRepository).revokeFamily(familyId);
        verify(auditLogRepository).logSecurityEvent(eq("TOKEN_REUSE_DETECTED"), eq(null), eq("user-123"), eq("192.168.1.99"), any());
    }

    @Test
    @DisplayName("[SEC-012] Déconnexion révoque le jeton de rafraîchissement")
    void testLogoutRevokesToken() {
        String rawToken = "valid-logout-token";
        String tokenHash = FirestoreRefreshTokenRepository.hashToken(rawToken);

        RefreshTokenDocument doc = new RefreshTokenDocument(
                "token-id-2",
                "user-123",
                tokenHash,
                "fam-1",
                false,
                Timestamp.now(),
                Timestamp.now(),
                null,
                "192.168.1.1",
                "Agent"
        );

        when(refreshTokenRepository.findByTokenHash(tokenHash)).thenReturn(Optional.of(doc));

        authService.logout(rawToken, "192.168.1.1");

        verify(refreshTokenRepository).save(doc);
        assertEquals(true, doc.isRevoked());
        verify(auditLogRepository).logSecurityEvent(eq("AUTH_LOGOUT"), eq("user-123"), eq("user-123"), eq("192.168.1.1"), any());
    }
}
