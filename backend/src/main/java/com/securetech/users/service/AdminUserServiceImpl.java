package com.securetech.users.service;

import com.securetech.auth.dto.UserDto;
import com.securetech.auth.model.UserDocument;
import com.securetech.auth.repository.FirestoreAuditLogRepository;
import com.securetech.auth.repository.FirestoreRefreshTokenRepository;
import com.securetech.auth.repository.FirestoreUserRepository;
import com.securetech.exception.BusinessRuleException;
import com.securetech.exception.ResourceNotFoundException;
import com.securetech.security.CurrentUser;
import com.securetech.users.dto.AdminUpdateUserRoleRequest;
import com.securetech.users.dto.AdminUpdateUserStatusRequest;
import com.securetech.users.dto.UserPageResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

/**
 * Implémentation du service d'administration des utilisateurs.
 * Garanties AppSec :
 * 1. Protection du dernier administrateur : non-rétrogradation et non-désactivation garanties.
 * 2. Révocation immédiate des tokens de session si un utilisateur est suspendu ou désactivé.
 * 3. Audit exhaustif de chaque action d'administration avec identité de l'admin et de la cible.
 */
@Service
public class AdminUserServiceImpl implements AdminUserService {

    private static final Logger log = LoggerFactory.getLogger(AdminUserServiceImpl.class);

    private final FirestoreUserRepository userRepository;
    private final FirestoreRefreshTokenRepository refreshTokenRepository;
    private final FirestoreAuditLogRepository auditLogRepository;

    public AdminUserServiceImpl(FirestoreUserRepository userRepository,
                                FirestoreRefreshTokenRepository refreshTokenRepository,
                                FirestoreAuditLogRepository auditLogRepository) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.auditLogRepository = auditLogRepository;
    }

    @Override
    public UserPageResponse listUsers(int limit, String startAfterId, String roleFilter, String statusFilter) {
        int safeLimit = Math.min(Math.max(limit, 1), 50);
        List<UserDocument> users = userRepository.findAll(safeLimit, startAfterId, roleFilter, statusFilter);

        List<UserDto> dtos = users.stream()
                .map(this::mapToDto)
                .toList();

        String nextCursor = !users.isEmpty() && users.size() >= safeLimit ? users.get(users.size() - 1).getId() : null;
        boolean hasMore = nextCursor != null;

        return new UserPageResponse(dtos, nextCursor, hasMore, dtos.size());
    }

    @Override
    public UserDto getUserById(String userId) {
        UserDocument user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Utilisateur", userId));
        return mapToDto(user);
    }

    @Override
    public UserDto updateUserRole(CurrentUser adminUser, String targetUserId, AdminUpdateUserRoleRequest request) {
        UserDocument targetUser = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Utilisateur", targetUserId));

        String oldRole = targetUser.getRole();
        String newRole = request.role();

        if (oldRole.equals(newRole)) {
            return mapToDto(targetUser);
        }

        // Protection du dernier administrateur contre la rétrogradation
        if ("ROLE_ADMIN".equals(oldRole) && !"ROLE_ADMIN".equals(newRole)) {
            long activeAdmins = userRepository.countActiveAdmins();
            if (activeAdmins <= 1) {
                log.warn("[AppSec RÈGLE CRITIQUE] Tentative de rétrogradation du dernier administrateur par [{}]", adminUser.getId());
                throw new BusinessRuleException("Action interdite : impossible de rétrograder le dernier administrateur actif du système.", HttpStatus.FORBIDDEN);
            }
        }

        targetUser.setRole(newRole);
        UserDocument updated = userRepository.updateWithOptimisticLocking(targetUser);

        auditLogRepository.recordEvent(
                "ADMIN_USER_ROLE_MODIFIED",
                targetUserId,
                adminUser.getId(),
                String.format("Rôle utilisateur modifié de [%s] vers [%s]", oldRole, newRole),
                Map.of("oldRole", oldRole, "newRole", newRole)
        );

        log.info("[AppSec] Rôle de [{}] modifié vers [{}] par l'administrateur [{}]", targetUserId, newRole, adminUser.getId());
        return mapToDto(updated);
    }

    @Override
    public UserDto updateUserStatus(CurrentUser adminUser, String targetUserId, AdminUpdateUserStatusRequest request) {
        UserDocument targetUser = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Utilisateur", targetUserId));

        String oldStatus = targetUser.getStatus();
        String newStatus = request.status();

        if (oldStatus.equals(newStatus)) {
            return mapToDto(targetUser);
        }

        // Protection du dernier administrateur contre la désactivation
        if ("ROLE_ADMIN".equals(targetUser.getRole()) && !"ACTIVE".equals(newStatus)) {
            long activeAdmins = userRepository.countActiveAdmins();
            if (activeAdmins <= 1) {
                log.warn("[AppSec RÈGLE CRITIQUE] Tentative de suspension du dernier administrateur par [{}]", adminUser.getId());
                throw new BusinessRuleException("Action interdite : impossible de suspendre ou désactiver le dernier administrateur actif.", HttpStatus.FORBIDDEN);
            }
        }

        targetUser.setStatus(newStatus);
        UserDocument updated = userRepository.updateWithOptimisticLocking(targetUser);

        // Si l'utilisateur est suspendu ou désactivé, révoquer immédiatement toutes ses sessions actives
        if (!"ACTIVE".equals(newStatus)) {
            refreshTokenRepository.revokeAllUserTokens(targetUserId);
        }

        auditLogRepository.recordEvent(
                "ADMIN_USER_STATUS_MODIFIED",
                targetUserId,
                adminUser.getId(),
                String.format("Statut utilisateur modifié de [%s] vers [%s]", oldStatus, newStatus),
                Map.of("oldStatus", oldStatus, "newStatus", newStatus)
        );

        log.info("[AppSec] Statut de [{}] modifié vers [{}] par l'administrateur [{}]", targetUserId, newStatus, adminUser.getId());
        return mapToDto(updated);
    }

    @Override
    public void deleteUser(CurrentUser adminUser, String targetUserId) {
        if (targetUserId.equals(adminUser.getId())) {
            throw new BusinessRuleException("Action interdite : un administrateur ne peut pas supprimer son propre compte ici (utilisez la page Profil).", HttpStatus.FORBIDDEN);
        }
        UserDocument target = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Utilisateur", targetUserId));
        if ("DELETED".equals(target.getStatus())) {
            throw new BusinessRuleException("Ce compte est déjà supprimé.", HttpStatus.CONFLICT);
        }
        if ("ROLE_ADMIN".equals(target.getRole()) && "ACTIVE".equals(target.getStatus()) && userRepository.countActiveAdmins() <= 1) {
            log.warn("[AppSec RÈGLE CRITIQUE] Tentative de suppression du dernier administrateur par [{}]", adminUser.getId());
            throw new BusinessRuleException("Action interdite : impossible de supprimer le dernier administrateur actif du système.", HttpStatus.FORBIDDEN);
        }

        userRepository.deleteAccount(target.getId(), target.getEmail());
        refreshTokenRepository.revokeAllUserTokens(target.getId());

        auditLogRepository.recordEvent(
                "ADMIN_USER_DELETED",
                targetUserId,
                adminUser.getId(),
                "Compte utilisateur supprimé par un administrateur.",
                Map.of("role", String.valueOf(target.getRole()))
        );
        log.warn("[AppSec] Compte [{}] supprimé par l'administrateur [{}]", targetUserId, adminUser.getId());
    }

    private UserDto mapToDto(UserDocument user) {
        String createdStr = user.getCreatedAt() != null ? user.getCreatedAt().toDate().toInstant().toString() : null;
        String lastLoginStr = user.getLastLoginAt() != null ? user.getLastLoginAt().toDate().toInstant().toString() : null;

        return new UserDto(
                user.getId(),
                user.getEmail(),
                user.getFirstName(),
                user.getLastName(),
                user.getPhoneNumber(),
                user.getRole(),
                user.getStatus(),
                createdStr,
                lastLoginStr
        );
    }
}
