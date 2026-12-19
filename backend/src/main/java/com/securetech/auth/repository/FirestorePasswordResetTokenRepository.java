package com.securetech.auth.repository;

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

import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Jetons de réinitialisation de mot de passe (collection 'password_reset_tokens').
 * Seul le hachage SHA-256 du jeton est stocké ; le jeton est à usage unique et expire vite.
 * Le document est le même que celui des jetons de vérification d'email (id, utilisateur, hachage, expiration, utilisé).
 */
@Repository
public class FirestorePasswordResetTokenRepository {

    private static final Logger log = LoggerFactory.getLogger(FirestorePasswordResetTokenRepository.class);
    private static final String COLLECTION = "password_reset_tokens";

    private final Firestore firestore;
    private final ConcurrentHashMap<String, EmailVerificationTokenDocument> memoryTokens = new ConcurrentHashMap<>();

    public FirestorePasswordResetTokenRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    public void save(EmailVerificationTokenDocument token) {
        memoryTokens.put(token.getId(), token);
        if (FirestoreConfig.isOfflineMode()) return;
        try {
            firestore.collection(COLLECTION).document(token.getId()).set(token).get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Interruption lors de l'enregistrement du jeton.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (Exception e) {
            log.warn("[AppSec] Firestore indisponible pour le jeton de réinitialisation, persistance mémoire utilisée.");
        }
    }

    public Optional<EmailVerificationTokenDocument> findByTokenHash(String tokenHash) {
        if (!FirestoreConfig.isOfflineMode()) {
            try {
                QuerySnapshot snapshot = firestore.collection(COLLECTION).whereEqualTo("tokenHash", tokenHash).limit(1).get().get();
                if (snapshot.isEmpty()) return Optional.empty();
                return Optional.ofNullable(snapshot.getDocuments().get(0).toObject(EmailVerificationTokenDocument.class));
            } catch (Exception e) {
                // repli mémoire ci-dessous
            }
        }
        return memoryTokens.values().stream().filter(t -> tokenHash.equals(t.getTokenHash())).findFirst();
    }

    /** Marque le jeton comme utilisé, atomiquement. Retourne false s'il l'était déjà (usage unique). */
    public boolean markAsUsed(String tokenId) {
        EmailVerificationTokenDocument memory = memoryTokens.get(tokenId);
        if (FirestoreConfig.isOfflineMode()) {
            if (memory == null) return false;
            synchronized (memory) {
                if (memory.isUsed()) return false;
                memory.setUsed(true);
                return true;
            }
        }
        DocumentReference ref = firestore.collection(COLLECTION).document(tokenId);
        try {
            Boolean marked = firestore.runTransaction(tx -> {
                DocumentSnapshot snapshot = tx.get(ref).get();
                if (!snapshot.exists() || Boolean.TRUE.equals(snapshot.getBoolean("used"))) return false;
                tx.update(ref, "used", true);
                return true;
            }).get();
            if (memory != null) memory.setUsed(true);
            return Boolean.TRUE.equals(marked);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Interruption lors de la validation du jeton.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (Exception e) {
            throw new AppException("Impossible de valider le jeton pour le moment.", HttpStatus.SERVICE_UNAVAILABLE);
        }
    }
}
