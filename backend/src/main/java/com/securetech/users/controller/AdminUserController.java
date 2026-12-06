package com.securetech.users.controller;

import com.securetech.auth.dto.UserDto;
import com.securetech.security.CurrentUser;
import com.securetech.users.dto.AdminUpdateUserRoleRequest;
import com.securetech.users.dto.AdminUpdateUserStatusRequest;
import com.securetech.users.dto.UserPageResponse;
import com.securetech.users.service.AdminUserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Contrôleur d'administration des utilisateurs.
 * Règle d'or AppSec : Contrôle d'accès strict via @PreAuthorize("hasRole('ADMIN')").
 */
@RestController
@RequestMapping("/api/admin/users")
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Administration (Utilisateurs)", description = "Gestion des rôles, statuts et comptes utilisateurs (Réservé ROLE_ADMIN)")
public class AdminUserController {

    private final AdminUserService adminUserService;
    private final CurrentUser currentUser;

    public AdminUserController(AdminUserService adminUserService, CurrentUser currentUser) {
        this.adminUserService = adminUserService;
        this.currentUser = currentUser;
    }

    @GetMapping
    @Operation(summary = "Lister les utilisateurs (Paginé)", description = "Retourne la liste paginée des utilisateurs avec filtres optionnels de rôle et statut.")
    public ResponseEntity<UserPageResponse> listUsers(
            @RequestParam(defaultValue = "20") int limit,
            @RequestParam(required = false) String startAfterId,
            @RequestParam(required = false) String role,
            @RequestParam(required = false) String status
    ) {
        return ResponseEntity.ok(adminUserService.listUsers(limit, startAfterId, role, status));
    }

    @GetMapping("/{userId}")
    @Operation(summary = "Détail d'un utilisateur", description = "Retourne les informations d'un utilisateur cible.")
    public ResponseEntity<UserDto> getUserById(@PathVariable String userId) {
        return ResponseEntity.ok(adminUserService.getUserById(userId));
    }

    @PatchMapping("/{userId}/role")
    @Operation(summary = "Modifier le rôle d'un utilisateur", description = "Permet à un administrateur d'élever ou rétrograder un rôle (Protection du dernier administrateur).")
    public ResponseEntity<UserDto> updateUserRole(
            @PathVariable String userId,
            @Valid @RequestBody AdminUpdateUserRoleRequest request
    ) {
        return ResponseEntity.ok(adminUserService.updateUserRole(currentUser, userId, request));
    }

    @PatchMapping("/{userId}/status")
    @Operation(summary = "Modifier le statut d'un compte", description = "Permet de suspendre, activer ou désactiver un compte avec révocation de session.")
    public ResponseEntity<UserDto> updateUserStatus(
            @PathVariable String userId,
            @Valid @RequestBody AdminUpdateUserStatusRequest request
    ) {
        return ResponseEntity.ok(adminUserService.updateUserStatus(currentUser, userId, request));
    }

    @DeleteMapping("/{userId}")
    @Operation(summary = "Supprimer un compte", description = "Supprime (anonymise) le compte, révoque ses sessions et libère son email. Interdit pour soi-même et pour le dernier administrateur.")
    public ResponseEntity<Void> deleteUser(@PathVariable String userId) {
        adminUserService.deleteUser(currentUser, userId);
        return ResponseEntity.noContent().build();
    }
}
