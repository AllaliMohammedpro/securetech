package com.securetech.auth.service;

import com.google.cloud.Timestamp;
import com.securetech.auth.model.UserDocument;
import com.securetech.auth.repository.FirestoreUserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

import java.util.UUID;

/**
 * Initialiseur du premier compte Administrateur au démarrage du système.
 * Règle d'or AppSec :
 * AUCUN compte administrateur par défaut codé en dur dans le code source.
 * Les identifiants sont extraits exclusivement des variables d'environnement.
 */
@Component
public class InitialAdminInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(InitialAdminInitializer.class);

    private final FirestoreUserRepository userRepository;
    private final PasswordService passwordService;

    @Value("${securetech.security.initial-admin.email:}")
    private String adminEmail;

    @Value("${securetech.security.initial-admin.password:}")
    private String adminPassword;

    @Value("${securetech.security.initial-admin.first-name:SecOps}")
    private String adminFirstName;

    @Value("${securetech.security.initial-admin.last-name:Admin}")
    private String adminLastName;

    public InitialAdminInitializer(FirestoreUserRepository userRepository, PasswordService passwordService) {
        this.userRepository = userRepository;
        this.passwordService = passwordService;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (adminEmail == null || adminEmail.trim().isEmpty() || adminPassword == null || adminPassword.trim().isEmpty()) {
            log.info("[AppSec] Aucune variable INITIAL_ADMIN_EMAIL/PASSWORD fournie, étape d'initialisation admin ignorée.");
            return;
        }

        try {
            boolean adminExists = userRepository.hasAnyAdmin();
            if (adminExists) {
                log.info("[AppSec] Un compte administrateur est déjà présent dans Firestore. Aucune création requise.");
                return;
            }

            String normalizedEmail = adminEmail.trim().toLowerCase();
            log.info("[AppSec INITIALISATION] Création du premier compte administrateur ({}) depuis les variables d'environnement...", normalizedEmail);

            String passwordHash = passwordService.hashPassword(adminPassword);
            String adminId = UUID.randomUUID().toString();
            Timestamp now = Timestamp.now();

            UserDocument adminUser = new UserDocument(
                    adminId,
                    normalizedEmail,
                    passwordHash,
                    adminFirstName.trim(),
                    adminLastName.trim(),
                    "ROLE_ADMIN",
                    "ACTIVE",
                    0,
                    null,
                    1L,
                    now,
                    now,
                    null
            );

            userRepository.createWithEmailReservation(adminUser);
            log.info("[AppSec SUCCÈS] Premier compte administrateur créé avec succès [id={}]", adminId);
        } catch (Exception e) {
            log.warn("[AppSec] Remarque lors de l'initialisation de l'administrateur initial : {}", e.getMessage());
        }
    }
}
