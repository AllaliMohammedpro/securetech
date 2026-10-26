package com.securetech.users.service;

import com.securetech.auth.dto.UserDto;
import com.securetech.security.CurrentUser;
import com.securetech.users.dto.ChangePasswordRequest;
import com.securetech.users.dto.DeleteAccountRequest;
import com.securetech.users.dto.UpdateProfileRequest;

/**
 * Service de gestion du profil utilisateur et des paramètres de compte.
 * Règle d'or AppSec : BOLA/IDOR Prevention.
 * L'identité de l'utilisateur est TOUJOURS extraite du contexte de sécurité (CurrentUser),
 * JAMAIS transmise ni acceptée depuis un paramètre d'URL côté client.
 */
public interface UserService {

    UserDto getProfile(CurrentUser currentUser);

    UserDto updateProfile(CurrentUser currentUser, UpdateProfileRequest request);

    void changePassword(CurrentUser currentUser, ChangePasswordRequest request);

    void deleteAccount(CurrentUser currentUser, DeleteAccountRequest request);
}
