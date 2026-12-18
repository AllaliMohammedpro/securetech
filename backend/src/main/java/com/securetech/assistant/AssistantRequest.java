package com.securetech.assistant;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Question de l'utilisateur : un seul champ borné (pas de mass assignment, consommation limitée). */
public record AssistantRequest(
        @NotBlank(message = "La question est obligatoire.")
        @Size(max = 300, message = "La question ne doit pas dépasser 300 caractères.")
        String question
) {}
