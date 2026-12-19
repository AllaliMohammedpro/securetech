package com.securetech.auth.controller;

import com.securetech.auth.dto.AuthResponse;
import com.securetech.auth.dto.LoginRequest;
import com.securetech.auth.dto.RegisterRequest;
import com.securetech.auth.service.AuthService;
import com.securetech.auth.service.AuthService.AuthResult;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.util.Map;

/**
 * Contrôleur REST d'authentification et de gestion de session.
 * Expose les opérations d'inscription, connexion, renouvellement et déconnexion.
 */
@RestController
@RequestMapping("/api/auth")
@Tag(name = "Authentification", description = "Endpoints d'authentification, délivrance de tokens JWT et gestion de sessions sécurisées")
public class AuthController {

    public static final String REFRESH_TOKEN_COOKIE_NAME = "refreshToken";

    private final AuthService authService;
    private final boolean cookieSecure;
    private final int refreshExpirationDays;

    public AuthController(
            AuthService authService,
            @Value("${securetech.security.cookie.secure:false}") boolean cookieSecure,
            @Value("${securetech.security.jwt.refresh-expiration-days:7}") int refreshExpirationDays
    ) {
        this.authService = authService;
        this.cookieSecure = cookieSecure;
        this.refreshExpirationDays = refreshExpirationDays;
    }

    @PostMapping("/register")
    @Operation(summary = "Inscription d'un nouvel utilisateur (Rôle CLIENT par défaut)")
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "Compte créé avec succès"),
            @ApiResponse(responseCode = "400", description = "Données invalides ou non conformes à la politique de sécurité"),
            @ApiResponse(responseCode = "409", description = "L'adresse email est déjà utilisée"),
            @ApiResponse(responseCode = "429", description = "Quota de requêtes dépassé (Rate Limiting)")
    })
    public ResponseEntity<AuthResponse> register(
            @Valid @RequestBody RegisterRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse
    ) {
        String clientIp = extractClientIp(httpRequest);
        AuthResult result = authService.register(request, clientIp);

        if (result.rawRefreshToken() != null) {
            setRefreshTokenCookie(httpResponse, result.rawRefreshToken());
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(result.response());
    }

    @PostMapping("/login")
    @Operation(summary = "Connexion utilisateur avec délivrance d'un jeton JWT et cookie Refresh Token")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Authentification réussie"),
            @ApiResponse(responseCode = "401", description = "Identifiants invalides (message générique anti-énumération)"),
            @ApiResponse(responseCode = "423", description = "Compte temporairement verrouillé suite à 5 tentatives infructueuses"),
            @ApiResponse(responseCode = "429", description = "Quota de requêtes dépassé (Rate Limiting)")
    })
    public ResponseEntity<AuthResponse> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse
    ) {
        String clientIp = extractClientIp(httpRequest);
        String userAgent = httpRequest.getHeader(HttpHeaders.USER_AGENT);

        AuthResult result = authService.login(request, clientIp, userAgent);

        setRefreshTokenCookie(httpResponse, result.rawRefreshToken());
        return ResponseEntity.ok(result.response());
    }

    @GetMapping("/verify-email")
    @Operation(summary = "Vérification de l'adresse email d'un utilisateur via un lien reçu")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Email validé avec succès"),
            @ApiResponse(responseCode = "400", description = "Jeton de vérification invalide, expiré ou déjà consommé")
    })
    public ResponseEntity<Map<String, Object>> verifyEmail(
            @RequestParam("token") String token,
            HttpServletRequest httpRequest
    ) {
        String clientIp = extractClientIp(httpRequest);
        Map<String, Object> result = authService.verifyEmail(token, clientIp);
        return ResponseEntity.ok(result);
    }

    @PostMapping("/resend-verification")
    @Operation(summary = "Renvoi d'un lien d'activation par email")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Demande traitée (réponse générique anti-énumération)"),
            @ApiResponse(responseCode = "400", description = "Adresse email invalide"),
            @ApiResponse(responseCode = "429", description = "Fréquence d'envoi excessive")
    })
    public ResponseEntity<Map<String, Object>> resendVerification(
            @RequestBody Map<String, String> payload,
            HttpServletRequest httpRequest
    ) {
        String clientIp = extractClientIp(httpRequest);
        String email = payload.get("email");
        Map<String, Object> result = authService.resendVerificationEmail(email, clientIp);
        return ResponseEntity.ok(result);
    }

    @PostMapping("/refresh")
    @Operation(summary = "Renouvellement silencieux de l'Access Token avec rotation du Refresh Token")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Jeton d'accès renouvelé avec succès"),
            @ApiResponse(responseCode = "401", description = "Jeton de rafraîchissement absent, expiré ou révoqué"),
            @ApiResponse(responseCode = "429", description = "Fréquence de renouvellement excessive")
    })
    public ResponseEntity<AuthResponse> refresh(
            @CookieValue(name = REFRESH_TOKEN_COOKIE_NAME, required = false) String cookieRefreshToken,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse
    ) {
        String clientIp = extractClientIp(httpRequest);
        String userAgent = httpRequest.getHeader(HttpHeaders.USER_AGENT);

        // Si le cookie est absent, tenter de lire le header ou le body
        String tokenToRefresh = cookieRefreshToken;
        if (tokenToRefresh == null || tokenToRefresh.isBlank()) {
            tokenToRefresh = httpRequest.getHeader("X-Refresh-Token");
        }

        AuthResult result = authService.refresh(tokenToRefresh, clientIp, userAgent);

        setRefreshTokenCookie(httpResponse, result.rawRefreshToken());
        return ResponseEntity.ok(result.response());
    }

    @PostMapping("/logout")
    @Operation(summary = "Déconnexion sécurisée et invalidation du Refresh Token")
    @ApiResponses({
            @ApiResponse(responseCode = "204", description = "Déconnexion effectuée avec succès")
    })
    public ResponseEntity<Void> logout(
            @CookieValue(name = REFRESH_TOKEN_COOKIE_NAME, required = false) String cookieRefreshToken,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse
    ) {
        String clientIp = extractClientIp(httpRequest);
        authService.logout(cookieRefreshToken, clientIp);

        clearRefreshTokenCookie(httpResponse);
        return ResponseEntity.noContent().build();
    }

    private void setRefreshTokenCookie(HttpServletResponse response, String rawRefreshToken) {
        ResponseCookie cookie = ResponseCookie.from(REFRESH_TOKEN_COOKIE_NAME, rawRefreshToken)
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite("Strict")
                .path("/")
                .maxAge(Duration.ofDays(refreshExpirationDays))
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    private void clearRefreshTokenCookie(HttpServletResponse response) {
        ResponseCookie cookie = ResponseCookie.from(REFRESH_TOKEN_COOKIE_NAME, "")
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite("Strict")
                .path("/")
                .maxAge(0)
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    private String extractClientIp(HttpServletRequest request) {
        String xfHeader = request.getHeader("X-Forwarded-For");
        if (xfHeader == null || xfHeader.isBlank()) {
            return request.getRemoteAddr();
        }
        return xfHeader.split(",")[0].trim();
    }
}
