package com.securetech.auth.controller;

import com.securetech.auth.dto.ForgotPasswordRequest;
import com.securetech.auth.dto.ResetPasswordRequest;
import com.securetech.auth.service.PasswordResetService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** Mot de passe oublié : demande du lien par email, puis choix du nouveau mot de passe. */
@RestController
@RequestMapping("/api/auth")
@Tag(name = "Authentification", description = "Réinitialisation du mot de passe par email")
public class PasswordResetController {

    private final PasswordResetService service;

    public PasswordResetController(PasswordResetService service) {
        this.service = service;
    }

    @PostMapping("/forgot-password")
    @Operation(summary = "Demander un lien de réinitialisation (réponse générique anti-énumération)")
    public ResponseEntity<Map<String, Object>> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request, HttpServletRequest http) {
        return ResponseEntity.ok(service.requestReset(request.normalizedEmail(), clientIp(http)));
    }

    @PostMapping("/reset-password")
    @Operation(summary = "Choisir un nouveau mot de passe avec le jeton reçu par email")
    public ResponseEntity<Map<String, Object>> resetPassword(@Valid @RequestBody ResetPasswordRequest request, HttpServletRequest http) {
        return ResponseEntity.ok(service.resetPassword(request.token(), request.newPassword(), clientIp(http)));
    }

    private String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        return forwarded == null || forwarded.isBlank() ? request.getRemoteAddr() : forwarded.split(",")[0].trim();
    }
}
