package com.securetech.categories;

import com.securetech.security.JwtService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Tests d'intégration de sécurité des catégories et de la lecture publique des avis (OWASP API1/API5).
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CategoryApiSecurityTest {

    private static final String BODY = "{\"name\":\"Audio\"}";
    private static final String ID = "11111111-1111-1111-1111-111111111111";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    private String token(String role) {
        return jwtService.generateAccessToken("user-" + role, role + "@securetech.local", role);
    }

    @Test
    @DisplayName("[SEC-P2-50] La liste des catégories est publique")
    void listIsPublic() throws Exception {
        mockMvc.perform(get("/api/categories")).andExpect(status().isOk());
    }

    @Test
    @DisplayName("[SEC-P2-51] Écriture des catégories sans token : 401")
    void writeWithoutTokenIs401() throws Exception {
        mockMvc.perform(post("/api/admin/categories").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/categories").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("[SEC-P2-52] BFLA : un CLIENT ne peut ni créer, ni renommer, ni supprimer une catégorie (403)")
    void clientCannotWrite() throws Exception {
        String client = token("ROLE_CLIENT");
        mockMvc.perform(post("/api/admin/categories").header("Authorization", "Bearer " + client)
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/admin/categories/" + ID).header("Authorization", "Bearer " + client)
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/admin/categories/" + ID).header("Authorization", "Bearer " + client))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("[SEC-P2-53] Un ADMIN crée une catégorie : le HTML est refusé par la validation (400)")
    void adminMarkupRejected() throws Exception {
        mockMvc.perform(post("/api/admin/categories").header("Authorization", "Bearer " + token("ROLE_ADMIN"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"<script>x</script>\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(content().string(not(containsString("Exception"))));
    }

    @Test
    @DisplayName("[SEC-P2-54] Les avis d'un produit sont consultables sans authentification, l'écriture exige un token")
    void reviewsReadPublicWriteProtected() throws Exception {
        // La lecture est publique : jamais 401/403 (le dépôt des avis dépend de Firestore, donc 200 ou 503 selon l'environnement).
        int readStatus = mockMvc.perform(get("/api/reviews/" + ID)).andReturn().getResponse().getStatus();
        org.junit.jupiter.api.Assertions.assertTrue(readStatus != 401 && readStatus != 403,
                "la lecture des avis doit rester publique, statut reçu : " + readStatus);
        mockMvc.perform(post("/api/reviews/" + ID).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\":5,\"comment\":\"ok\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/reviews/" + ID)).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("[SEC-P2-55] API4 : les lectures publiques des catégories et des avis sont limitées par adresse (429)")
    void publicReadsAreRateLimited() throws Exception {
        // Adresse dédiée à ce test : le quota (120 lectures par minute) ne gêne pas les autres tests.
        org.springframework.test.web.servlet.request.RequestPostProcessor client = request -> {
            request.setRemoteAddr("10.55.0.1");
            return request;
        };
        for (int i = 0; i < 120; i++) {
            mockMvc.perform(get("/api/categories").with(client)).andExpect(status().isOk());
        }
        mockMvc.perform(get("/api/categories").with(client)).andExpect(status().isTooManyRequests());
        mockMvc.perform(get("/api/reviews/" + ID).with(client)).andExpect(status().isTooManyRequests());
    }
}
