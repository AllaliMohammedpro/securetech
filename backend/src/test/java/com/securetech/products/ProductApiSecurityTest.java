package com.securetech.products;

import com.securetech.security.JwtService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Tests d'intégration de sécurité de l'API catalogue (OWASP API Top 10 : BFLA, validation, exposition de données).
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ProductApiSecurityTest {

    private static final String VALID_BODY = """
            {"name":"Laptop Pro","description":"Ordinateur portable","category":"Laptops",
             "brand":"Dell","price":999.99,"stock":10,"imageUrl":""}""";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private com.securetech.categories.repository.FirestoreCategoryRepository categories;

    @org.junit.jupiter.api.BeforeEach
    void seedCategories() {
        for (String name : new String[] {"Audio", "Laptops"}) {
            com.securetech.categories.model.CategoryDocument c = new com.securetech.categories.model.CategoryDocument();
            c.setId(java.util.UUID.randomUUID().toString());
            c.setName(name);
            c.setNameLower(name.toLowerCase(java.util.Locale.ROOT));
            categories.save(c);
        }
    }

    private String token(String role) {
        return jwtService.generateAccessToken("user-" + role, role + "@securetech.local", role);
    }

    @Test
    @DisplayName("[SEC-P2-20] La consultation du catalogue est publique")
    void listIsPublic() throws Exception {
        mockMvc.perform(get("/api/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.products").isArray());
    }

    @Test
    @DisplayName("[SEC-P2-21] Création de produit sans token : 401")
    void createWithoutTokenIs401() throws Exception {
        mockMvc.perform(post("/api/admin/products").contentType(MediaType.APPLICATION_JSON).content(VALID_BODY))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("[SEC-P2-22] BFLA : un CLIENT ne peut ni créer, ni modifier, ni supprimer un produit (403)")
    void clientCannotWrite() throws Exception {
        String client = token("ROLE_CLIENT");
        String id = "11111111-1111-1111-1111-111111111111";
        mockMvc.perform(post("/api/admin/products").header("Authorization", "Bearer " + client)
                        .contentType(MediaType.APPLICATION_JSON).content(VALID_BODY))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/admin/products/" + id).header("Authorization", "Bearer " + client)
                        .contentType(MediaType.APPLICATION_JSON).content(VALID_BODY))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/admin/products/" + id).header("Authorization", "Bearer " + client))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("[SEC-P2-23] L'écriture sur /api/products reste interdite sans authentification")
    void writeOnPublicPathIsNotPermitted() throws Exception {
        mockMvc.perform(post("/api/products").contentType(MediaType.APPLICATION_JSON).content(VALID_BODY))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("[SEC-P2-24] Un ADMIN crée un produit : le HTML injecté est supprimé de la réponse")
    void adminCreateSanitizesXss() throws Exception {
        String body = """
                {"name":"Casque <script>alert(1)</script>","description":"Audio <img src=x onerror=alert(1)>",
                 "category":"Audio","brand":"Sony","price":59.90,"stock":3,"imageUrl":""}""";
        mockMvc.perform(post("/api/admin/products").header("Authorization", "Bearer " + token("ROLE_ADMIN"))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name", not(containsString("<"))))
                .andExpect(jsonPath("$.description", not(containsString("<"))))
                .andExpect(jsonPath("$.price").value(59.90));
    }

    @Test
    @DisplayName("[SEC-P2-25] Validation : prix négatif, stock négatif et URL non https rejetés (400)")
    void invalidInputsRejected() throws Exception {
        String admin = token("ROLE_ADMIN");
        String[] bodies = {
                """
                {"name":"A","description":"B","category":"C","brand":"D","price":-5,"stock":1,"imageUrl":""}""",
                """
                {"name":"A","description":"B","category":"C","brand":"D","price":5,"stock":-1,"imageUrl":""}""",
                """
                {"name":"A","description":"B","category":"C","brand":"D","price":5,"stock":1,"imageUrl":"javascript:alert(1)"}""",
                """
                {"name":"","description":"B","category":"C","brand":"D","price":5,"stock":1,"imageUrl":""}"""
        };
        for (String body : bodies) {
            mockMvc.perform(post("/api/admin/products").header("Authorization", "Bearer " + admin)
                            .contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest());
        }
    }

    @Test
    @DisplayName("[SEC-P2-26] Recherche avec payload d'injection : jamais d'erreur 500 ni de fuite")
    void searchInjectionPayloadIsHarmless() throws Exception {
        mockMvc.perform(get("/api/products").param("q", "' OR 1=1 --<script>"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/products").param("category", "x' OR '1'='1"))
                .andExpect(status().isBadRequest())
                .andExpect(content().string(not(containsString("Exception"))));
    }

    @Test
    @DisplayName("[SEC-P2-27] Identifiant malformé : 404 propre")
    void malformedIdIs404() throws Exception {
        mockMvc.perform(get("/api/products/..%2Fusers%2Fadmin"))
                .andExpect(status().is4xxClientError());
        mockMvc.perform(get("/api/products/not-a-uuid"))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("[SEC-P2-28] Création avec une catégorie inexistante : 400")
    void unknownCategoryRejected() throws Exception {
        String body = """
                {"name":"Objet","description":"Description","category":"Inexistante",
                 "brand":"Dell","price":10.00,"stock":1,"imageUrl":""}""";
        mockMvc.perform(post("/api/admin/products").header("Authorization", "Bearer " + token("ROLE_ADMIN"))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest());
    }
}
