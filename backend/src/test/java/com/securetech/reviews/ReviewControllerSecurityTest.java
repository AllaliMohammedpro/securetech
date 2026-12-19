package com.securetech.reviews;

import com.securetech.security.JwtService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * S2.7 (identifiants contrôlés) et limitation de débit des écritures d'avis.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ReviewControllerSecurityTest {

    private static final String BODY = "{\"rating\":5,\"comment\":\"ok\"}";
    private static final String PRODUCT_ID = "11111111-1111-1111-1111-111111111111";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @Test
    @DisplayName("[SEC-P2-70] Un identifiant produit qui n'est pas un UUID est refusé (404) avant tout accès base")
    void nonUuidProductIdIs404() throws Exception {
        String token = jwtService.generateAccessToken("user-uuid", "uuid@securetech.local", "ROLE_CLIENT");
        mockMvc.perform(get("/api/reviews/not-a-uuid")).andExpect(status().isNotFound());
        mockMvc.perform(post("/api/reviews/..%2Fusers").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(BODY)).andExpect(status().is4xxClientError());
        mockMvc.perform(delete("/api/reviews/not-a-uuid").header("Authorization", "Bearer " + token))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("[SEC-P2-71] Les écritures d'avis sont limitées par utilisateur (429 après 5 tentatives)")
    void reviewWritesAreRateLimited() throws Exception {
        String token = jwtService.generateAccessToken("user-rate", "rate@securetech.local", "ROLE_CLIENT");
        for (int i = 0; i < 5; i++) {
            int status = mockMvc.perform(post("/api/reviews/" + PRODUCT_ID).header("Authorization", "Bearer " + token)
                    .contentType(MediaType.APPLICATION_JSON).content(BODY)).andReturn().getResponse().getStatus();
            assertNotEquals(429, status, "tentative " + (i + 1) + " ne doit pas être limitée");
        }
        mockMvc.perform(post("/api/reviews/" + PRODUCT_ID).header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isTooManyRequests());
        // un autre utilisateur n'est pas affecté
        String other = jwtService.generateAccessToken("user-other", "other@securetech.local", "ROLE_CLIENT");
        int otherStatus = mockMvc.perform(post("/api/reviews/" + PRODUCT_ID).header("Authorization", "Bearer " + other)
                .contentType(MediaType.APPLICATION_JSON).content(BODY)).andReturn().getResponse().getStatus();
        assertNotEquals(429, otherStatus);
    }

    @Test
    @DisplayName("[SEC-P2-72] La liste des marques est publique")
    void brandsArePublic() throws Exception {
        mockMvc.perform(get("/api/products/brands")).andExpect(status().isOk());
    }
}
