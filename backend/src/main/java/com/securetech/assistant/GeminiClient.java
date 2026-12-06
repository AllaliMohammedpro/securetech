package com.securetech.assistant;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Client REST Gemini (generateContent) sans dépendance supplémentaire.
 * La clé vient de l'environnement, est envoyée dans un en-tête (jamais dans l'URL) et n'est jamais journalisée.
 * Sans clé, l'assistant fonctionne en mode local.
 */
@Component
public class GeminiClient implements LlmClient {

    private static final Logger log = LoggerFactory.getLogger(GeminiClient.class);
    private static final Pattern MODEL_NAME = Pattern.compile("^[a-z0-9.\\-]{3,60}$");
    private static final String BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models/";
    private static final Duration TIMEOUT = Duration.ofSeconds(15);

    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final String apiKey;
    private final String model;

    public GeminiClient(@Value("${securetech.assistant.gemini-api-key:}") String apiKey,
                        @Value("${securetech.assistant.gemini-model:gemini-3.5-flash-lite}") String model) {
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.model = model;
    }

    @Override
    public boolean isEnabled() {
        return !apiKey.isEmpty() && MODEL_NAME.matcher(model).matches();
    }

    @Override
    public Optional<String> generate(String systemInstruction, String userData) {
        if (!isEnabled()) {
            return Optional.empty();
        }
        try {
            Map<String, Object> body = Map.of(
                    "system_instruction", Map.of("parts", List.of(Map.of("text", systemInstruction))),
                    "contents", List.of(Map.of("role", "user", "parts", List.of(Map.of("text", userData)))),
                    "generationConfig", Map.of(
                            "responseMimeType", "application/json",
                            "responseSchema", Map.of(
                                    "type", "OBJECT",
                                    "properties", Map.of(
                                            "answer", Map.of("type", "STRING"),
                                            "productIds", Map.of("type", "ARRAY", "items", Map.of("type", "STRING"))),
                                    "required", List.of("answer", "productIds")),
                            "maxOutputTokens", 2048));
            HttpRequest request = HttpRequest.newBuilder(URI.create(BASE_URL + model + ":generateContent"))
                    .timeout(TIMEOUT)
                    .header("Content-Type", "application/json")
                    .header("x-goog-api-key", apiKey)
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
                    .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                log.warn("[AppSec] Assistant : le fournisseur IA a répondu {}", response.statusCode());
                return Optional.empty();
            }
            JsonNode text = mapper.readTree(response.body()).path("candidates").path(0)
                    .path("content").path("parts").path(0).path("text");
            return text.isTextual() ? Optional.of(text.asText()) : Optional.empty();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Optional.empty();
        } catch (IOException e) {
            log.warn("[AppSec] Assistant : fournisseur IA injoignable ({})", e.getClass().getSimpleName());
            return Optional.empty();
        }
    }
}
