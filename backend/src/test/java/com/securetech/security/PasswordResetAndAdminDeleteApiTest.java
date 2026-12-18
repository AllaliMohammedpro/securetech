package com.securetech.security;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Accès aux nouveaux endpoints : mot de passe oublié (public) et suppression d'un compte (ADMIN uniquement). */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PasswordResetAndAdminDeleteApiTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private JwtService jwtService;

    @Test
    @DisplayName("forgot-password est public et renvoie une réponse générique pour une adresse inconnue")
    void forgotPasswordIsPublicAndGeneric() throws Exception {
        mockMvc.perform(post("/api/auth/forgot-password").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"personne.inconnue@securetech.local\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message", containsString("Si un compte actif")));
    }

    @Test
    @DisplayName("forgot-password refuse une adresse mal formée")
    void forgotPasswordRejectsInvalidEmail() throws Exception {
        mockMvc.perform(post("/api/auth/forgot-password").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"pas-un-email\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("reset-password refuse un jeton inconnu sans authentification requise")
    void resetPasswordRejectsUnknownToken() throws Exception {
        mockMvc.perform(post("/api/auth/reset-password").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"inconnu\",\"newPassword\":\"NouveauMotDePasse#2026\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("DELETE /api/admin/users/{id} sans jeton : 401")
    void adminDeleteRequiresAuthentication() throws Exception {
        mockMvc.perform(delete("/api/admin/users/someone")).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("DELETE /api/admin/users/{id} par un CLIENT : 403 (BFLA)")
    void adminDeleteForbiddenForClient() throws Exception {
        String clientToken = jwtService.generateAccessToken("client-test-id", "client@securetech.local", "ROLE_CLIENT");

        mockMvc.perform(delete("/api/admin/users/someone").header("Authorization", "Bearer " + clientToken))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("DELETE /api/admin/users/{id} : un administrateur ne peut pas se supprimer lui-même")
    void adminCannotDeleteSelf() throws Exception {
        String adminToken = jwtService.generateAccessToken("admin-test-id", "admin@securetech.local", "ROLE_ADMIN");

        mockMvc.perform(delete("/api/admin/users/admin-test-id").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());
    }
}
