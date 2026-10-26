package com.securetech.users.controller;

import com.securetech.auth.dto.UserDto;
import com.securetech.security.CurrentUser;
import com.securetech.users.dto.ChangePasswordRequest;
import com.securetech.users.dto.DeleteAccountRequest;
import com.securetech.users.dto.UpdateProfileRequest;
import com.securetech.users.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * Contrôleur REST pour la gestion du profil utilisateur connecté.
 * Règle d'or AppSec : Zéro paramètre ID dans les URLs.
 * L'identité provient exclusivement du jeton JWT validé (BOLA / IDOR protection).
 */
@RestController
@RequestMapping("/api/users")
@Tag(name = "Utilisateurs (Profil)", description = "Gestion du profil et des paramètres de sécurité de l'utilisateur connecté")
public class UserController {

    private final UserService userService;
    private final CurrentUser currentUser;

    public UserController(UserService userService, CurrentUser currentUser) {
        this.userService = userService;
        this.currentUser = currentUser;
    }

    @GetMapping("/profile")
    @Operation(summary = "Consulter son profil", description = "Retourne les informations du profil de l'utilisateur actuellement authentifié (BOLA Protected).")
    public ResponseEntity<UserDto> getProfile() {
        return ResponseEntity.ok(userService.getProfile(currentUser));
    }

    @PutMapping("/profile")
    @Operation(summary = "Mettre à jour son profil", description = "Modifie le prénom, nom et téléphone de l'utilisateur connecté (Anti-Mass Assignment).")
    public ResponseEntity<UserDto> updateProfile(@Valid @RequestBody UpdateProfileRequest request) {
        return ResponseEntity.ok(userService.updateProfile(currentUser, request));
    }

    @PostMapping("/change-password")
    @Operation(summary = "Modifier son mot de passe", description = "Modifie le mot de passe après validation de l'ancien mot de passe et révoque les sessions actives.")
    public ResponseEntity<Map<String, String>> changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        userService.changePassword(currentUser, request);
        return ResponseEntity.ok(Map.of("message", "Mot de passe modifié avec succès."));
    }

    @DeleteMapping("/me")
    @Operation(summary = "Supprimer son compte", description = "Supprime définitivement le compte utilisateur conformément au droit à l'oubli.")
    public ResponseEntity<Map<String, String>> deleteAccount(@Valid @RequestBody DeleteAccountRequest request) {
        userService.deleteAccount(currentUser, request);
        return ResponseEntity.ok(Map.of("message", "Votre compte a été supprimé avec succès."));
    }
}
