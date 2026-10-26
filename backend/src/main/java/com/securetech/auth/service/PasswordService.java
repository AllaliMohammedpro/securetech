package com.securetech.auth.service;

import com.securetech.exception.BusinessRuleException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

/**
 * Service de gestion des mots de passe.
 * Règles d'or AppSec :
 * 1. BCrypt avec facteur de coût paramétrable (>= 12).
 * 2. Politique stricte : min 12, max 64 (anti-DoS BCrypt).
 * 3. Hachage factice (Dummy Verification) à temps constant pour éradiquer l'énumération par timing attack.
 * 4. Validation ReDoS-safe linéaire (immunité totale aux attaques par expression régulière).
 */
@Service
public class PasswordService {

    // Hash BCrypt pré-calculé (coût 12) utilisé pour égaliser le temps de réponse en cas d'email inexistant
    private static final String DUMMY_HASH = "$2a$12$e8kP0bC7rJ4U1A4tE7m7heqA.P2mD1Q/WvS4u3R2Z.c1A6u4B8KqW";

    private final PasswordEncoder passwordEncoder;

    public PasswordService(@Value("${securetech.security.bcrypt.cost:12}") int bcryptCost) {
        this.passwordEncoder = new BCryptPasswordEncoder(Math.max(bcryptCost, 12));
    }

    public String hashPassword(String rawPassword) {
        validatePasswordPolicy(rawPassword);
        return passwordEncoder.encode(rawPassword);
    }

    public boolean verifyPassword(String rawPassword, String hashedPassword) {
        if (rawPassword == null || hashedPassword == null) {
            return false;
        }
        return passwordEncoder.matches(rawPassword, hashedPassword);
    }

    /**
     * Anti-Timing Attack / Anti-User Enumeration :
     * Exécute une vérification BCrypt complète contre un faux hash lorsque l'utilisateur est introuvable.
     * Garantit que le temps de traitement est rigoureusement identique, qu'un email existe ou non.
     */
    public void performDummyVerification(String rawPassword) {
        passwordEncoder.matches(rawPassword != null ? rawPassword : "dummyPassword123!", DUMMY_HASH);
    }

    public void validatePasswordPolicy(String password) {
        if (password == null || password.length() < 12) {
            throw new BusinessRuleException("Le mot de passe doit comporter au moins 12 caractères.");
        }
        if (password.length() > 64) {
            throw new BusinessRuleException("Le mot de passe ne doit pas dépasser 64 caractères (protection anti-DoS).");
        }

        boolean hasUpper = false;
        boolean hasLower = false;
        boolean hasDigit = false;
        boolean hasSpecial = false;

        for (char c : password.toCharArray()) {
            if (Character.isUpperCase(c)) {
                hasUpper = true;
            } else if (Character.isLowerCase(c)) {
                hasLower = true;
            } else if (Character.isDigit(c)) {
                hasDigit = true;
            } else {
                hasSpecial = true;
            }
        }

        if (!hasUpper || !hasLower || !hasDigit || !hasSpecial) {
            throw new BusinessRuleException("Le mot de passe doit comporter au moins une majuscule, une minuscule, un chiffre et un symbole.");
        }
    }
}
