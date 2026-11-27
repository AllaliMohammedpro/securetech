package com.securetech.products;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.securetech.products.dto.ProductCreateRequest;
import com.securetech.security.JwtService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Map;

import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ProductControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JwtService jwtService;

    @Test
    @DisplayName("[PROD-001] Doit lister les produits électroniques en accès public")
    void shouldReturnAllProducts() throws Exception {
        mockMvc.perform(get("/api/products")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(greaterThan(0))))
                .andExpect(jsonPath("$[0].name").isNotEmpty())
                .andExpect(jsonPath("$[0].brand").isNotEmpty())
                .andExpect(jsonPath("$[0].price").isNumber());
    }

    @Test
    @DisplayName("[PROD-002] Doit filtrer les produits par catégorie (ex: printers)")
    void shouldFilterByCategory() throws Exception {
        mockMvc.perform(get("/api/products")
                        .param("category", "printers")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(greaterThan(0))))
                .andExpect(jsonPath("$[*].category", everyItem(is("printers"))));
    }

    @Test
    @DisplayName("[PROD-003] Doit retourner les catégories électroniques avec compteurs")
    void shouldReturnCategories() throws Exception {
        mockMvc.perform(get("/api/products/categories")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(4)))
                .andExpect(jsonPath("$[0].id").value("phones"))
                .andExpect(jsonPath("$[1].id").value("computers"))
                .andExpect(jsonPath("$[2].id").value("printers"))
                .andExpect(jsonPath("$[3].id").value("audio"));
    }

    @Test
    @DisplayName("[PROD-004] Doit retourner les produits vedettes du dashboard")
    void shouldReturnFeaturedProducts() throws Exception {
        mockMvc.perform(get("/api/products/featured")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(greaterThan(0))))
                .andExpect(jsonPath("$[*].featured", everyItem(is(true))));
    }

    @Test
    @DisplayName("[PROD-005] Doit retourner les détails d'un produit par ID")
    void shouldReturnProductById() throws Exception {
        mockMvc.perform(get("/api/products/prod-iphone-16-pro-max")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("prod-iphone-16-pro-max"))
                .andExpect(jsonPath("$.brand").value("Apple"))
                .andExpect(jsonPath("$.category").value("phones"));
    }

    @Test
    @DisplayName("[PROD-006] Doit renvoyer 404 pour un produit inexistant")
    void shouldReturnNotFoundForInvalidId() throws Exception {
        mockMvc.perform(get("/api/products/non-existent-product-id")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("[PROD-007] Doit refuser la création sans authentification (401)")
    void shouldRejectUnauthenticatedProductCreation() throws Exception {
        ProductCreateRequest request = new ProductCreateRequest(
                "iPad Pro M4",
                "Apple",
                "tablets",
                "Nouvel iPad Pro ultra fin avec écran OLED Tandem.",
                1219.00,
                1219.00,
                10,
                "https://example.com/ipad.jpg",
                "New",
                true,
                Map.of("Chip", "M4"),
                "2 Ans Garantie Apple"
        );

        mockMvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("[PROD-008] Doit autoriser l'administrateur avec token JWT valide à créer un nouveau produit (201)")
    void shouldAllowAdminProductCreation() throws Exception {
        String adminToken = jwtService.generateAccessToken("admin-test-id", "admin@securetech.local", "ROLE_ADMIN");

        ProductCreateRequest request = new ProductCreateRequest(
                "Brother MFC-L8900CDW",
                "Brother",
                "printers",
                "Imprimante laser couleur professionnelle tout-en-un avec grand écran tactile.",
                629.99,
                699.99,
                12,
                "https://images.unsplash.com/photo-1612815154858-60aa4c59eaa6",
                "Laser Pro",
                false,
                Map.of("Vitesse", "31 ppm", "Réseau", "Gigabit Ethernet, Wi-Fi"),
                "3 Ans Garantie Brother"
        );

        mockMvc.perform(post("/api/products")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Brother MFC-L8900CDW"))
                .andExpect(jsonPath("$.brand").value("Brother"))
                .andExpect(jsonPath("$.category").value("printers"));
    }

    @Test
    @DisplayName("[PROD-009] Doit autoriser l'administrateur avec token JWT valide à supprimer un produit")
    void shouldAllowAdminProductDeletion() throws Exception {
        String adminToken = jwtService.generateAccessToken("admin-test-id", "admin@securetech.local", "ROLE_ADMIN");

        mockMvc.perform(delete("/api/products/prod-sony-wh1000xm5")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());
    }
}
