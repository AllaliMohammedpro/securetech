package com.securetech.exception;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.notNullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@org.springframework.context.annotation.Import(GlobalExceptionHandlerTest.TestExceptionController.class)
class GlobalExceptionHandlerTest {

    @Autowired
    private MockMvc mockMvc;

    @RestController
    @RequestMapping("/api/public/test-exceptions")
    static class TestExceptionController {

        @GetMapping("/app-exception")
        public void throwAppException() {
            throw new ResourceNotFoundException("Produit", "12345");
        }

        @GetMapping("/internal-error")
        public void throwInternalError() {
            throw new RuntimeException("Database connection timeout or internal driver failure");
        }
    }

    @Test
    @DisplayName("[SEC-006] Preuve Fail-Closed : Erreur métier retourne un statut approprié sans stack trace")
    void testAppExceptionReturnsCleanJson() throws Exception {
        mockMvc.perform(get("/api/public/test-exceptions/app-exception")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.error").value("Not Found"))
                .andExpect(jsonPath("$.message").value(containsString("La ressource 'Produit' identifiée par '12345' est introuvable.")))
                .andExpect(jsonPath("$.correlationId", notNullValue()));
    }

    @Test
    @DisplayName("[SEC-006] Preuve Zéro Information Disclosure : Exception interne renvoie un 500 générique SANS stack trace ni détail technique")
    void testInternalErrorHidesStackTrace() throws Exception {
        mockMvc.perform(get("/api/public/test-exceptions/internal-error")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.status").value(500))
                .andExpect(jsonPath("$.error").value("Internal Server Error"))
                .andExpect(jsonPath("$.message").value("Une erreur technique est survenue. Veuillez contacter le support en indiquant l'identifiant de corrélation."))
                .andExpect(jsonPath("$.message", not(containsString("Database connection timeout"))))
                .andExpect(jsonPath("$.correlationId", notNullValue()));
    }
}
