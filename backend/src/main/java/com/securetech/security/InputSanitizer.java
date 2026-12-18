package com.securetech.security;

import java.util.regex.Pattern;

/**
 * Nettoyage des textes saisis par les utilisateurs (OWASP A05 Injection / XSS stocké).
 * Défense en profondeur : le texte est nettoyé avant stockage, puis échappé à l'affichage par React.
 */
public final class InputSanitizer {

    private static final Pattern HTML_TAG = Pattern.compile("<[^>]*>");
    private static final Pattern CONTROL_CHARS = Pattern.compile("[\\p{Cntrl}&&[^\\n\\t]]");
    private static final Pattern DANGEROUS_CHARS = Pattern.compile("[<>]");

    private InputSanitizer() {
    }

    /**
     * Supprime les balises HTML, les caractères de contrôle et les chevrons restants.
     */
    public static String sanitize(String input) {
        if (input == null) {
            return null;
        }
        String cleaned = HTML_TAG.matcher(input).replaceAll("");
        cleaned = CONTROL_CHARS.matcher(cleaned).replaceAll("");
        cleaned = DANGEROUS_CHARS.matcher(cleaned).replaceAll("");
        return cleaned.trim();
    }
}
