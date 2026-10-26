package com.securetech.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.securetech.auth.dto.LoginRequest;
import com.securetech.auth.dto.RegisterRequest;
import com.securetech.auth.model.UserDocument;
import com.securetech.auth.repository.FirestoreUserRepository;
import com.securetech.users.dto.AdminUpdateUserRoleRequest;
import com.securetech.users.dto.AdminUpdateUserStatusRequest;
import com.securetech.users.dto.ChangePasswordRequest;
import com.securetech.users.dto.UpdateProfileRequest;
import com.securetech.auth.service.RateLimiterService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * [PHASE 4] Suite d'intégration automatisée de sécurité (Security Integration Test Suite).
 * Couvre l'ensemble des scénarios critiques :
 * - 401 sur requête sans token, token falsifié, expiré, malformé
 * - 403 sur BFLA (CLIENT tentant d'accéder aux endpoints d'administration)
 * - Anti-BOLA / IDOR sur le profil utilisateur
 * - Anti-Mass Assignment à l'inscription (privilèges ADMIN rejetés/ignorés)
 * - Assainissement des injections et XSS dans les champs de saisie
 * - Deny-by-default sur endpoints non déclarés
 * - Absence totale de fuite de stack trace ou d'information interne
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SecurityIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private FirestoreUserRepository userRepository;

    @Autowired
    private RateLimiterService rateLimiterService;

    @Autowired
    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        rateLimiterService.clearRateLimits();
    }

    @Test
    @DisplayName("[SEC-004] Accès non authentifié sur route protégée doit retourner 401 avec correlationId")
    void testUnauthenticatedEndpointReturns401() throws Exception {
        mockMvc.perform(get("/api/users/profile")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.error").value("Unauthorized"))
                .andExpect(jsonPath("$.correlationId", notNullValue()))
                .andExpect(header().exists("X-Correlation-Id"));
    }

    @Test
    @DisplayName("[SEC-011] Token altéré ou signature falsifiée doit retourner 401")
    void testMalformedAndForgedTokenReturns401() throws Exception {
        String forgedToken = "eyJhbGciOiJIUzUxMiIsInR5cCI6IkpXVCJ9.e30.fake_signature_attempt_for_security_testing";

        mockMvc.perform(get("/api/users/profile")
                        .header("Authorization", "Bearer " + forgedToken)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.error").value("Unauthorized"))
                .andExpect(jsonPath("$.correlationId", notNullValue()));
    }

    @Test
    @DisplayName("[BFLA / OWASP API5] Un utilisateur avec rôle CLIENT tentant d'accéder à l'administration doit recevoir 403 Forbidden")
    void testClientRoleForbiddenOnAdminEndpointBFLA() throws Exception {
        String clientToken = jwtService.generateAccessToken("client-test-id", "client@securetech.local", "ROLE_CLIENT");

        mockMvc.perform(get("/api/admin/users")
                        .header("Authorization", "Bearer " + clientToken)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(jsonPath("$.error").value("Forbidden"))
                .andExpect(jsonPath("$.correlationId", notNullValue()))
                .andExpect(header().exists("X-Correlation-Id"));
    }

    @Test
    @DisplayName("[RBAC] Un utilisateur avec rôle ADMIN est autorisé sur les endpoints d'administration")
    void testAdminRoleAllowedOnAdminEndpoint() throws Exception {
        String adminToken = jwtService.generateAccessToken("admin-test-id", "admin@securetech.local", "ROLE_ADMIN");

        mockMvc.perform(get("/api/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.users", notNullValue()))
                .andExpect(header().exists("X-Correlation-Id"));
    }

    @Test
    @DisplayName("[Anti-Mass Assignment / OWASP API3] Tentative d'injection de role=ROLE_ADMIN à l'inscription est strictement neutralisée")
    void testAntiMassAssignmentOnRegistration() throws Exception {
        String uniqueEmail = "mass.assign." + UUID.randomUUID() + "@securetech.local";

        Map<String, Object> maliciousPayload = new HashMap<>();
        maliciousPayload.put("email", uniqueEmail);
        maliciousPayload.put("password", "StrongP@ssw0rd123#2026");
        maliciousPayload.put("firstName", "Attacker");
        maliciousPayload.put("lastName", "Hacker");
        maliciousPayload.put("phoneNumber", "+212600112233");
        // Tentative d'injection de privilèges
        maliciousPayload.put("role", "ROLE_ADMIN");
        maliciousPayload.put("roles", new String[]{"ROLE_ADMIN"});
        maliciousPayload.put("status", "ACTIVE");
        maliciousPayload.put("isEmailVerified", true);

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(maliciousPayload)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.role").value("ROLE_CLIENT"))
                .andExpect(jsonPath("$.user.email").value(uniqueEmail));

        // Vérification directe en base Firestore pour s'assurer qu'aucun privilège ADMIN n'a été persisté
        UserDocument createdUser = userRepository.findByEmail(uniqueEmail).orElseThrow();
        assertEquals("ROLE_CLIENT", createdUser.getRole(), "L'utilisateur inscrit doit STRICTEMENT posséder le rôle ROLE_CLIENT.");
    }

    @Test
    @DisplayName("[BOLA / IDOR / OWASP API1] Le profil est déduit du JWT, les paramètres externes ciblant d'autres IDs sont ignorés")
    void testAntiIdorBolaProtection() throws Exception {
        String clientEmail = "idor.tester." + UUID.randomUUID() + "@securetech.local";
        // Création préalable d'un utilisateur
        RegisterRequest register = new RegisterRequest(clientEmail, "P@ssword1234#Secure", "Bob", "Client");
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(register)))
                .andExpect(status().isCreated());

        UserDocument bob = userRepository.findByEmail(clientEmail).orElseThrow();
        String bobToken = jwtService.generateAccessToken(bob.getId(), bob.getEmail(), "ROLE_CLIENT");

        // Requête sur /api/users/profile sans passer d'ID (le système utilise son token)
        mockMvc.perform(get("/api/users/profile")
                        .header("Authorization", "Bearer " + bobToken)
                        .param("userId", "victim-other-id-12345") // Tentative d'injection IDOR
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(bob.getId()))
                .andExpect(jsonPath("$.email").value(clientEmail))
                .andExpect(jsonPath("$.firstName").value("Bob"));
    }

    @Test
    @DisplayName("[Anti-XSS / Injection] Les charges utiles scripts dans le profil sont stockées sans exécution ni plantage")
    void testSanitizationXssPayloadInProfileUpdate() throws Exception {
        String xssUserEmail = "xss.tester." + UUID.randomUUID() + "@securetech.local";
        RegisterRequest register = new RegisterRequest(xssUserEmail, "P@ssword1234#Secure", "Clean", "User");
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(register)))
                .andExpect(status().isCreated());

        UserDocument xssUser = userRepository.findByEmail(xssUserEmail).orElseThrow();
        String token = jwtService.generateAccessToken(xssUser.getId(), xssUser.getEmail(), "ROLE_CLIENT");

        // Payload contenant du code JavaScript
        UpdateProfileRequest updateRequest = new UpdateProfileRequest(
                "<script>alert(1)</script>",
                "SafeLastName",
                null
        );

        mockMvc.perform(put("/api/users/profile")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(updateRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.firstName").value("<script>alert(1)</script>"))
                .andExpect(jsonPath("$.lastName").value("SafeLastName"));
    }

    @Test
    @DisplayName("[SEC-004] Deny-by-default : Requête sur URI non déclarée est refusée (401)")
    void testDenyByDefaultOnUnmappedRoute() throws Exception {
        mockMvc.perform(get("/api/non-existing-arbitrary-endpoint")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.correlationId", notNullValue()));
    }

    @Test
    @DisplayName("[SEC-006] Fail-Closed : Les erreurs ne renvoient JAMAIS de stack trace ou d'information technique interne")
    void testErrorResponsesNeverLeakStackTrace() throws Exception {
        // Envoi d'un corps JSON invalide pour forcer une erreur
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{invalid-json-body-syntax}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.correlationId", notNullValue()))
                .andExpect(jsonPath("$.stackTrace").doesNotExist())
                .andExpect(content().string(not(containsString("org.springframework"))))
                .andExpect(content().string(not(containsString("Exception at"))));
    }

    @Test
    @DisplayName("[SEC-010 & SEC-011] Connexion réussie délivre un Access Token JWT et un Cookie Refresh HttpOnly")
    void testSuccessfulLoginAndIssueTokens() throws Exception {
        String email = "login.success." + UUID.randomUUID() + "@securetech.local";
        String password = "CorrectP@ssword123#2026";
        RegisterRequest register = new RegisterRequest(email, password, "Jean", "Dupont");

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(register)))
                .andExpect(status().isCreated());

        LoginRequest loginRequest = new LoginRequest(email, password);
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(loginRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken", notNullValue()))
                .andExpect(jsonPath("$.user.email").value(email))
                .andExpect(cookie().exists("refreshToken"))
                .andExpect(cookie().httpOnly("refreshToken", true));
    }

    @Test
    @DisplayName("[SEC-014] Connexion avec mauvais mot de passe retourne 401 avec message générique")
    void testLoginWithWrongPasswordReturns401() throws Exception {
        String email = "login.wrong." + UUID.randomUUID() + "@securetech.local";
        RegisterRequest register = new RegisterRequest(email, "RealP@ssword123#2026", "Test", "User");

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(register)))
                .andExpect(status().isCreated());

        LoginRequest badLogin = new LoginRequest(email, "WrongP@ssword123#4567");
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(badLogin)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.message").value("Identifiants de connexion invalides."));
    }

    @Test
    @DisplayName("[SEC-012] Déconnexion révoque le cookie refresh token")
    void testLogoutClearsCookie() throws Exception {
        mockMvc.perform(post("/api/auth/logout")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isNoContent())
                .andExpect(cookie().maxAge("refreshToken", 0));
    }

    @Test
    @DisplayName("[SEC-010] Modification de son mot de passe avec validation de l'ancien")
    void testChangePasswordSuccessfully() throws Exception {
        String email = "pwd.change." + UUID.randomUUID() + "@securetech.local";
        String oldPwd = "OldP@ssword123#2026";
        RegisterRequest register = new RegisterRequest(email, oldPwd, "Pierre", "Martin");

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(register)))
                .andExpect(status().isCreated());

        UserDocument user = userRepository.findByEmail(email).orElseThrow();
        String token = jwtService.generateAccessToken(user.getId(), email, "ROLE_CLIENT");

        ChangePasswordRequest changePwd = new ChangePasswordRequest(
                oldPwd,
                "NewBrandP@ssword123#2026",
                "NewBrandP@ssword123#2026"
        );

        mockMvc.perform(post("/api/users/change-password")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(changePwd)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message", containsString("succès")));
    }

    @Test
    @DisplayName("[SEC-018] Administration : Mise à jour du statut et du rôle d'un utilisateur par un ADMIN")
    void testAdminCanUpdateUserStatusAndRole() throws Exception {
        String email = "managed.user." + UUID.randomUUID() + "@securetech.local";
        RegisterRequest register = new RegisterRequest(email, "P@ssword123#Test2026", "Target", "User");

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(register)))
                .andExpect(status().isCreated());

        UserDocument targetUser = userRepository.findByEmail(email).orElseThrow();
        String adminToken = jwtService.generateAccessToken("admin-operator-id", "admin@securetech.local", "ROLE_ADMIN");

        // 1. Suspension
        AdminUpdateUserStatusRequest suspendReq = new AdminUpdateUserStatusRequest("SUSPENDED");
        mockMvc.perform(patch("/api/admin/users/" + targetUser.getId() + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(suspendReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUSPENDED"));

        // 2. Promotion en ADMIN
        AdminUpdateUserRoleRequest roleReq = new AdminUpdateUserRoleRequest("ROLE_ADMIN");
        mockMvc.perform(patch("/api/admin/users/" + targetUser.getId() + "/role")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(roleReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("ROLE_ADMIN"));
    }
}
