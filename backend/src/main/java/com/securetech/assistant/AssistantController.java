package com.securetech.assistant;

import com.securetech.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Assistant de recommandation, réservé aux utilisateurs connectés (quota par utilisateur). */
@RestController
@RequestMapping("/api/assistant")
@Tag(name = "Assistant IA", description = "Recommandation de produits à partir du catalogue public")
public class AssistantController {

    private static final Logger log = LoggerFactory.getLogger(AssistantController.class);

    private final AssistantService service;
    private final AssistantRateLimiter rateLimiter;
    private final CurrentUser currentUser;

    public AssistantController(AssistantService service, AssistantRateLimiter rateLimiter, CurrentUser currentUser) {
        this.service = service;
        this.rateLimiter = rateLimiter;
        this.currentUser = currentUser;
    }

    @PostMapping("/recommend")
    @Operation(summary = "Recommander des produits")
    public AssistantResponse recommend(@Valid @RequestBody AssistantRequest request) {
        String userId = currentUser.getId();
        rateLimiter.check(userId);
        AssistantResponse response = service.recommend(request.question());
        // La question n'est jamais journalisée (elle peut contenir des données personnelles).
        log.info("[AppSec] Assistant utilisé par [{}], source {}", userId, response.source());
        return response;
    }
}
