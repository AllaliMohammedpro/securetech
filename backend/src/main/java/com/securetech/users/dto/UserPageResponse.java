package com.securetech.users.dto;

import com.securetech.auth.dto.UserDto;
import java.util.List;

/**
 * Réponse paginée sécurisée pour la liste des utilisateurs.
 */
public record UserPageResponse(
        List<UserDto> users,
        String nextCursor,
        boolean hasMore,
        int count
) {}
