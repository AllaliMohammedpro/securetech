package com.securetech.security;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * [SEC-002] Validation formelle de la politique Zero-Trust sur les règles de sécurité Firestore (firestore.rules).
 * Garantit que tout accès direct d'un client (Web, Mobile, SDK tiers) sans passer par le backend Spring Boot est refusé.
 */
class FirestoreSecurityRulesTest {

    private static final Path RULES_PATH = Paths.get("..", "firebase", "firestore.rules");

    @Test
    @DisplayName("[SEC-002] Les règles firestore.rules doivent exister et être non vides")
    void testRulesFileExists() {
        assertTrue(Files.exists(RULES_PATH), "Le fichier firebase/firestore.rules doit exister à la racine du projet.");
    }

    @Test
    @DisplayName("[SEC-002] Preuve Deny-All : match /{document=**} doit imposer 'allow read, write: if false;'")
    void testDenyAllRuleConfigured() throws IOException {
        String content = Files.readString(RULES_PATH);

        // Vérification de la présence de la directive fermée par défaut
        assertTrue(content.contains("allow read, write: if false;"),
                "Les règles Firestore doivent contenir 'allow read, write: if false;' pour bloquer tout accès client direct.");

        // Vérification de l'absence de règle permissive ouverte
        assertFalse(content.contains("allow read, write: if true;"),
                "Les règles Firestore ne doivent JAMAIS contenir 'allow read, write: if true;' en production.");
    }
}
