package com.securetech.auth;

import com.securetech.security.CurrentUser.UserPrincipal;
import com.securetech.security.JwtService;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class JwtServiceTest {

    private static final String SECRET_512_BITS =
            "c2VjdXJldGVjaC1zdXBlci1zZWNyZXQta2V5LXdpdGgtYXQtbGVhc3QtNTEyLWJpdHMtb2YtZW50cm9weS1mb3Itc2VjdXJpdHktZXhjZWxsZW5jZQ==";
    private static final String ISSUER = "securetech-auth-service";
    private static final String AUDIENCE = "securetech-web-clients";

    private JwtService jwtService;

    @BeforeEach
    void setUp() {
        jwtService = new JwtService(SECRET_512_BITS, 15, ISSUER, AUDIENCE);
    }

    @Test
    @DisplayName("[SEC-011] Clé secrète de taille insuffisante (< 512 bits) doit être refusée au démarrage")
    void testWeakSecretKeyRejected() {
        assertThrows(IllegalArgumentException.class, () ->
                new JwtService("TooShortSecretKeyLessThan64Bytes", 15, ISSUER, AUDIENCE)
        );
    }

    @Test
    @DisplayName("[SEC-011] Jeton valide correctement signé et décodé")
    void testValidTokenExtraction() {
        String userId = UUID.randomUUID().toString();
        String email = "client@securetech.local";
        String role = "ROLE_CLIENT";

        String token = jwtService.generateAccessToken(userId, email, role);
        Optional<UserPrincipal> principalOpt = jwtService.extractUserPrincipal(token);

        assertTrue(principalOpt.isPresent());
        assertEquals(userId, principalOpt.get().id());
        assertEquals(email, principalOpt.get().email());
        assertEquals(role, principalOpt.get().role());
    }

    @Test
    @DisplayName("[SEC-011] Jeton avec signature falsifiée doit être rejeté")
    void testForgedSignatureRejected() {
        String token = jwtService.generateAccessToken("123", "hacker@evil.com", "ROLE_ADMIN");
        // Altération d'un caractère de la signature
        String tamperedToken = token.substring(0, token.length() - 4) + "XyZ=";

        Optional<UserPrincipal> principalOpt = jwtService.extractUserPrincipal(tamperedToken);
        assertFalse(principalOpt.isPresent());
    }

    @Test
    @DisplayName("[SEC-011] Jeton non signé ou algorithme 'none' doit être rejeté")
    void testUnsignedTokenRejected() {
        String unsignedToken = "eyJhbGciOiJub25lIn0.eyJzdWIiOiIxMjMiLCJlbWFpbCI6InVzZXJAZXhhbXBsZS5jb20iLCJyb2xlIjoiUk9MRV9BRE1JTiJ9.";
        Optional<UserPrincipal> principalOpt = jwtService.extractUserPrincipal(unsignedToken);
        assertFalse(principalOpt.isPresent());
    }

    @Test
    @DisplayName("[SEC-011] Jeton expiré doit être rejeté")
    void testExpiredTokenRejected() {
        byte[] keyBytes = SECRET_512_BITS.getBytes(StandardCharsets.UTF_8);
        Instant past = Instant.now().minus(2, ChronoUnit.HOURS);

        String expiredToken = Jwts.builder()
                .subject("user-expired")
                .claim("email", "expired@securetech.local")
                .claim("role", "ROLE_CLIENT")
                .issuer(ISSUER)
                .audience().add(AUDIENCE).and()
                .id(UUID.randomUUID().toString())
                .issuedAt(Date.from(past.minus(15, ChronoUnit.MINUTES)))
                .expiration(Date.from(past))
                .signWith(Keys.hmacShaKeyFor(keyBytes), Jwts.SIG.HS512)
                .compact();

        Optional<UserPrincipal> principalOpt = jwtService.extractUserPrincipal(expiredToken);
        assertFalse(principalOpt.isPresent());
    }

    @Test
    @DisplayName("[SEC-011] Jeton avec mauvais émetteur (iss) ou destinataire (aud) doit être rejeté")
    void testWrongAudienceOrIssuerRejected() {
        byte[] keyBytes = SECRET_512_BITS.getBytes(StandardCharsets.UTF_8);

        String wrongAudienceToken = Jwts.builder()
                .subject("user-1")
                .claim("email", "user@securetech.local")
                .claim("role", "ROLE_CLIENT")
                .issuer(ISSUER)
                .audience().add("rogue-client").and()
                .id(UUID.randomUUID().toString())
                .issuedAt(new Date())
                .expiration(Date.from(Instant.now().plus(15, ChronoUnit.MINUTES)))
                .signWith(Keys.hmacShaKeyFor(keyBytes), Jwts.SIG.HS512)
                .compact();

        assertFalse(jwtService.extractUserPrincipal(wrongAudienceToken).isPresent());
    }
}
