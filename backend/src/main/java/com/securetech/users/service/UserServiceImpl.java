package com.securetech.users.service;

import com.securetech.auth.dto.UserDto;
import com.securetech.auth.model.SecurityAuditLogDocument;
import com.securetech.auth.model.UserDocument;
import com.securetech.auth.repository.FirestoreAuditLogRepository;
import com.securetech.auth.repository.FirestoreRefreshTokenRepository;
import com.securetech.auth.repository.FirestoreUserRepository;
import com.securetech.auth.service.PasswordService;
import com.securetech.exception.BusinessRuleException;
import com.securetech.exception.ResourceNotFoundException;
import com.securetech.security.CurrentUser;
import com.securetech.users.dto.ChangePasswordRequest;
import com.securetech.users.dto.DeleteAccountRequest;
import com.securetech.users.dto.UpdateProfileRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.Map;

/**
 * Implémentation durcie du service utilisateur.
 * Garanties de sécurité :
 * 1. BOLA / IDOR impossible : toutes les opérations utilisent l'ID issu du token JWT authentifié.
 * 2. Révocation immédiate des jetons de rafraîchissement lors d'un changement de mot de passe.
 * 3. Journalisation d'audit systématique pour chaque modification de sécurité.
 */
@Service
public class UserServiceImpl implements UserService {

    private static final Logger log = LoggerFactory.getLogger(UserServiceImpl.class);

    private final FirestoreUserRepository userRepository;
    private final FirestoreRefreshTokenRepository refreshTokenRepository;
    private final FirestoreAuditLogRepository auditLogRepository;
    private final PasswordService passwordService;

    public UserServiceImpl(FirestoreUserRepository userRepository,
                           FirestoreRefreshTokenRepository refreshTokenRepository,
                           FirestoreAuditLogRepository auditLogRepository,
                           PasswordService passwordService) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.auditLogRepository = auditLogRepository;
        this.passwordService = passwordService;
    }

    @Override
    public UserDto getProfile(CurrentUser currentUser) {
        UserDocument user = findActiveUser(currentUser.getId());
        return mapToDto(user);
    }

    @Override
    public UserDto updateProfile(CurrentUser currentUser, UpdateProfileRequest request) {
        UserDocument user = findActiveUser(currentUser.getId());

        user.setFirstName(request.firstName().trim());
        user.setLastName(request.lastName().trim());
        user.setPhoneNumber(request.phoneNumber() != null && !request.phoneNumber().trim().isEmpty() ? request.phoneNumber().trim() : null);

        UserDocument updated = userRepository.updateWithOptimisticLocking(user);

        auditLogRepository.recordEvent(
                SecurityAuditLogDocument.EVENT_PROFILE_UPDATED,
                updated.getId(),
                currentUser.getId(),
                "Profil utilisateur mis à jour avec succès",
                Map.of("firstName", updated.getFirstName(), "lastName", updated.getLastName())
        );

        return mapToDto(updated);
    }

    @Override
    public void changePassword(CurrentUser currentUser, ChangePasswordRequest request) {
        if (!request.newPassword().equals(request.confirmNewPassword())) {
            throw new BusinessRuleException("Les deux nouveaux mots de passe saisis ne sont pas identiques.", HttpStatus.BAD_REQUEST);
        }

        // Validation stricte des critères de robustesse
        passwordService.validatePasswordPolicy(request.newPassword());

        UserDocument user = findActiveUser(currentUser.getId());

        // Vérification du mot de passe actuel (avec timing constant)
        if (!passwordService.verifyPassword(request.currentPassword(), user.getPasswordHash())) {
            auditLogRepository.recordEvent(
                    "USER_PASSWORD_CHANGE_FAILED",
                    user.getId(),
                    currentUser.getId(),
                    "Échec de changement de mot de passe : mot de passe actuel erroné",
                    null
            );
            throw new BusinessRuleException("Le mot de passe actuel est incorrect.", HttpStatus.BAD_REQUEST);
        }

        // Vérification de non-réutilisation du mot de passe actuel
        if (passwordService.verifyPassword(request.newPassword(), user.getPasswordHash())) {
            throw new BusinessRuleException("Le nouveau mot de passe doit être différent de l'actuel.", HttpStatus.BAD_REQUEST);
        }

        // Hachage sécurisé BCrypt cost >= 12
        String newHash = passwordService.hashPassword(request.newPassword());
        user.setPasswordHash(newHash);
        userRepository.updateWithOptimisticLocking(user);

        // Révocation de toutes les sessions actives (refresh tokens) pour forcer une ré-authentification
        refreshTokenRepository.revokeAllUserTokens(user.getId());

        auditLogRepository.recordEvent(
                SecurityAuditLogDocument.EVENT_PASSWORD_CHANGED,
                user.getId(),
                currentUser.getId(),
                "Mot de passe utilisateur modifié avec succès. Sessions associées révoquées.",
                null
        );

        log.info("[AppSec] Mot de passe modifié pour l'utilisateur [{}]", user.getId());
    }

    @Override
    public void deleteAccount(CurrentUser currentUser, DeleteAccountRequest request) {
        UserDocument user = findActiveUser(currentUser.getId());

        if (!passwordService.verifyPassword(request.password(), user.getPasswordHash())) {
            throw new BusinessRuleException("Mot de passe incorrect. Suppression de compte refusée.", HttpStatus.FORBIDDEN);
        }

        // Protection du dernier administrateur
        if ("ROLE_ADMIN".equals(user.getRole()) && userRepository.countActiveAdmins() <= 1) {
            throw new BusinessRuleException("Impossible de supprimer le seul administrateur actif du système.", HttpStatus.FORBIDDEN);
        }

        userRepository.deleteAccount(user.getId(), user.getEmail());
        refreshTokenRepository.revokeAllUserTokens(user.getId());

        auditLogRepository.recordEvent(
                "USER_ACCOUNT_DELETED",
                user.getId(),
                currentUser.getId(),
                "Compte utilisateur supprimé conformément au droit à l'oubli.",
                null
        );

        log.warn("[AppSec] Compte [{}] supprimé définitivement par son titulaire.", user.getId());
    }

    private UserDocument findActiveUser(String userId) {
        UserDocument user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Utilisateur", userId));

        if ("DELETED".equals(user.getStatus()) || "DISABLED".equals(user.getStatus())) {
            throw new BusinessRuleException("Ce compte utilisateur est inactif ou a été supprimé.", HttpStatus.FORBIDDEN);
        }
        return user;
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
                user.isEmailVerified(),
                createdStr,
                lastLoginStr
        );
    }
}
