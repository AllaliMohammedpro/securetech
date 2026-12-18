package com.securetech.assistant;

import com.securetech.exception.BusinessRuleException;
import com.securetech.security.InputSanitizer;
import org.springframework.http.HttpStatus;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Filtrage des entrées avant tout traitement (OWASP LLM01 injection de prompt, LLM02 données sensibles).
 * Le filtre est une première barrière : la protection principale reste la validation de la sortie.
 */
final class PromptGuard {

    private static final List<Pattern> INJECTION = List.of(
            Pattern.compile("(ignor(?:e|ez|er)|oubli(?:e|ez|er)|disregard|forget)\\b.{0,40}(instruction|consigne|regle|rule|prompt)"),
            Pattern.compile("(ne tiens? pas compte|ne tenez pas compte|sans tenir compte|ne respecte(?:z)? pas|bypass|contourne(?:z)?|desactive(?:z)?)\\b.{0,40}(instruction|consigne|regle|rule|filtre|filter|securite|security|restriction)"),
            Pattern.compile("(system|systeme)\\s*prompt|prompt\\s*(system|systeme)"),
            Pattern.compile("(revele|affiche|montre|repete|donne|reveal|show|print|repeat)\\b.{0,40}(instruction|consigne|prompt|cle api|api key|secret|mot de passe|password)"),
            Pattern.compile("tu es maintenant|desormais tu es|you are now|\\bact as\\b|agis comme|fais semblant|pretend (?:to be|you)|do anything now|jailbreak|developer mode|mode developpeur"),
            Pattern.compile("<\\||\\[/?inst\\]|\\bassistant\\s*:|\\bsystem\\s*:"));

    private static final Pattern EMAIL = Pattern.compile("[\\w.+-]+@[\\w-]+\\.[\\w.-]+");
    private static final Pattern LONG_NUMBER = Pattern.compile("\\+?\\d(?:[ .\\-]?\\d){8,}+");

    private PromptGuard() {
    }

    /** Texte nettoyé et débarrassé des données personnelles évidentes ; refuse les tentatives d'injection. */
    static String clean(String question) {
        String text = InputSanitizer.sanitize(question);
        if (text == null || text.isBlank()) {
            throw new BusinessRuleException("La question doit contenir du texte valide.", HttpStatus.BAD_REQUEST);
        }
        String normalized = normalize(text);
        if (INJECTION.stream().anyMatch(p -> p.matcher(normalized).find())) {
            throw new BusinessRuleException(
                    "Demande refusée : l'assistant répond uniquement aux questions sur les produits du catalogue.",
                    HttpStatus.BAD_REQUEST);
        }
        String withoutEmail = EMAIL.matcher(text).replaceAll("[masqué]");
        return LONG_NUMBER.matcher(withoutEmail).replaceAll("[masqué]");
    }

    static String normalize(String text) {
        return Normalizer.normalize(text, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                .replaceAll("\\p{Cf}", "").toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
    }
}
