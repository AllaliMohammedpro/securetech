package com.securetech.users;

import com.google.cloud.Timestamp;
import com.securetech.auth.dto.UserDto;
import com.securetech.auth.model.UserDocument;
import com.securetech.auth.repository.FirestoreAuditLogRepository;
import com.securetech.auth.repository.FirestoreRefreshTokenRepository;
import com.securetech.auth.repository.FirestoreUserRepository;
import com.securetech.auth.service.PasswordService;
import com.securetech.exception.BusinessRuleException;
import com.securetech.security.CurrentUser;
import com.securetech.users.dto.ChangePasswordRequest;
import com.securetech.users.dto.UpdateProfileRequest;
import com.securetech.users.service.UserServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    private FirestoreUserRepository userRepository;

    @Mock
    private FirestoreRefreshTokenRepository refreshTokenRepository;

    @Mock
    private FirestoreAuditLogRepository auditLogRepository;

    @Mock
    private CurrentUser currentUser;

    private PasswordService passwordService;
    private UserServiceImpl userService;

    private UserDocument testUser;

    @BeforeEach
    void setUp() {
        passwordService = new PasswordService(12);
        userService = new UserServiceImpl(userRepository, refreshTokenRepository, auditLogRepository, passwordService);

        testUser = new UserDocument(
                "user-123",
                "alice@securetech.local",
                passwordService.hashPassword("OldP@ssword123#2026"),
                "Alice",
                "Wonderland",
                "+212600000000",
                "ROLE_CLIENT",
                "ACTIVE",
                0,
                null,
                1L,
                Timestamp.now(),
                Timestamp.now(),
                null
        );

        lenient().when(currentUser.getId()).thenReturn("user-123");
    }

    @Test
    @DisplayName("[BOLA Test] getProfile retourne les informations de l'utilisateur authentifié sans fuite de secrets")
    void testGetProfileSuccess() {
        when(userRepository.findById("user-123")).thenReturn(Optional.of(testUser));

        UserDto profile = userService.getProfile(currentUser);

        assertNotNull(profile);
        assertEquals("user-123", profile.id());
        assertEquals("alice@securetech.local", profile.email());
        assertEquals("Alice", profile.firstName());
        assertEquals("ROLE_CLIENT", profile.role());
    }

    @Test
    @DisplayName("[Anti-Mass Assignment] updateProfile modifie prénom/nom/téléphone sans impacter rôle ou email")
    void testUpdateProfileSuccess() {
        when(userRepository.findById("user-123")).thenReturn(Optional.of(testUser));
        when(userRepository.updateWithOptimisticLocking(any(UserDocument.class))).thenAnswer(i -> i.getArgument(0));

        UpdateProfileRequest request = new UpdateProfileRequest("Bob", "Dylan", "+33612345678");
        UserDto updated = userService.updateProfile(currentUser, request);

        assertEquals("Bob", updated.firstName());
        assertEquals("Dylan", updated.lastName());
        assertEquals("+33612345678", updated.phoneNumber());
        assertEquals("ROLE_CLIENT", updated.role()); // Rôle inchangé
        assertEquals("alice@securetech.local", updated.email()); // Email inchangé
        verify(auditLogRepository).recordEvent(eq("USER_PROFILE_UPDATED"), eq("user-123"), eq("user-123"), any(), any());
    }

    @Test
    @DisplayName("[AppSec] changePassword échoue si le mot de passe actuel est erroné")
    void testChangePasswordWrongCurrentPassword() {
        when(userRepository.findById("user-123")).thenReturn(Optional.of(testUser));

        ChangePasswordRequest request = new ChangePasswordRequest(
                "MauvaisMotDePasse123!",
                "NewSecureP@ssword123#2026",
                "NewSecureP@ssword123#2026"
        );

        assertThrows(BusinessRuleException.class, () -> userService.changePassword(currentUser, request));
        verify(refreshTokenRepository, never()).revokeAllUserTokens(anyString());
    }

    @Test
    @DisplayName("[AppSec] changePassword échoue si le nouveau mot de passe est identique à l'ancien")
    void testChangePasswordSamePassword() {
        when(userRepository.findById("user-123")).thenReturn(Optional.of(testUser));

        ChangePasswordRequest request = new ChangePasswordRequest(
                "OldP@ssword123#2026",
                "OldP@ssword123#2026",
                "OldP@ssword123#2026"
        );

        assertThrows(BusinessRuleException.class, () -> userService.changePassword(currentUser, request));
    }

    @Test
    @DisplayName("[AppSec] changePassword réussit, hache le nouveau mot de passe et révoque les sessions actives")
    void testChangePasswordSuccess() {
        when(userRepository.findById("user-123")).thenReturn(Optional.of(testUser));
        when(userRepository.updateWithOptimisticLocking(any(UserDocument.class))).thenAnswer(i -> i.getArgument(0));

        ChangePasswordRequest request = new ChangePasswordRequest(
                "OldP@ssword123#2026",
                "BrandNewSecureP@ss123#2026",
                "BrandNewSecureP@ss123#2026"
        );

        userService.changePassword(currentUser, request);

        verify(refreshTokenRepository).revokeAllUserTokens("user-123");
        verify(auditLogRepository).recordEvent(eq("AUTH_PASSWORD_CHANGED"), eq("user-123"), eq("user-123"), any(), isNull());
    }
}
