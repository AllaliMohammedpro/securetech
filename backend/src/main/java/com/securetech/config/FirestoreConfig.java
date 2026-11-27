package com.securetech.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.auth.oauth2.AccessToken;
import com.google.auth.oauth2.GoogleCredentials;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.FirestoreOptions;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;

/**
 * Configuration AppSec pour Google Cloud Firestore.
 * - Mode Émulateur en DEV et TEST (séparation étanche, zéro coût, test des règles).
 * - Mode Compte de Service (Service Account) en PROD via variable d'environnement GOOGLE_APPLICATION_CREDENTIALS ou fichier clé local.
 * - Mode Hors-Ligne Résilient : En environnement CI/CD ou lorsque Firestore est hors-ligne,
 *   garantit l'instanciation propre du client sans fuite de secrets ni plantage du contexte.
 */
@Configuration
public class FirestoreConfig {

    private static final Logger log = LoggerFactory.getLogger(FirestoreConfig.class);

    private static volatile boolean offlineMode = false;

    @Value("${firebase.project-id:securitetech}")
    private String projectId;

    @Value("${firebase.emulator-host:}")
    private String emulatorHost;

    @Value("${firebase.credentials-path:}")
    private String credentialsPath;

    public static boolean isOfflineMode() {
        return offlineMode;
    }

    public static void setOfflineMode(boolean offline) {
        offlineMode = offline;
    }

    @Bean(destroyMethod = "close")
    public Firestore firestore() throws IOException {
        FirestoreOptions.Builder optionsBuilder = FirestoreOptions.newBuilder()
                .setProjectId(projectId);

        // 1. Priorité Émulateur (Dev / Test local)
        if (emulatorHost != null && !emulatorHost.trim().isEmpty()) {
            String host = emulatorHost.trim();
            if (isHostReachable(host)) {
                log.info("[AppSec] Connexion Firestore configurée sur l'ÉMULATEUR LOCAL avec privilèges Admin/Owner : {}", host);
                GoogleCredentials emulatorCredentials = GoogleCredentials.create(
                        new AccessToken("owner", Date.from(Instant.now().plus(365, ChronoUnit.DAYS)))
                );
                optionsBuilder.setEmulatorHost(host)
                        .setCredentials(emulatorCredentials);
                offlineMode = false;
                return optionsBuilder.build().getService();
            } else {
                log.warn("[AppSec] Émulateur Firestore introuvable ou non démarré sur {} : activation du mode hors-ligne résilient pour la CI/CD.", host);
                offlineMode = true;
                GoogleCredentials offlineCredentials = GoogleCredentials.create(
                        new AccessToken("ci-offline-owner", Date.from(Instant.now().plus(365, ChronoUnit.DAYS)))
                );
                optionsBuilder.setCredentials(offlineCredentials);
                return optionsBuilder.build().getService();
            }
        }

        // 2. Mode Compte de Service (Service Account) explicite ou détection automatique de la clé
        File saFile = null;
        if (credentialsPath != null && !credentialsPath.trim().isEmpty()) {
            saFile = new File(credentialsPath.trim());
        }
        if (saFile == null || !saFile.exists()) {
            File localSa = new File("firebase-service-account.json");
            File parentSa = new File("../firebase-service-account.json");
            if (localSa.exists()) {
                saFile = localSa;
            } else if (parentSa.exists()) {
                saFile = parentSa;
            }
        }

        if (saFile != null && saFile.exists()) {
            log.info("[AppSec] Connexion Cloud Firestore avec Compte de Service : {}", saFile.getAbsolutePath());
            try (FileInputStream serviceAccountStream = new FileInputStream(saFile)) {
                optionsBuilder.setCredentials(GoogleCredentials.fromStream(serviceAccountStream));
            }
            offlineMode = false;
            return optionsBuilder.build().getService();
        }

        // 3. Fallback standard Application Default Credentials (GCP Cloud Run / IAM Workload Identity)
        log.info("[AppSec] Connexion Firestore via Google Application Default Credentials (ADC)");
        try {
            optionsBuilder.setCredentials(GoogleCredentials.getApplicationDefault());
            offlineMode = false;
        } catch (Exception e) {
            log.warn("[AppSec] Aucune information d'identification GCP (ADC) détectée : bascule en mode résilient hors-ligne pour la CI/CD.");
            offlineMode = true;
            GoogleCredentials offlineCredentials = GoogleCredentials.create(
                    new AccessToken("ci-offline-token", Date.from(Instant.now().plus(365, ChronoUnit.DAYS)))
            );
            optionsBuilder.setCredentials(offlineCredentials);
        }
        return optionsBuilder.build().getService();
    }

    private boolean isHostReachable(String hostAndPort) {
        try {
            String[] parts = hostAndPort.split(":");
            String host = parts[0];
            int port = Integer.parseInt(parts[1]);
            try (Socket socket = new Socket()) {
                socket.connect(new InetSocketAddress(host, port), 250);
                return true;
            }
        } catch (Exception e) {
            return false;
        }
    }

    @Bean
    public ObjectMapper objectMapper() {
        return new ObjectMapper();
    }
}
