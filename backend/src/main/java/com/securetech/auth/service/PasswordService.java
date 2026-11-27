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

    private final PasswordEncoder passwordEncoder;
    private final String dummyHash;

    public PasswordService(@Value("${securetech.security.bcrypt.cost:12}") int bcryptCost) {
        this.passwordEncoder = new BCryptPasswordEncoder(Math.max(bcryptCost, 12));
        // Hash factice généré dynamiquement à l'initialisation sans secret statique en dur
        this.dummyHash = this.passwordEncoder.encode(java.util.UUID.randomUUID().toString());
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
     * Exécute une vérification BCrypt complète contre un hash factice dynamique lorsque l'utilisateur est introuvable.
     * Garantit que le temps de traitement est rigoureusement identique, qu'un email existe ou non.
     */
    public void performDummyVerification(String rawPassword) {
        String candidate = (rawPassword != null && !rawPassword.isBlank()) ? rawPassword : "dummy-verification-candidate";
        passwordEncoder.matches(candidate, this.dummyHash);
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
