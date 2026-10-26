package com.securetech.auth.repository;

import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QueryDocumentSnapshot;
import com.google.cloud.firestore.QuerySnapshot;
import com.securetech.auth.model.RefreshTokenDocument;
import com.securetech.exception.AppException;
import com.securetech.exception.BusinessRuleException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Repository;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.ExecutionException;

/**
 * Couche d'accès aux Refresh Tokens NoSQL Firestore.
 * Règles d'or AppSec :
 * 1. Tokens stockés UNIQUEMENT sous forme de hash SHA-256 (jamais en clair).
 * 2. Rotation atomique à chaque renouvellement.
 * 3. Détection de réutilisation : Si un token déjà révoqué est présenté,
 *    TOUTE la famille de session (familyId) est invalidée immédiatement (alerte vol de session).
 */
@Repository
public class FirestoreRefreshTokenRepository {

    private static final Logger log = LoggerFactory.getLogger(FirestoreRefreshTokenRepository.class);
    private static final String REFRESH_TOKENS_COLLECTION = "refresh_tokens";

    private final Firestore firestore;

    public FirestoreRefreshTokenRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    public void save(RefreshTokenDocument tokenDocument) {
        try {
            firestore.collection(REFRESH_TOKENS_COLLECTION)
                    .document(tokenDocument.getId())
                    .set(tokenDocument)
                    .get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Interruption lors de la persistance du token.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (ExecutionException e) {
            log.error("[AppSec] Erreur Firestore save token : {}", e.getMessage());
            throw new AppException("Erreur technique lors de l'enregistrement du token.", HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    public Optional<RefreshTokenDocument> findByTokenHash(String tokenHash) {
        try {
            QuerySnapshot snapshot = firestore.collection(REFRESH_TOKENS_COLLECTION)
                    .whereEqualTo("tokenHash", tokenHash)
                    .limit(1)
                    .get()
                    .get();
            if (snapshot.isEmpty()) {
                return Optional.empty();
            }
            return Optional.ofNullable(snapshot.getDocuments().get(0).toObject(RefreshTokenDocument.class));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Interruption lors de la recherche du token.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (ExecutionException e) {
            log.error("[AppSec] Erreur Firestore findByTokenHash : {}", e.getMessage());
            throw new AppException("Erreur technique de validation du jeton.", HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    /**
     * Révocation atomique de toute une famille de jetons (Session Family).
     * Déclenché en cas de réutilisation frauduleuse d'un refresh token périmé/consommé.
     */
    public void revokeFamily(String familyId) {
        try {
            QuerySnapshot snapshot = firestore.collection(REFRESH_TOKENS_COLLECTION)
                    .whereEqualTo("familyId", familyId)
                    .get()
                    .get();

            List<QueryDocumentSnapshot> documents = snapshot.getDocuments();
            for (QueryDocumentSnapshot doc : documents) {
                doc.getReference().update("isRevoked", true);
            }
            log.warn("[AppSec ALERTE INTRUSION] Révocation en cascade de la famille de tokens [{}] ({} jetons invalidés)",
                    familyId, documents.size());
        } catch (Exception e) {
            log.error("[AppSec] Erreur lors de la révocation de famille : {}", e.getMessage());
        }
    }

    public void revokeAllUserTokens(String userId) {
        try {
            QuerySnapshot snapshot = firestore.collection(REFRESH_TOKENS_COLLECTION)
                    .whereEqualTo("userId", userId)
                    .get()
                    .get();
            for (QueryDocumentSnapshot doc : snapshot.getDocuments()) {
                doc.getReference().update("isRevoked", true);
            }
        } catch (Exception e) {
            log.error("[AppSec] Erreur revokeAllUserTokens pour l'utilisateur {} : {}", userId, e.getMessage());
        }
    }

    /**
     * Rotation atomique d'un Refresh Token avec détection de rejeu.
     */
    public RefreshTokenDocument rotateToken(RefreshTokenDocument existingTokenDoc, RefreshTokenDocument newTokenDoc) {
        DocumentReference oldDocRef = firestore.collection(REFRESH_TOKENS_COLLECTION).document(existingTokenDoc.getId());
        DocumentReference newDocRef = firestore.collection(REFRESH_TOKENS_COLLECTION).document(newTokenDoc.getId());

        try {
            firestore.runTransaction(transaction -> {
                DocumentSnapshot oldSnapshot = transaction.get(oldDocRef).get();
                if (!oldSnapshot.exists()) {
                    throw new BusinessRuleException("Jeton de rafraîchissement invalide.", HttpStatus.UNAUTHORIZED);
                }

                RefreshTokenDocument currentDoc = oldSnapshot.toObject(RefreshTokenDocument.class);
                if (currentDoc == null || currentDoc.isRevoked()) {
                    // DÉTECTION DE REJEU (Token Reuse Attack)
                    log.error("[AppSec CRITIQUE] Rejeu de Refresh Token détecté pour l'utilisateur {} sur la famille {}",
                            existingTokenDoc.getUserId(), existingTokenDoc.getFamilyId());
                    revokeFamily(existingTokenDoc.getFamilyId());
                    throw new BusinessRuleException("Suspicion de vol de session : jeton déjà utilisé. Session révoquée.", HttpStatus.UNAUTHORIZED);
                }

                // Invalider l'ancien jeton et chaîner le nouveau
                transaction.update(oldDocRef, "isRevoked", true);
                transaction.update(oldDocRef, "replacedByTokenHash", newTokenDoc.getTokenHash());

                // Persister le nouveau jeton
                transaction.set(newDocRef, newTokenDoc);
                return null;
            }).get();

            return newTokenDoc;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Interruption lors de la rotation du jeton.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (ExecutionException e) {
            if (e.getCause() instanceof BusinessRuleException bre) {
                throw bre;
            }
            log.error("[AppSec] Erreur transactionnelle rotateToken : {}", e.getMessage());
            throw new AppException("Échec de la rotation du jeton de rafraîchissement.", HttpStatus.INTERNAL_SERVER_ERROR);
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
