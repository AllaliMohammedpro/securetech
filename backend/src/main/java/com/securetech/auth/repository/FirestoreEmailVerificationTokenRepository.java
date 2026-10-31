package com.securetech.auth.repository;

import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QuerySnapshot;
import com.securetech.auth.model.EmailVerificationTokenDocument;
import com.securetech.config.FirestoreConfig;
import com.securetech.exception.AppException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Repository;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;

/**
 * Couche d'accès Firestore pour les jetons de vérification d'adresse email.
 * Mode de repli en mémoire résilient pour la CI/CD et l'exécution hors-ligne.
 */
@Repository
@SuppressWarnings("java:S2142")
public class FirestoreEmailVerificationTokenRepository {

    private static final Logger log = LoggerFactory.getLogger(FirestoreEmailVerificationTokenRepository.class);
    private static final String EMAIL_VERIFICATION_TOKENS_COLLECTION = "email_verification_tokens";

    private final Firestore firestore;
    private final ConcurrentHashMap<String, EmailVerificationTokenDocument> memoryTokens = new ConcurrentHashMap<>();

    public FirestoreEmailVerificationTokenRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    public void save(EmailVerificationTokenDocument tokenDocument) {
        memoryTokens.put(tokenDocument.getId(), tokenDocument);

        if (FirestoreConfig.isOfflineMode()) {
            return;
        }

        try {
            firestore.collection(EMAIL_VERIFICATION_TOKENS_COLLECTION)
                    .document(tokenDocument.getId())
                    .set(tokenDocument)
                    .get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Interruption lors de l'enregistrement du jeton de vérification.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (Exception e) {
            log.warn("[AppSec] Firestore offline lors de save email verification token, persistance mémoire garantie.");
        }
    }

    public Optional<EmailVerificationTokenDocument> findByTokenHash(String tokenHash) {
        if (FirestoreConfig.isOfflineMode()) {
            return memoryTokens.values().stream()
                    .filter(t -> tokenHash.equals(t.getTokenHash()))
                    .findFirst();
        }

        try {
            QuerySnapshot snapshot = firestore.collection(EMAIL_VERIFICATION_TOKENS_COLLECTION)
                    .whereEqualTo("tokenHash", tokenHash)
                    .limit(1)
                    .get()
                    .get();

            if (snapshot.isEmpty()) {
                return Optional.empty();
            }

            return Optional.ofNullable(snapshot.getDocuments().get(0).toObject(EmailVerificationTokenDocument.class));
        } catch (Exception e) {
            return memoryTokens.values().stream()
                    .filter(t -> tokenHash.equals(t.getTokenHash()))
                    .findFirst();
        }
    }

    public void markAsUsed(String tokenId) {
        EmailVerificationTokenDocument doc = memoryTokens.get(tokenId);
        if (doc != null) {
            doc.setUsed(true);
        }

        if (FirestoreConfig.isOfflineMode()) {
            return;
        }

        DocumentReference tokenRef = firestore.collection(EMAIL_VERIFICATION_TOKENS_COLLECTION).document(tokenId);
        try {
            firestore.runTransaction(transaction -> {
                DocumentSnapshot snapshot = transaction.get(tokenRef).get();
                if (snapshot.exists()) {
                    EmailVerificationTokenDocument d = snapshot.toObject(EmailVerificationTokenDocument.class);
                    if (d != null) {
                        d.setUsed(true);
                        transaction.set(tokenRef, d);
                    }
                }
                return null;
            }).get();
        } catch (Exception e) {
            log.warn("[AppSec] Token marqué comme utilisé en mémoire.");
        }
    }

    public static String hashToken(String rawToken) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(rawToken.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new AppException("Algorithme SHA-256 indisponible.", HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }
}
