package com.securetech.auth.service;

import com.google.cloud.Timestamp;
import com.securetech.auth.dto.AuthResponse;
import com.securetech.auth.dto.LoginRequest;
import com.securetech.auth.dto.RegisterRequest;
import com.securetech.auth.dto.UserDto;
import com.securetech.auth.model.RefreshTokenDocument;
import com.securetech.auth.model.UserDocument;
import com.securetech.auth.repository.FirestoreAuditLogRepository;
import com.securetech.auth.repository.FirestoreRefreshTokenRepository;
import com.securetech.auth.repository.FirestoreRefreshTokenRepository.RotationResult;
import com.securetech.auth.repository.FirestoreUserRepository;
import com.securetech.exception.AppException;
import com.securetech.exception.BusinessRuleException;
import com.securetech.security.JwtService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Service central d'authentification et de gestion de session.
 * Règles d'or AppSec :
 * 1. Mots de passe hashés par BCrypt (coût >= 12).
 * 2. Protection anti-énumération à temps constant (dummy hash si user inexistant).
 * 3. Verrouillage temporaire après 5 échecs consécutifs.
 * 4. Tokens JWT 15 min + Refresh tokens rotatifs hashés en base.
 * 5. Détection de rejeu avec révocation de session family.
 */
import com.securetech.auth.model.EmailVerificationTokenDocument;
import com.securetech.auth.repository.FirestoreEmailVerificationTokenRepository;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);

    private final FirestoreUserRepository userRepository;
    private final FirestoreRefreshTokenRepository refreshTokenRepository;
    private final FirestoreAuditLogRepository auditLogRepository;
    private final FirestoreEmailVerificationTokenRepository emailVerificationTokenRepository;
    private final EmailService emailService;
    private final PasswordService passwordService;
    private final JwtService jwtService;
    private final RateLimiterService rateLimiterService;

    private final int maxFailedAttempts;
    private final int lockoutDurationMinutes;
    private final int refreshExpirationDays;
    private final int tokenValidityHours;
    private final boolean requireVerificationForLogin;

    public record AuthResult(AuthResponse response, String rawRefreshToken) {}

    @org.springframework.beans.factory.annotation.Autowired
    public AuthService(
            FirestoreUserRepository userRepository,
            FirestoreRefreshTokenRepository refreshTokenRepository,
            FirestoreAuditLogRepository auditLogRepository,
            FirestoreEmailVerificationTokenRepository emailVerificationTokenRepository,
            EmailService emailService,
            PasswordService passwordService,
            JwtService jwtService,
            RateLimiterService rateLimiterService,
            @Value("${securetech.security.account-lockout.max-attempts:5}") int maxFailedAttempts,
            @Value("${securetech.security.account-lockout.duration-minutes:15}") int lockoutDurationMinutes,
            @Value("${securetech.security.jwt.refresh-expiration-days:7}") int refreshExpirationDays,
            @Value("${securetech.mail.token-validity-hours:24}") int tokenValidityHours,
            @Value("${securetech.mail.require-for-login:true}") boolean requireVerificationForLogin
    ) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.auditLogRepository = auditLogRepository;
        this.emailVerificationTokenRepository = emailVerificationTokenRepository;
        this.emailService = emailService;
        this.passwordService = passwordService;
        this.jwtService = jwtService;
        this.rateLimiterService = rateLimiterService;
        this.maxFailedAttempts = maxFailedAttempts;
        this.lockoutDurationMinutes = lockoutDurationMinutes;
        this.refreshExpirationDays = refreshExpirationDays;
        this.tokenValidityHours = tokenValidityHours;
        this.requireVerificationForLogin = requireVerificationForLogin;
    }

    public AuthService(
            FirestoreUserRepository userRepository,
            FirestoreRefreshTokenRepository refreshTokenRepository,
            FirestoreAuditLogRepository auditLogRepository,
            PasswordService passwordService,
            JwtService jwtService,
            RateLimiterService rateLimiterService,
            int maxFailedAttempts,
            int lockoutDurationMinutes,
            int refreshExpirationDays
    ) {
        this(userRepository, refreshTokenRepository, auditLogRepository, null, null,
                passwordService, jwtService, rateLimiterService, maxFailedAttempts, lockoutDurationMinutes,
                refreshExpirationDays, 24, false);
    }

    public AuthResult register(RegisterRequest request, String clientIp) {
        // 1. Rate Limiting sur l'inscription
        rateLimiterService.checkRegistrationRateLimit(clientIp);

        // 2. Normalisation et validation de la politique
        String normalizedEmail = request.normalizedEmail();
        passwordService.validatePasswordPolicy(request.password());

        // 3. Hachage sécurisé BCrypt
        String passwordHash = passwordService.hashPassword(request.password());

        // 4. Construction de l'entité (rôle fixé à ROLE_CLIENT, anti-mass assignment)
        String userId = UUID.randomUUID().toString();
        Timestamp now = Timestamp.now();
        UserDocument newUser = new UserDocument(
                userId,
                normalizedEmail,
                passwordHash,
                request.firstName().trim(),
                request.lastName().trim(),
                "ROLE_CLIENT",
                "ACTIVE",
                0,
                null,
                1L,
                now,
                now,
                null
        );

        // 5. Création sous transaction atomique Firestore (garantie unicité email)
        userRepository.createWithEmailReservation(newUser);

        // 6. Envoi de l'email de vérification avec token sécurisé (lien via abdoachehrour@gmail.com)
        if (emailVerificationTokenRepository != null && emailService != null) {
            String rawVerificationToken = generateSecureTokenString();
            String verificationTokenHash = FirestoreEmailVerificationTokenRepository.hashToken(rawVerificationToken);
            Instant expiryInstant = Instant.now().plus(tokenValidityHours, ChronoUnit.HOURS);
            EmailVerificationTokenDocument tokenDoc = new EmailVerificationTokenDocument(
                    UUID.randomUUID().toString(),
                    userId,
                    normalizedEmail,
                    verificationTokenHash,
                    false,
                    Timestamp.ofTimeSecondsAndNanos(expiryInstant.getEpochSecond(), expiryInstant.getNano()),
                    now
            );
            emailVerificationTokenRepository.save(tokenDoc);
            emailService.sendVerificationEmail(normalizedEmail, newUser.getFirstName(), rawVerificationToken);
        }

        auditLogRepository.logSecurityEvent("AUTH_REGISTER_SUCCESS", userId, userId, clientIp,
                Map.of("email", normalizedEmail, "role", "ROLE_CLIENT"));

        UserDto userDto = new UserDto(userId, normalizedEmail, newUser.getFirstName(), newUser.getLastName(), "ROLE_CLIENT", false);
        if (requireVerificationForLogin) {
            return new AuthResult(new AuthResponse(null, null, 0, userDto), null);
        }

        String accessToken = jwtService.generateAccessToken(userId, normalizedEmail, "ROLE_CLIENT");
        String rawRefreshToken = generateSecureTokenString();
        createAndSaveRefreshToken(userId, rawRefreshToken, UUID.randomUUID().toString(), clientIp, null);
        AuthResponse authResponse = AuthResponse.of(accessToken, jwtService.getExpirationMinutes() * 60, userDto);

        return new AuthResult(authResponse, rawRefreshToken);
    }

    public AuthResult login(LoginRequest request, String clientIp, String userAgent) {
        String normalizedEmail = request.normalizedEmail();

        // 1. Rate Limiting par IP et par compte
        rateLimiterService.checkLoginRateLimit(clientIp, normalizedEmail);

        // 2. Recherche de l'utilisateur
        Optional<UserDocument> userOpt = userRepository.findByEmail(normalizedEmail);

        if (userOpt.isEmpty()) {
            // Anti-Timing Attack : temps constant par calcul factice de BCrypt
            passwordService.performDummyVerification(request.password());
            auditLogRepository.logSecurityEvent("AUTH_LOGIN_FAILED_UNKNOWN_USER", null, normalizedEmail, clientIp, Map.of());
            throw new BusinessRuleException("Identifiants de connexion invalides.", HttpStatus.UNAUTHORIZED);
        }

        UserDocument user = userOpt.get();

        // 3. Vérification de l'état du compte (Verrouillage ou Désactivation)
        if (user.getLockoutUntil() != null && user.getLockoutUntil().compareTo(Timestamp.now()) > 0) {
            long remainingSeconds = user.getLockoutUntil().getSeconds() - Timestamp.now().getSeconds();
            auditLogRepository.logSecurityEvent("AUTH_LOGIN_BLOCKED_LOCKED_ACCOUNT", user.getId(), user.getId(), clientIp,
                    Map.of("remainingSeconds", Math.max(remainingSeconds, 0)));
            throw new BusinessRuleException("Compte temporairement verrouillé suite à plusieurs tentatives infructueuses. Veuillez réessayer ultérieurement.", HttpStatus.LOCKED);
        }

        if ("DISABLED".equalsIgnoreCase(user.getStatus())) {
            auditLogRepository.logSecurityEvent("AUTH_LOGIN_BLOCKED_DISABLED_ACCOUNT", user.getId(), user.getId(), clientIp, Map.of());
            throw new BusinessRuleException("Ce compte a été désactivé par l'administration.", HttpStatus.FORBIDDEN);
        }

        // 4. Vérification du mot de passe
        boolean passwordMatches = passwordService.verifyPassword(request.password(), user.getPasswordHash());

        if (!passwordMatches) {
            int newAttempts = user.getFailedLoginAttempts() + 1;
            Timestamp lockoutUntil = null;

            if (newAttempts >= maxFailedAttempts) {
                // Déclenchement du verrouillage temporaire (15 minutes)
                Instant lockUntilInstant = Instant.now().plus(lockoutDurationMinutes, ChronoUnit.MINUTES);
                lockoutUntil = Timestamp.ofTimeSecondsAndNanos(lockUntilInstant.getEpochSecond(), lockUntilInstant.getNano());

                userRepository.updateSecurityStatus(user.getId(), newAttempts, lockoutUntil, null);
                auditLogRepository.logSecurityEvent("ACCOUNT_LOCKED", user.getId(), user.getId(), clientIp,
                        Map.of("attempts", newAttempts, "durationMinutes", lockoutDurationMinutes));

                throw new BusinessRuleException("Identifiants de connexion invalides. Votre compte a été temporairement verrouillé pour des raisons de sécurité.", HttpStatus.LOCKED);
            } else {
                userRepository.updateSecurityStatus(user.getId(), newAttempts, null, null);
                auditLogRepository.logSecurityEvent("AUTH_LOGIN_FAILED_BAD_PASSWORD", user.getId(), user.getId(), clientIp,
                        Map.of("attemptNumber", newAttempts));

                throw new BusinessRuleException("Identifiants de connexion invalides.", HttpStatus.UNAUTHORIZED);
            }
        }

        // 5. Vérification de validation de l'adresse email
        if (requireVerificationForLogin) {
            user = userRepository.findForAuthentication(user.getId())
                    .orElseThrow(() -> new BusinessRuleException("Identifiants de connexion invalides.", HttpStatus.UNAUTHORIZED));
        }
        if (requireVerificationForLogin && !EmailVerificationPolicy.permits(user)) {
            auditLogRepository.logSecurityEvent("AUTH_LOGIN_BLOCKED_UNVERIFIED_EMAIL", user.getId(), user.getId(), clientIp, Map.of());
            throw new BusinessRuleException("Votre adresse email n'est pas encore vérifiée. Veuillez cliquer sur le lien envoyé à votre adresse.", HttpStatus.FORBIDDEN);
        }

        // 6. Connexion réussie : Réinitialisation du compteur d'échecs
        Timestamp now = Timestamp.now();
        userRepository.updateSecurityStatus(user.getId(), 0, null, now);

        // 7. Génération des jetons
        String accessToken = jwtService.generateAccessToken(user.getId(), user.getEmail(), user.getRole());
        String rawRefreshToken = generateSecureTokenString();
        String familyId = UUID.randomUUID().toString();
        createAndSaveRefreshToken(user.getId(), rawRefreshToken, familyId, clientIp, userAgent);

        auditLogRepository.logSecurityEvent("AUTH_LOGIN_SUCCESS", user.getId(), user.getId(), clientIp,
                Map.of("role", user.getRole()));

        UserDto userDto = new UserDto(user.getId(), user.getEmail(), user.getFirstName(), user.getLastName(), user.getRole(), user.isEmailVerified());
        AuthResponse authResponse = AuthResponse.of(accessToken, jwtService.getExpirationMinutes() * 60, userDto);

        return new AuthResult(authResponse, rawRefreshToken);
    }

    public AuthResult refresh(String rawRefreshToken, String clientIp, String userAgent) {
        if (rawRefreshToken == null || rawRefreshToken.trim().isEmpty()) {
            throw new BusinessRuleException("Jeton de rafraîchissement absent.", HttpStatus.UNAUTHORIZED);
        }

        rateLimiterService.checkRefreshRateLimit(clientIp);

        String tokenHash = FirestoreRefreshTokenRepository.hashToken(rawRefreshToken.trim());
        Optional<RefreshTokenDocument> tokenDocOpt = refreshTokenRepository.findByTokenHash(tokenHash);

        if (tokenDocOpt.isEmpty()) {
            throw new BusinessRuleException("Jeton de rafraîchissement invalide.", HttpStatus.UNAUTHORIZED);
        }

        RefreshTokenDocument existingTokenDoc = tokenDocOpt.get();

        // Vérification d'expiration
        if (existingTokenDoc.getExpiresAt() == null || existingTokenDoc.getExpiresAt().compareTo(Timestamp.now()) <= 0) {
            throw new BusinessRuleException("Le jeton de rafraîchissement a expiré. Veuillez vous reconnecter.", HttpStatus.UNAUTHORIZED);
        }

        // Vérification de réutilisation (Reuse Detection)
        if (existingTokenDoc.isRevoked()) {
            throw rejectRefreshReuse(existingTokenDoc, clientIp);
        }

        UserDocument user = userRepository.findForAuthentication(existingTokenDoc.getUserId())
                .orElseThrow(() -> new BusinessRuleException("Utilisateur associé au jeton introuvable.", HttpStatus.UNAUTHORIZED));
        if ("DISABLED".equalsIgnoreCase(user.getStatus()) || "DELETED".equalsIgnoreCase(user.getStatus())) {
            throw new BusinessRuleException("Ce compte est inactif.", HttpStatus.FORBIDDEN);
        }
        if (requireVerificationForLogin && !EmailVerificationPolicy.permits(user)) {
            throw new BusinessRuleException("Votre adresse email n'est pas encore vérifiée.", HttpStatus.FORBIDDEN);
        }

        // Génération du nouveau jeton pour la rotation
        String newRawRefreshToken = generateSecureTokenString();
        String newTokenHash = FirestoreRefreshTokenRepository.hashToken(newRawRefreshToken);
        Instant expiryInstant = Instant.now().plus(refreshExpirationDays, ChronoUnit.DAYS);

        RefreshTokenDocument newTokenDoc = new RefreshTokenDocument(
                UUID.randomUUID().toString(),
                existingTokenDoc.getUserId(),
                newTokenHash,
                existingTokenDoc.getFamilyId(),
                false,
                Timestamp.ofTimeSecondsAndNanos(expiryInstant.getEpochSecond(), expiryInstant.getNano()),
                Timestamp.now(),
                null,
                clientIp,
                userAgent
        );

        // Rotation atomique en base
        RotationResult rotation = refreshTokenRepository.rotateToken(existingTokenDoc, newTokenDoc);
        if (rotation == RotationResult.REVOKED) {
            throw rejectRefreshReuse(existingTokenDoc, clientIp);
        }
        if (rotation != RotationResult.ROTATED) {
            throw new BusinessRuleException("Jeton de rafraîchissement invalide ou expiré.", HttpStatus.UNAUTHORIZED);
        }

        String newAccessToken = jwtService.generateAccessToken(user.getId(), user.getEmail(), user.getRole());

        auditLogRepository.logSecurityEvent("TOKEN_ROTATED", user.getId(), user.getId(), clientIp,
                Map.of("familyId", existingTokenDoc.getFamilyId()));

        UserDto userDto = new UserDto(user.getId(), user.getEmail(), user.getFirstName(), user.getLastName(), user.getRole(), user.isEmailVerified());
        AuthResponse authResponse = AuthResponse.of(newAccessToken, jwtService.getExpirationMinutes() * 60, userDto);

        return new AuthResult(authResponse, newRawRefreshToken);
    }

    private BusinessRuleException rejectRefreshReuse(RefreshTokenDocument token, String clientIp) {
        refreshTokenRepository.revokeFamily(token.getFamilyId());
        auditLogRepository.logSecurityEvent("TOKEN_REUSE_DETECTED", null, token.getUserId(), clientIp,
                Map.of("familyId", token.getFamilyId()));
        return new BusinessRuleException("Suspicion de vol de session : jeton déjà consommé. Session révoquée.", HttpStatus.UNAUTHORIZED);
    }

    public void logout(String rawRefreshToken, String clientIp) {
        if (rawRefreshToken != null && !rawRefreshToken.trim().isEmpty()) {
            String tokenHash = FirestoreRefreshTokenRepository.hashToken(rawRefreshToken.trim());
            refreshTokenRepository.findByTokenHash(tokenHash).ifPresent(tokenDoc -> {
                refreshTokenRepository.revokeToken(tokenDoc.getId());
                auditLogRepository.logSecurityEvent("AUTH_LOGOUT", tokenDoc.getUserId(), tokenDoc.getUserId(), clientIp, Map.of());
            });
        }
    }

    private void createAndSaveRefreshToken(String userId, String rawToken, String familyId, String clientIp, String userAgent) {
        String tokenHash = FirestoreRefreshTokenRepository.hashToken(rawToken);
        Instant expiryInstant = Instant.now().plus(refreshExpirationDays, ChronoUnit.DAYS);

        RefreshTokenDocument tokenDoc = new RefreshTokenDocument(
                UUID.randomUUID().toString(),
                userId,
                tokenHash,
                familyId,
                false,
                Timestamp.ofTimeSecondsAndNanos(expiryInstant.getEpochSecond(), expiryInstant.getNano()),
                Timestamp.now(),
                null,
                clientIp,
                userAgent
        );
        refreshTokenRepository.save(tokenDoc);
    }

    public Map<String, Object> verifyEmail(String rawToken, String clientIp) {
        if (rawToken == null || rawToken.trim().isEmpty()) {
            throw new BusinessRuleException("Jeton de vérification absent ou invalide.", HttpStatus.BAD_REQUEST);
        }

        String tokenHash = FirestoreEmailVerificationTokenRepository.hashToken(rawToken.trim());
        EmailVerificationTokenDocument tokenDoc = emailVerificationTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new BusinessRuleException("Jeton de vérification invalide ou inexistant.", HttpStatus.BAD_REQUEST));

        if (tokenDoc.isUsed()) {
            // Idempotence : si le jeton a déjà été validé (ex: double requête React StrictMode, rechargement, scan antivirus)
            // et que l'utilisateur est déjà vérifié, renvoyer un statut de succès rassurant au lieu d'une erreur 400.
            Optional<UserDocument> existingUser = userRepository.findById(tokenDoc.getUserId());
            if (existingUser.isPresent() && existingUser.get().isEmailVerified()) {
                return Map.of(
                        "success", true,
                        "alreadyVerified", true,
                        "message", "Votre adresse email est déjà confirmée ! Votre compte SecureTech Electronics est actif.",
                        "email", existingUser.get().getEmail()
                );
            }
            throw new BusinessRuleException("Ce lien de vérification a déjà été utilisé. Vous pouvez directement vous connecter.", HttpStatus.BAD_REQUEST);
        }

        if (tokenDoc.getExpiresAt().compareTo(Timestamp.now()) < 0) {
            throw new BusinessRuleException("Ce lien de vérification a expiré. Veuillez demander un nouvel email de vérification.", HttpStatus.BAD_REQUEST);
        }

        UserDocument user = userRepository.findById(tokenDoc.getUserId())
                .orElseThrow(() -> new BusinessRuleException("Compte utilisateur introuvable.", HttpStatus.NOT_FOUND));

        userRepository.setEmailVerified(user.getId(), true);
        emailVerificationTokenRepository.markAsUsed(tokenDoc.getId());

        auditLogRepository.logSecurityEvent("AUTH_EMAIL_VERIFIED", user.getId(), user.getId(), clientIp,
                Map.of("email", user.getEmail()));

        return Map.of(
                "success", true,
                "message", "Votre adresse email a été confirmée avec succès ! Votre compte SecureTech Electronics est désormais actif.",
                "email", user.getEmail()
        );
    }

    public Map<String, Object> resendVerificationEmail(String email, String clientIp) {
        if (email == null || email.trim().isEmpty()) {
            throw new BusinessRuleException("Veuillez renseigner votre adresse email.", HttpStatus.BAD_REQUEST);
        }

        String normalizedEmail = email.trim().toLowerCase();
        Optional<UserDocument> userOpt = userRepository.findByEmail(normalizedEmail);

        if (userOpt.isPresent()) {
            UserDocument user = userOpt.get();
            if (!user.isEmailVerified()) {
                String rawVerificationToken = generateSecureTokenString();
                String verificationTokenHash = FirestoreEmailVerificationTokenRepository.hashToken(rawVerificationToken);
                Instant expiryInstant = Instant.now().plus(tokenValidityHours, ChronoUnit.HOURS);
                EmailVerificationTokenDocument tokenDoc = new EmailVerificationTokenDocument(
                        UUID.randomUUID().toString(),
                        user.getId(),
                        normalizedEmail,
                        verificationTokenHash,
                        false,
                        Timestamp.ofTimeSecondsAndNanos(expiryInstant.getEpochSecond(), expiryInstant.getNano()),
                        Timestamp.now()
                );
                emailVerificationTokenRepository.save(tokenDoc);
                emailService.sendVerificationEmail(normalizedEmail, user.getFirstName(), rawVerificationToken);

                auditLogRepository.logSecurityEvent("AUTH_VERIFICATION_RESENT", user.getId(), user.getId(), clientIp,
                        Map.of("email", normalizedEmail));
            }
        }

        // Réponse générique anti-énumération
        return Map.of(
                "success", true,
                "message", "Si un compte non vérifié est associé à cette adresse, un nouvel email de confirmation a été envoyé."
        );
    }

    private String generateSecureTokenString() {
        return UUID.randomUUID().toString().replace("-", "") + UUID.randomUUID().toString().replace("-", "");
    }
}
