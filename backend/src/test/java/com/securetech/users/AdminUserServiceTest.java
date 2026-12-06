package com.securetech.users;

import com.google.cloud.Timestamp;
import com.securetech.auth.dto.UserDto;
import com.securetech.auth.model.UserDocument;
import com.securetech.auth.repository.FirestoreAuditLogRepository;
import com.securetech.auth.repository.FirestoreRefreshTokenRepository;
import com.securetech.auth.repository.FirestoreUserRepository;
import com.securetech.exception.BusinessRuleException;
import com.securetech.security.CurrentUser;
import com.securetech.users.dto.AdminUpdateUserRoleRequest;
import com.securetech.users.dto.AdminUpdateUserStatusRequest;
import com.securetech.users.dto.UserPageResponse;
import com.securetech.users.service.AdminUserServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AdminUserServiceTest {

    @Mock
    private FirestoreUserRepository userRepository;

    @Mock
    private FirestoreRefreshTokenRepository refreshTokenRepository;

    @Mock
    private FirestoreAuditLogRepository auditLogRepository;

    @Mock
    private CurrentUser adminCurrentUser;

    @InjectMocks
    private AdminUserServiceImpl adminUserService;

    private UserDocument adminUser;
    private UserDocument clientUser;

    @BeforeEach
    void setUp() {
        adminUser = new UserDocument(
                "admin-1",
                "admin@securetech.local",
                "hashedPass",
                "Super",
                "Admin",
                "+212600000001",
                "ROLE_ADMIN",
                "ACTIVE",
                0,
                null,
                1L,
                Timestamp.now(),
                Timestamp.now(),
                null
        );

        clientUser = new UserDocument(
                "client-1",
                "client@securetech.local",
                "hashedPassClient",
                "John",
                "Doe",
                null,
                "ROLE_CLIENT",
                "ACTIVE",
                0,
                null,
                1L,
                Timestamp.now(),
                Timestamp.now(),
                null
        );

        lenient().when(adminCurrentUser.getId()).thenReturn("admin-1");
    }

    @Test
    @DisplayName("[Admin Pagination] listUsers retourne une liste paginée plafonnée anti-DoS")
    void testListUsersSuccess() {
        when(userRepository.findAll(eq(10), isNull(), isNull(), isNull()))
                .thenReturn(List.of(adminUser, clientUser));

        UserPageResponse response = adminUserService.listUsers(10, null, null, null);

        assertNotNull(response);
        assertEquals(2, response.count());
        assertEquals("admin@securetech.local", response.users().get(0).email());
        assertEquals("client@securetech.local", response.users().get(1).email());
    }

    @Test
    @DisplayName("[Règle Critique AppSec] updateUserRole interdit la rétrogradation du DERNIER administrateur")
    void testDemoteLastAdminForbidden() {
        when(userRepository.findById("admin-1")).thenReturn(Optional.of(adminUser));
        when(userRepository.countActiveAdmins()).thenReturn(1L); // Seul admin restant !

        AdminUpdateUserRoleRequest request = new AdminUpdateUserRoleRequest("ROLE_CLIENT");

        assertThrows(BusinessRuleException.class, () ->
                adminUserService.updateUserRole(adminCurrentUser, "admin-1", request)
        );

        verify(userRepository, never()).updateWithOptimisticLocking(any());
    }

    @Test
    @DisplayName("[Règle Critique AppSec] updateUserStatus interdit la suspension du DERNIER administrateur")
    void testSuspendLastAdminForbidden() {
        when(userRepository.findById("admin-1")).thenReturn(Optional.of(adminUser));
        when(userRepository.countActiveAdmins()).thenReturn(1L);

        AdminUpdateUserStatusRequest request = new AdminUpdateUserStatusRequest("SUSPENDED");

        assertThrows(BusinessRuleException.class, () ->
                adminUserService.updateUserStatus(adminCurrentUser, "admin-1", request)
        );

        verify(userRepository, never()).updateWithOptimisticLocking(any());
        verify(refreshTokenRepository, never()).revokeAllUserTokens(anyString());
    }

    @Test
    @DisplayName("[AppSec] updateUserStatus suspend un client et révoque immédiatement tous ses tokens de session")
    void testSuspendClientUserSuccess() {
        when(userRepository.findById("client-1")).thenReturn(Optional.of(clientUser));
        when(userRepository.updateWithOptimisticLocking(any(UserDocument.class))).thenAnswer(i -> i.getArgument(0));

        AdminUpdateUserStatusRequest request = new AdminUpdateUserStatusRequest("SUSPENDED");
        UserDto updated = adminUserService.updateUserStatus(adminCurrentUser, "client-1", request);

        assertEquals("SUSPENDED", updated.status());
        verify(refreshTokenRepository).revokeAllUserTokens("client-1");
        verify(auditLogRepository).recordEvent(eq("ADMIN_USER_STATUS_MODIFIED"), eq("client-1"), eq("admin-1"), any(), any());
    }

    @Test
    @DisplayName("[F1.6] deleteUser supprime un client, révoque ses sessions et journalise l'action")
    void testDeleteClientSuccess() {
        when(userRepository.findById("client-1")).thenReturn(Optional.of(clientUser));

        adminUserService.deleteUser(adminCurrentUser, "client-1");

        verify(userRepository).deleteAccount("client-1", "client@securetech.local");
        verify(refreshTokenRepository).revokeAllUserTokens("client-1");
        verify(auditLogRepository).recordEvent(eq("ADMIN_USER_DELETED"), eq("client-1"), eq("admin-1"), any(), any());
    }

    @Test
    @DisplayName("[F1.6] deleteUser interdit à un administrateur de se supprimer lui-même")
    void testDeleteSelfForbidden() {
        assertThrows(BusinessRuleException.class, () -> adminUserService.deleteUser(adminCurrentUser, "admin-1"));

        verify(userRepository, never()).deleteAccount(anyString(), anyString());
    }

    @Test
    @DisplayName("[Règle Critique AppSec] deleteUser interdit la suppression du DERNIER administrateur actif")
    void testDeleteLastAdminForbidden() {
        UserDocument otherAdmin = new UserDocument("admin-2", "admin2@securetech.local", "hash", "Autre", "Admin", null,
                "ROLE_ADMIN", "ACTIVE", 0, null, 1L, Timestamp.now(), Timestamp.now(), null);
        when(userRepository.findById("admin-2")).thenReturn(Optional.of(otherAdmin));
        when(userRepository.countActiveAdmins()).thenReturn(1L);

        assertThrows(BusinessRuleException.class, () -> adminUserService.deleteUser(adminCurrentUser, "admin-2"));

        verify(userRepository, never()).deleteAccount(anyString(), anyString());
        verify(refreshTokenRepository, never()).revokeAllUserTokens(anyString());
    }

    @Test
    @DisplayName("[F1.6] deleteUser autorise la suppression d'un administrateur s'il en reste un autre")
    void testDeleteAdminWhenAnotherRemains() {
        UserDocument otherAdmin = new UserDocument("admin-2", "admin2@securetech.local", "hash", "Autre", "Admin", null,
                "ROLE_ADMIN", "ACTIVE", 0, null, 1L, Timestamp.now(), Timestamp.now(), null);
        when(userRepository.findById("admin-2")).thenReturn(Optional.of(otherAdmin));
        when(userRepository.countActiveAdmins()).thenReturn(2L);

        adminUserService.deleteUser(adminCurrentUser, "admin-2");

        verify(userRepository).deleteAccount("admin-2", "admin2@securetech.local");
    }

    @Test
    @DisplayName("[F1.6] deleteUser renvoie une erreur si le compte est déjà supprimé")
    void testDeleteAlreadyDeleted() {
        clientUser.setStatus("DELETED");
        when(userRepository.findById("client-1")).thenReturn(Optional.of(clientUser));

        BusinessRuleException error = assertThrows(BusinessRuleException.class, () -> adminUserService.deleteUser(adminCurrentUser, "client-1"));

        assertEquals(409, error.getStatus().value());
        verify(userRepository, never()).deleteAccount(anyString(), anyString());
    }
}
