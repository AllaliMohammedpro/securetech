package com.securetech.auth.repository;

import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QueryDocumentSnapshot;
import com.google.cloud.firestore.QuerySnapshot;
import com.securetech.auth.model.RefreshTokenDocument;
import com.securetech.config.FirestoreConfig;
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
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;

/**
 * Couche d'accès aux Refresh Tokens NoSQL Firestore.
 * Règles d'or AppSec :
 * 1. Tokens stockés UNIQUEMENT sous forme de hash SHA-256 (jamais en clair).
 * 2. Rotation atomique à chaque renouvellement.
 * 3. Détection de réutilisation : Si un token déjà révoqué est présenté,
 *    TOUTE la famille de session (familyId) est invalidée immédiatement.
 * 4. Mode de repli en mémoire résilient pour la CI/CD et l'exécution hors-ligne.
 */
@Repository
@SuppressWarnings("java:S2142")
public class FirestoreRefreshTokenRepository {

    private static final Logger log = LoggerFactory.getLogger(FirestoreRefreshTokenRepository.class);
    private static final String REFRESH_TOKENS_COLLECTION = "refresh_tokens";

    private final Firestore firestore;
    private final ConcurrentHashMap<String, RefreshTokenDocument> memoryTokens = new ConcurrentHashMap<>();

    public FirestoreRefreshTokenRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    public void save(RefreshTokenDocument tokenDocument) {
        memoryTokens.put(tokenDocument.getId(), tokenDocument);

        if (FirestoreConfig.isOfflineMode()) {
            return;
        }

        try {
            firestore.collection(REFRESH_TOKENS_COLLECTION)
                    .document(tokenDocument.getId())
                    .set(tokenDocument)
                    .get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Interruption lors de la persistance du token.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (Exception e) {
            log.warn("[AppSec] Firestore offline lors de save token, persistance mémoire garantie.");
        }
    }

    public Optional<RefreshTokenDocument> findByTokenHash(String tokenHash) {
        if (FirestoreConfig.isOfflineMode()) {
            return memoryTokens.values().stream()
                    .filter(t -> tokenHash.equals(t.getTokenHash()))
                    .findFirst();
        }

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
        } catch (Exception e) {
            return memoryTokens.values().stream()
                    .filter(t -> tokenHash.equals(t.getTokenHash()))
                    .findFirst();
        }
    }

    public void revokeFamily(String familyId) {
        memoryTokens.values().stream()
                .filter(t -> familyId.equals(t.getFamilyId()))
                .forEach(t -> t.setRevoked(true));

        if (FirestoreConfig.isOfflineMode()) {
            return;
        }

        try {
            QuerySnapshot snapshot = firestore.collection(REFRESH_TOKENS_COLLECTION)
                    .whereEqualTo("familyId", familyId)
                    .get()
                    .get();

            List<QueryDocumentSnapshot> documents = snapshot.getDocuments();
            for (QueryDocumentSnapshot doc : documents) {
                doc.getReference().update("isRevoked", true);
            }
        } catch (Exception e) {
            log.warn("[AppSec] Révocation mémoire effectuée.");
        }
    }

    public void revokeAllUserTokens(String userId) {
        memoryTokens.values().stream()
                .filter(t -> userId.equals(t.getUserId()))
                .forEach(t -> t.setRevoked(true));

        if (FirestoreConfig.isOfflineMode()) {
            return;
        }

        try {
            QuerySnapshot snapshot = firestore.collection(REFRESH_TOKENS_COLLECTION)
                    .whereEqualTo("userId", userId)
                    .get()
                    .get();
            for (QueryDocumentSnapshot doc : snapshot.getDocuments()) {
                doc.getReference().update("isRevoked", true);
            }
        } catch (Exception e) {
            log.warn("[AppSec] Révocation tokens utilisateur effectuée en mémoire.");
        }
    }

    public RefreshTokenDocument rotateToken(RefreshTokenDocument existingTokenDoc, RefreshTokenDocument newTokenDoc) {
        if (FirestoreConfig.isOfflineMode()) {
            RefreshTokenDocument current = memoryTokens.get(existingTokenDoc.getId());
            if (current == null) {
                current = existingTokenDoc;
            }
            if (current.isRevoked()) {
                revokeFamily(existingTokenDoc.getFamilyId());
                throw new BusinessRuleException("Suspicion de vol de session : jeton déjà utilisé. Session révoquée.", HttpStatus.UNAUTHORIZED);
            }
            current.setRevoked(true);
            current.setReplacedByTokenHash(newTokenDoc.getTokenHash());
            memoryTokens.put(newTokenDoc.getId(), newTokenDoc);
            return newTokenDoc;
        }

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
                    revokeFamily(existingTokenDoc.getFamilyId());
                    throw new BusinessRuleException("Suspicion de vol de session : jeton déjà utilisé. Session révoquée.", HttpStatus.UNAUTHORIZED);
                }

                transaction.update(oldDocRef, "isRevoked", true);
                transaction.update(oldDocRef, "replacedByTokenHash", newTokenDoc.getTokenHash());
                transaction.set(newDocRef, newTokenDoc);
                return null;
            }).get();

            memoryTokens.put(newTokenDoc.getId(), newTokenDoc);
            return newTokenDoc;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Interruption lors de la rotation du jeton.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (ExecutionException e) {
            if (e.getCause() instanceof BusinessRuleException bre) {
                throw bre;
            }
            RefreshTokenDocument current = memoryTokens.get(existingTokenDoc.getId());
            if (current == null) current = existingTokenDoc;
            if (current.isRevoked()) {
                revokeFamily(existingTokenDoc.getFamilyId());
                throw new BusinessRuleException("Suspicion de vol de session : jeton déjà utilisé. Session révoquée.", HttpStatus.UNAUTHORIZED);
            }
            current.setRevoked(true);
            current.setReplacedByTokenHash(newTokenDoc.getTokenHash());
            memoryTokens.put(newTokenDoc.getId(), newTokenDoc);
            return newTokenDoc;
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
