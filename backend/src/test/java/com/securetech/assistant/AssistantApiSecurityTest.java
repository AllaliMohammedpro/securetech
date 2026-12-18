package com.securetech.assistant;

import com.securetech.security.JwtService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Aucune clé : les tests n'appellent jamais le fournisseur IA. */
@SpringBootTest(properties = {"securetech.assistant.gemini-api-key=", "securetech.assistant.user-capacity=3"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AssistantApiSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    private MockHttpServletRequestBuilder ask(String user, String body) {
        return post("/api/assistant/recommend")
                .header("Authorization", "Bearer " + jwtService.generateAccessToken(user, user + "@securetech.local", "ROLE_CLIENT"))
                .contentType(MediaType.APPLICATION_JSON).content(body);
    }

    @Test
    @DisplayName("[LLM10] Sans authentification : 401")
    void anonymousIsRejected() throws Exception {
        mockMvc.perform(post("/api/assistant/recommend").contentType(MediaType.APPLICATION_JSON)
                .content("{\"question\":\"un téléphone\"}")).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("[LLM06] Le point d'accès n'accepte que POST : aucune autre méthode (lecture, écriture, suppression)")
    void onlyPostIsAccepted() throws Exception {
        String token = "Bearer " + jwtService.generateAccessToken("assistant-d", "assistant-d@securetech.local", "ROLE_CLIENT");
        for (var request : new MockHttpServletRequestBuilder[] {
                org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/assistant/recommend"),
                org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/api/assistant/recommend"),
                org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch("/api/assistant/recommend"),
                org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete("/api/assistant/recommend")}) {
            mockMvc.perform(request.header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"question\":\"un téléphone\"}")).andExpect(status().is4xxClientError());
        }
    }

    @Test
    @DisplayName("[LLM10] Question trop longue ou vide : 400")
    void invalidQuestionIsRejected() throws Exception {
        mockMvc.perform(ask("assistant-a", "{\"question\":\"" + "a".repeat(301) + "\"}")).andExpect(status().isBadRequest());
        mockMvc.perform(ask("assistant-a", "{\"question\":\"  \"}")).andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("[LLM10] Quota par utilisateur : 429 au-delà, sans bloquer les autres")
    void quotaPerUser() throws Exception {
        String body = "{\"question\":\"un téléphone\"}";
        for (int i = 0; i < 3; i++) {
            mockMvc.perform(ask("assistant-b", body)).andExpect(status().isOk());
        }
        mockMvc.perform(ask("assistant-b", body)).andExpect(status().isTooManyRequests());
        mockMvc.perform(ask("assistant-c", body)).andExpect(status().isOk());
    }
}
