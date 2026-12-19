package com.securetech.auth.repository;

import com.google.api.core.ApiFuture;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.CollectionReference;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QueryDocumentSnapshot;
import com.google.cloud.firestore.QuerySnapshot;
import com.securetech.auth.model.RefreshTokenDocument;
import com.securetech.config.FirestoreConfig;
import com.securetech.exception.AppException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Repository;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ExecutionException;

import static com.securetech.auth.model.RefreshTokenDocument.REVOKED_FIELD;

@Repository
public class FirestoreRefreshTokenRepository {

    private static final String REFRESH_TOKENS_COLLECTION = "refresh_tokens";
    private static final String LEGACY_REVOKED_FIELD = "isRevoked";

    public enum RotationResult {
        ROTATED, REVOKED, INVALID
    }

    private final Firestore firestore;
    private final Map<String, RefreshTokenDocument> memoryTokens = new HashMap<>();

    public FirestoreRefreshTokenRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    public void save(RefreshTokenDocument tokenDocument) {
        if (FirestoreConfig.isOfflineMode()) {
            synchronized (memoryTokens) {
                memoryTokens.put(tokenDocument.getId(), tokenDocument);
            }
            return;
        }
        await(tokens().document(tokenDocument.getId()).create(tokenDocument));
    }

    public Optional<RefreshTokenDocument> findByTokenHash(String tokenHash) {
        if (FirestoreConfig.isOfflineMode()) {
            synchronized (memoryTokens) {
                return memoryTokens.values().stream()
                        .filter(token -> tokenHash.equals(token.getTokenHash()))
                        .findFirst();
            }
        }

        QuerySnapshot snapshot = await(tokens().whereEqualTo("tokenHash", tokenHash).limit(1).get());
        return snapshot.getDocuments().stream().findFirst().map(this::readToken);
    }

    public void revokeToken(String tokenId) {
        if (FirestoreConfig.isOfflineMode()) {
            synchronized (memoryTokens) {
                RefreshTokenDocument token = memoryTokens.get(tokenId);
                if (token != null) {
                    token.setRevoked(true);
                }
            }
            return;
        }
        await(tokens().document(tokenId).update(REVOKED_FIELD, true));
    }

    public void revokeFamily(String familyId) {
        revokeMatching("familyId", familyId);
    }

    public void revokeAllUserTokens(String userId) {
        revokeMatching("userId", userId);
    }

    private void revokeMatching(String field, String value) {
        if (FirestoreConfig.isOfflineMode()) {
            synchronized (memoryTokens) {
                memoryTokens.values().stream()
                        .filter(token -> value.equals("familyId".equals(field) ? token.getFamilyId() : token.getUserId()))
                        .forEach(token -> token.setRevoked(true));
            }
            return;
        }

        await(firestore.runTransaction(transaction -> {
            QuerySnapshot matches = transaction.get(tokens().whereEqualTo(field, value)).get();
            for (QueryDocumentSnapshot match : matches.getDocuments()) {
                if (!Boolean.TRUE.equals(match.getBoolean(REVOKED_FIELD))) {
                    transaction.update(match.getReference(), REVOKED_FIELD, true);
                }
            }
            return null;
        }));
    }

    public RotationResult rotateToken(RefreshTokenDocument existingToken, RefreshTokenDocument successor) {
        if (FirestoreConfig.isOfflineMode()) {
            synchronized (memoryTokens) {
                RefreshTokenDocument current = memoryTokens.get(existingToken.getId());
                RotationResult result = eligibility(current);
                if (result == RotationResult.ROTATED) {
                    current.setRevoked(true);
                    current.setReplacedByTokenHash(successor.getTokenHash());
                    memoryTokens.put(successor.getId(), successor);
                }
                return result;
            }
        }

        DocumentReference parent = tokens().document(existingToken.getId());
        DocumentReference next = tokens().document(successor.getId());
        return await(firestore.runTransaction(transaction -> {
            DocumentSnapshot snapshot = transaction.get(parent).get();
            RotationResult result = eligibility(snapshot.exists() ? readToken(snapshot) : null);
            if (result != RotationResult.ROTATED) {
                return result;
            }

            transaction.update(parent, REVOKED_FIELD, true, "replacedByTokenHash", successor.getTokenHash());
            transaction.create(next, successor);
            return RotationResult.ROTATED;
        }));
    }

    private RotationResult eligibility(RefreshTokenDocument token) {
        if (token == null || token.getExpiresAt() == null || token.getExpiresAt().compareTo(Timestamp.now()) <= 0) {
            return RotationResult.INVALID;
        }
        return token.isRevoked() ? RotationResult.REVOKED : RotationResult.ROTATED;
    }

    private RefreshTokenDocument readToken(DocumentSnapshot snapshot) {
        RefreshTokenDocument token = snapshot.toObject(RefreshTokenDocument.class);
        if (Boolean.TRUE.equals(snapshot.getBoolean(LEGACY_REVOKED_FIELD))) {
            token.setRevoked(true);
        }
        return token;
    }

    private CollectionReference tokens() {
        return firestore.collection(REFRESH_TOKENS_COLLECTION);
    }

    private <T> T await(ApiFuture<T> operation) {
        try {
            return operation.get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Opération sur la session interrompue.", HttpStatus.SERVICE_UNAVAILABLE);
        } catch (ExecutionException e) {
            throw new AppException("Stockage des sessions temporairement indisponible.", HttpStatus.SERVICE_UNAVAILABLE);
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
