package com.securetech.auth.repository;

import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QuerySnapshot;
import com.securetech.auth.model.EmailVerificationTokenDocument;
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
import java.util.concurrent.ExecutionException;

/**
 * Couche d'accès Firestore pour les jetons de vérification d'adresse email.
 * Garanties AppSec :
 * - Stockage sécurisé sous forme de hash SHA-256 (zéro stockage en clair)
 * - Expiration configurable
 * - Révocation à usage unique
 */
@Repository
public class FirestoreEmailVerificationTokenRepository {

    private static final Logger log = LoggerFactory.getLogger(FirestoreEmailVerificationTokenRepository.class);
    private static final String EMAIL_VERIFICATION_TOKENS_COLLECTION = "email_verification_tokens";

    private final Firestore firestore;

    public FirestoreEmailVerificationTokenRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    public void save(EmailVerificationTokenDocument tokenDocument) {
        try {
            firestore.collection(EMAIL_VERIFICATION_TOKENS_COLLECTION)
                    .document(tokenDocument.getId())
                    .set(tokenDocument)
                    .get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Interruption lors de l'enregistrement du jeton de vérification.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (ExecutionException e) {
            log.error("[AppSec] Erreur Firestore save email verification token : {}", e.getMessage());
            throw new AppException("Erreur technique lors de l'enregistrement du jeton.", HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    public Optional<EmailVerificationTokenDocument> findByTokenHash(String tokenHash) {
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
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Interruption lors de la recherche du jeton.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (ExecutionException e) {
            log.error("[AppSec] Erreur Firestore findByTokenHash : {}", e.getMessage());
            throw new AppException("Erreur technique lors de la vérification du jeton.", HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    public void markAsUsed(String tokenId) {
        DocumentReference tokenRef = firestore.collection(EMAIL_VERIFICATION_TOKENS_COLLECTION).document(tokenId);
        try {
            firestore.runTransaction(transaction -> {
                DocumentSnapshot snapshot = transaction.get(tokenRef).get();
                if (snapshot.exists()) {
                    EmailVerificationTokenDocument doc = snapshot.toObject(EmailVerificationTokenDocument.class);
                    if (doc != null) {
                        doc.setUsed(true);
                        transaction.set(tokenRef, doc);
                    }
                }
                return null;
            }).get();
        } catch (Exception e) {
            log.error("[AppSec] Erreur lors de l'invalidation du token de vérification : {}", e.getMessage());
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
