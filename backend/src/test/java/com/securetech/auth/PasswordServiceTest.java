package com.securetech.auth;

import com.securetech.auth.service.PasswordService;
import com.securetech.exception.BusinessRuleException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PasswordServiceTest {

    private PasswordService passwordService;

    @BeforeEach
    void setUp() {
        passwordService = new PasswordService(12);
    }

    @Test
    @DisplayName("[SEC-010] Hachage et vérification valide avec BCrypt (cost >= 12)")
    void testValidPasswordHashingAndVerification() {
        String rawPassword = "StrongPassword123!Secure";
        String hash = passwordService.hashPassword(rawPassword);

        assertTrue(hash.startsWith("$2a$12$") || hash.startsWith("$2b$12$"));
        assertTrue(passwordService.verifyPassword(rawPassword, hash));
        assertFalse(passwordService.verifyPassword("WrongPassword123!", hash));
    }

    @Test
    @DisplayName("[SEC-010] Rejet des mots de passe trop courts (< 12 caractères)")
    void testShortPasswordRejected() {
        assertThrows(BusinessRuleException.class, () -> passwordService.validatePasswordPolicy("Short1!"));
    }

    @Test
    @DisplayName("[SEC-010] Protection Anti-DoS CPU : Rejet des mots de passe démesurés (> 64 caractères)")
    void testLongPasswordRejected() {
        String longPassword = "A".repeat(65) + "1!a";
        assertThrows(BusinessRuleException.class, () -> passwordService.validatePasswordPolicy(longPassword));
    }

    @Test
    @DisplayName("[SEC-010] Rejet en l'absence de complexité (minuscule, majuscule, chiffre ou symbole)")
    void testMissingComplexityRejected() {
        assertThrows(BusinessRuleException.class, () -> passwordService.validatePasswordPolicy("alllowercasepassword123!"));
        assertThrows(BusinessRuleException.class, () -> passwordService.validatePasswordPolicy("ALLUPPERCASEPASSWORD123!"));
        assertThrows(BusinessRuleException.class, () -> passwordService.validatePasswordPolicy("NoSpecialCharacter123456"));
        assertThrows(BusinessRuleException.class, () -> passwordService.validatePasswordPolicy("NoDigitPasswordHere!@#$"));
    }

    @Test
    @DisplayName("[SEC-014] Exécution du calcul factice à temps constant sans exception")
    void testDummyVerificationExecutesCleanly() {
        assertDoesNotThrow(() -> passwordService.performDummyVerification("SomeAttemptedPassword123!"));
    }
}
