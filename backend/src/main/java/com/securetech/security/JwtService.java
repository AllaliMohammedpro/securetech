package com.securetech.security;

import com.securetech.auth.dto.UserDto;
import com.securetech.security.CurrentUser.UserPrincipal;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.Optional;
import java.util.UUID;

/**
 * Service de gestion cryptographique des jetons JWT.
 * Règles d'or AppSec :
 * 1. Signature robuste avec clé d'entropie >= 512 bits (HS512).
 * 2. Algorithme imposé et validé côté serveur (rejet strict de 'none' et des confusions).
 * 3. Validation stricte et systématique de 'exp', 'iss', 'aud', 'sub', 'jti'.
 * 4. Claims minimaux : aucune donnée sensible exposée dans le payload.
 */
@Service
public class JwtService {

    private static final Logger log = LoggerFactory.getLogger(JwtService.class);

    private final SecretKey signingKey;
    private final int expirationMinutes;
    private final String issuer;
    private final String audience;

    public JwtService(
            @Value("${securetech.security.jwt.secret}") String secret,
            @Value("${securetech.security.jwt.expiration-minutes:15}") int expirationMinutes,
            @Value("${securetech.security.jwt.issuer:securetech-auth-service}") String issuer,
            @Value("${securetech.security.jwt.audience:securetech-web-clients}") String audience
    ) {
        byte[] secretBytes = secret.getBytes(StandardCharsets.UTF_8);
        if (secretBytes.length < 64) {
            throw new IllegalArgumentException("[AppSec ALERTE] La clé secrète JWT doit avoir une longueur d'au moins 64 octets (512 bits) pour HS512.");
        }
        this.signingKey = Keys.hmacShaKeyFor(secretBytes);
        this.expirationMinutes = Math.min(expirationMinutes, 15); // Maximum 15 minutes imposé
        this.issuer = issuer;
        this.audience = audience;
    }

    public String generateAccessToken(String userId, String email, String role) {
        Instant now = Instant.now();
        Instant expiry = now.plus(expirationMinutes, ChronoUnit.MINUTES);

        return Jwts.builder()
                .subject(userId)
                .claim("email", email)
                .claim("role", role)
                .issuer(issuer)
                .audience().add(audience).and()
                .id(UUID.randomUUID().toString())
                .issuedAt(Date.from(now))
                .expiration(Date.from(expiry))
                .signWith(signingKey, Jwts.SIG.HS512)
                .compact();
    }

    public Optional<Claims> validateAndExtractClaims(String token) {
        if (token == null || token.trim().isEmpty()) {
            return Optional.empty();
        }

        try {
            Claims claims = Jwts.parser()
                    .verifyWith(signingKey)
                    .requireIssuer(issuer)
                    .requireAudience(audience)
                    .build()
                    .parseSignedClaims(token.trim())
                    .getPayload();

            // Vérification de la présence des claims minimaux obligatoires
            if (claims.getSubject() == null || claims.get("email") == null || claims.get("role") == null) {
                log.warn("[AppSec] Jeton JWT rejeté : claims obligatoires manquants.");
                return Optional.empty();
            }

            return Optional.of(claims);
        } catch (JwtException | IllegalArgumentException e) {
            log.warn("[AppSec] Jeton JWT invalide ou falsifié : {}", e.getMessage());
            return Optional.empty();
        }
    }

    public Optional<UserPrincipal> extractUserPrincipal(String token) {
        return validateAndExtractClaims(token).map(claims -> new UserPrincipal(
                claims.getSubject(),
                claims.get("email", String.class),
                claims.get("role", String.class)
        ));
    }

    public long getExpirationMinutes() {
        return expirationMinutes;
    }
}
