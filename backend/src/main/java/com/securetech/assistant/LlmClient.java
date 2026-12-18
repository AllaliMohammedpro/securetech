package com.securetech.assistant;

import java.util.Optional;

/** Accès à un modèle de langage. Aucun outil ni droit d'action n'est fourni au modèle (OWASP LLM06). */
public interface LlmClient {

    boolean isEnabled();

    /** Texte brut renvoyé par le modèle, ou vide en cas d'indisponibilité. */
    Optional<String> generate(String systemInstruction, String userData);
}
