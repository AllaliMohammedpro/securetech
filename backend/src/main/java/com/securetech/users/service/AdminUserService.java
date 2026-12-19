package com.securetech.users.service;

import com.securetech.auth.dto.UserDto;
import com.securetech.security.CurrentUser;
import com.securetech.users.dto.AdminUpdateUserRoleRequest;
import com.securetech.users.dto.AdminUpdateUserStatusRequest;
import com.securetech.users.dto.UserPageResponse;

/**
 * Service d'administration des comptes utilisateurs.
 * Règle d'or AppSec :
 * 1. Accès strictement réservé aux comptes avec le rôle ROLE_ADMIN.
 * 2. Protection atomique contre la rétrogradation ou désactivation du dernier administrateur actif.
 */
public interface AdminUserService {

    UserPageResponse listUsers(int limit, String startAfterId, String roleFilter, String statusFilter);

    UserDto getUserById(String userId);

    UserDto updateUserRole(CurrentUser adminUser, String targetUserId, AdminUpdateUserRoleRequest request);

    UserDto updateUserStatus(CurrentUser adminUser, String targetUserId, AdminUpdateUserStatusRequest request);

    /** Supprime (anonymise) le compte d'un utilisateur ; interdit pour soi-même et pour le dernier administrateur. */
    void deleteUser(CurrentUser adminUser, String targetUserId);
}
