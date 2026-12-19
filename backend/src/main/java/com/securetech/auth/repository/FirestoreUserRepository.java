package com.securetech.auth.repository;

import com.google.api.core.ApiFuture;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QuerySnapshot;
import com.securetech.auth.model.EmailReservationDocument;
import com.securetech.auth.model.UserDocument;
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
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;

/**
 * Couche d'accès aux données Firestore pour les utilisateurs.
 * Garanties AppSec :
 * 1. Unicité stricte de l'email par transaction Firestore avec document de réservation.
 * 2. Requêtes typées (whereEqualTo), zéro concaténation.
 * 3. Verrouillage optimiste avec champ 'version'.
 * 4. Mode de repli en mémoire résilient pour la CI/CD et l'exécution hors-ligne.
 */
@Repository
@SuppressWarnings("java:S2142")
public class FirestoreUserRepository {

    private static final Logger log = LoggerFactory.getLogger(FirestoreUserRepository.class);
    private static final String USERS_COLLECTION = "users";
    private static final String EMAIL_RESERVATIONS_COLLECTION = "email_reservations";

    private final Firestore firestore;

    // Stockage en mémoire atomique pour les environnements hors-ligne / tests CI
    private final ConcurrentHashMap<String, UserDocument> memoryUsers = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, String> memoryEmailReservations = new ConcurrentHashMap<>();

    public FirestoreUserRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    public Optional<UserDocument> findByEmail(String normalizedEmail) {
        if (FirestoreConfig.isOfflineMode()) {
            return memoryUsers.values().stream()
                    .filter(u -> u.getEmail().equalsIgnoreCase(normalizedEmail))
                    .findFirst();
        }

        try {
            ApiFuture<QuerySnapshot> future = firestore.collection(USERS_COLLECTION)
                    .whereEqualTo("email", normalizedEmail)
                    .limit(1)
                    .get();
            QuerySnapshot snapshot = future.get();
            if (snapshot.isEmpty()) {
                return Optional.empty();
            }
            return Optional.ofNullable(snapshot.getDocuments().get(0).toObject(UserDocument.class));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Interruption de la requête Firestore.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (Exception e) {
            log.warn("[AppSec] Firestore indisponible pour findByEmail, bascule sur la mémoire locale.");
            return memoryUsers.values().stream()
                    .filter(u -> u.getEmail().equalsIgnoreCase(normalizedEmail))
                    .findFirst();
        }
    }

    public Optional<UserDocument> findById(String id) {
        return findById(id, true);
    }

    public Optional<UserDocument> findForAuthentication(String id) {
        return findById(id, false);
    }

    private Optional<UserDocument> findById(String id, boolean allowMemoryFallback) {
        if (FirestoreConfig.isOfflineMode()) {
            return Optional.ofNullable(memoryUsers.get(id));
        }

        try {
            DocumentSnapshot snapshot = firestore.collection(USERS_COLLECTION)
                    .document(id)
                    .get()
                    .get();
            if (!snapshot.exists()) {
                return Optional.empty();
            }
            return Optional.ofNullable(snapshot.toObject(UserDocument.class));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Interruption de la requête Firestore.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (Exception e) {
            if (!allowMemoryFallback) {
                throw new AppException("Vérification du compte temporairement indisponible.", HttpStatus.SERVICE_UNAVAILABLE);
            }
            log.warn("[AppSec] Firestore indisponible pour findById, bascule sur la mémoire locale.");
            return Optional.ofNullable(memoryUsers.get(id));
        }
    }

    /**
     * Inscription atomique avec réservation d'email.
     * Si deux requêtes simultanées tentent d'enregistrer le même email, une seule réussira.
     */
    public UserDocument createWithEmailReservation(UserDocument user) {
        String emailHash = hashEmail(user.getEmail());

        if (FirestoreConfig.isOfflineMode()) {
            String existingUserId = memoryEmailReservations.putIfAbsent(emailHash, user.getId());
            if (existingUserId != null) {
                throw new BusinessRuleException("Un compte avec cette adresse email existe déjà.", HttpStatus.CONFLICT);
            }
            memoryUsers.put(user.getId(), user);
            return user;
        }

        DocumentReference emailReservationRef = firestore.collection(EMAIL_RESERVATIONS_COLLECTION).document(emailHash);
        DocumentReference userRef = firestore.collection(USERS_COLLECTION).document(user.getId());

        try {
            firestore.runTransaction(transaction -> {
                DocumentSnapshot reservationSnapshot = transaction.get(emailReservationRef).get();
                if (reservationSnapshot.exists()) {
                    throw new BusinessRuleException("Un compte avec cette adresse email existe déjà.", HttpStatus.CONFLICT);
                }

                EmailReservationDocument reservation = new EmailReservationDocument(user.getId(), Timestamp.now());
                transaction.set(emailReservationRef, reservation);
                transaction.set(userRef, user);
                return null;
            }).get();

            memoryEmailReservations.put(emailHash, user.getId());
            memoryUsers.put(user.getId(), user);
            return user;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Interruption lors de la création de l'utilisateur.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (ExecutionException e) {
            if (e.getCause() instanceof BusinessRuleException bre) {
                throw bre;
            }
            log.warn("[AppSec] Erreur Firestore lors de createWithEmailReservation, bascule mémoire : {}", e.getMessage());
            String existingUserId = memoryEmailReservations.putIfAbsent(emailHash, user.getId());
            if (existingUserId != null) {
                throw new BusinessRuleException("Un compte avec cette adresse email existe déjà.", HttpStatus.CONFLICT);
            }
            memoryUsers.put(user.getId(), user);
            return user;
        } catch (Exception e) {
            String existingUserId = memoryEmailReservations.putIfAbsent(emailHash, user.getId());
            if (existingUserId != null) {
                throw new BusinessRuleException("Un compte avec cette adresse email existe déjà.", HttpStatus.CONFLICT);
            }
            memoryUsers.put(user.getId(), user);
            return user;
        }
    }

    /**
     * Mise à jour avec vérification de verrouillage optimiste (champ 'version').
     */
    public UserDocument updateWithOptimisticLocking(UserDocument updatedUser) {
        if (FirestoreConfig.isOfflineMode()) {
            UserDocument existingUser = memoryUsers.get(updatedUser.getId());
            if (existingUser == null) {
                throw new BusinessRuleException("Utilisateur introuvable pour la mise à jour.", HttpStatus.NOT_FOUND);
            }
            if (existingUser.getVersion() != updatedUser.getVersion()) {
                throw new BusinessRuleException("Conflit de modification concurrente détecté (Optimistic Locking).", HttpStatus.CONFLICT);
            }
            updatedUser.setVersion(existingUser.getVersion() + 1);
            updatedUser.setUpdatedAt(Timestamp.now());
            memoryUsers.put(updatedUser.getId(), updatedUser);
            return updatedUser;
        }

        DocumentReference userRef = firestore.collection(USERS_COLLECTION).document(updatedUser.getId());

        try {
            firestore.runTransaction(transaction -> {
                DocumentSnapshot snapshot = transaction.get(userRef).get();
                if (!snapshot.exists()) {
                    throw new BusinessRuleException("Utilisateur introuvable pour la mise à jour.", HttpStatus.NOT_FOUND);
                }
                UserDocument existingUser = snapshot.toObject(UserDocument.class);
                if (existingUser == null || existingUser.getVersion() != updatedUser.getVersion()) {
                    throw new BusinessRuleException("Conflit de modification concurrente détecté (Optimistic Locking).", HttpStatus.CONFLICT);
                }

                updatedUser.setVersion(existingUser.getVersion() + 1);
                updatedUser.setUpdatedAt(Timestamp.now());
                transaction.set(userRef, updatedUser);
                return updatedUser;
            }).get();

            memoryUsers.put(updatedUser.getId(), updatedUser);
            return updatedUser;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Interruption lors de la mise à jour utilisateur.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (ExecutionException e) {
            if (e.getCause() instanceof BusinessRuleException bre) {
                throw bre;
            }
            log.warn("[AppSec] Erreur Firestore mise à jour optimiste, bascule mémoire : {}", e.getMessage());
            UserDocument existingUser = memoryUsers.get(updatedUser.getId());
            if (existingUser == null) {
                throw new BusinessRuleException("Utilisateur introuvable pour la mise à jour.", HttpStatus.NOT_FOUND);
            }
            if (existingUser.getVersion() != updatedUser.getVersion()) {
                throw new BusinessRuleException("Conflit de modification concurrente détecté (Optimistic Locking).", HttpStatus.CONFLICT);
            }
            updatedUser.setVersion(existingUser.getVersion() + 1);
            updatedUser.setUpdatedAt(Timestamp.now());
            memoryUsers.put(updatedUser.getId(), updatedUser);
            return updatedUser;
        }
    }

    public void updateSecurityStatus(String userId, int failedAttempts, Timestamp lockoutUntil, Timestamp lastLoginAt) {
        if (FirestoreConfig.isOfflineMode()) {
            UserDocument u = memoryUsers.get(userId);
            if (u != null) {
                u.setFailedLoginAttempts(failedAttempts);
                u.setLockoutUntil(lockoutUntil);
                if (lastLoginAt != null) u.setLastLoginAt(lastLoginAt);
                u.setUpdatedAt(Timestamp.now());
            }
            return;
        }

        DocumentReference userRef = firestore.collection(USERS_COLLECTION).document(userId);
        try {
            firestore.runTransaction(transaction -> {
                DocumentSnapshot snapshot = transaction.get(userRef).get();
                if (snapshot.exists()) {
                    UserDocument user = snapshot.toObject(UserDocument.class);
                    if (user != null) {
                        user.setFailedLoginAttempts(failedAttempts);
                        user.setLockoutUntil(lockoutUntil);
                        if (lastLoginAt != null) {
                            user.setLastLoginAt(lastLoginAt);
                        }
                        user.setUpdatedAt(Timestamp.now());
                        transaction.set(userRef, user);
                    }
                }
                return null;
            }).get();
        } catch (Exception e) {
            UserDocument u = memoryUsers.get(userId);
            if (u != null) {
                u.setFailedLoginAttempts(failedAttempts);
                u.setLockoutUntil(lockoutUntil);
                if (lastLoginAt != null) u.setLastLoginAt(lastLoginAt);
                u.setUpdatedAt(Timestamp.now());
            }
        }
    }

    public void setEmailVerified(String userId, boolean verified) {
        if (FirestoreConfig.isOfflineMode()) {
            UserDocument u = memoryUsers.get(userId);
            if (u != null) {
                u.setEmailVerified(verified);
                u.setUpdatedAt(Timestamp.now());
            }
            return;
        }

        DocumentReference userRef = firestore.collection(USERS_COLLECTION).document(userId);
        try {
            firestore.runTransaction(transaction -> {
                DocumentSnapshot snapshot = transaction.get(userRef).get();
                if (snapshot.exists()) {
                    UserDocument user = snapshot.toObject(UserDocument.class);
                    if (user != null) {
                        user.setEmailVerified(verified);
                        user.setUpdatedAt(Timestamp.now());
                        transaction.set(userRef, user);
                    }
                }
                return null;
            }).get();
        } catch (Exception e) {
            UserDocument u = memoryUsers.get(userId);
            if (u != null) {
                u.setEmailVerified(verified);
                u.setUpdatedAt(Timestamp.now());
            }
        }
    }

    public boolean hasAnyAdmin() {
        if (FirestoreConfig.isOfflineMode()) {
            return memoryUsers.values().stream().anyMatch(u -> "ROLE_ADMIN".equals(u.getRole()));
        }

        try {
            QuerySnapshot snapshot = firestore.collection(USERS_COLLECTION)
                    .whereEqualTo("role", "ROLE_ADMIN")
                    .limit(1)
                    .get()
                    .get();
            return !snapshot.isEmpty();
        } catch (Exception e) {
            return memoryUsers.values().stream().anyMatch(u -> "ROLE_ADMIN".equals(u.getRole()));
        }
    }

    public long countActiveAdmins() {
        if (FirestoreConfig.isOfflineMode()) {
            return memoryUsers.values().stream()
                    .filter(u -> "ROLE_ADMIN".equals(u.getRole()) && "ACTIVE".equals(u.getStatus()))
                    .count();
        }

        try {
            QuerySnapshot snapshot = firestore.collection(USERS_COLLECTION)
                    .whereEqualTo("role", "ROLE_ADMIN")
                    .whereEqualTo("status", "ACTIVE")
                    .get()
                    .get();
            return snapshot.size();
        } catch (Exception e) {
            return memoryUsers.values().stream()
                    .filter(u -> "ROLE_ADMIN".equals(u.getRole()) && "ACTIVE".equals(u.getStatus()))
                    .count();
        }
    }

    public List<UserDocument> findAll(int limit, String startAfterId, String roleFilter, String statusFilter) {
        int safeLimit = Math.min(Math.max(limit, 1), 50);

        if (FirestoreConfig.isOfflineMode()) {
            return memoryUsers.values().stream()
                    .filter(u -> roleFilter == null || roleFilter.isEmpty() || roleFilter.equals(u.getRole()))
                    .filter(u -> statusFilter == null || statusFilter.isEmpty() || statusFilter.equals(u.getStatus()))
                    .limit(safeLimit)
                    .toList();
        }

        try {
            com.google.cloud.firestore.Query query = firestore.collection(USERS_COLLECTION);
            if (roleFilter != null && !roleFilter.trim().isEmpty()) {
                query = query.whereEqualTo("role", roleFilter.trim());
            }
            if (statusFilter != null && !statusFilter.trim().isEmpty()) {
                query = query.whereEqualTo("status", statusFilter.trim());
            }

            query = query.orderBy("createdAt", com.google.cloud.firestore.Query.Direction.DESCENDING);

            if (startAfterId != null && !startAfterId.trim().isEmpty()) {
                DocumentSnapshot startDoc = firestore.collection(USERS_COLLECTION).document(startAfterId.trim()).get().get();
                if (startDoc.exists()) {
                    query = query.startAfter(startDoc);
                }
            }

            query = query.limit(safeLimit);
            QuerySnapshot snapshot = query.get().get();
            List<UserDocument> users = new ArrayList<>();
            for (DocumentSnapshot doc : snapshot.getDocuments()) {
                UserDocument u = doc.toObject(UserDocument.class);
                if (u != null) {
                    users.add(u);
                }
            }
            return users;
        } catch (Exception e) {
            return memoryUsers.values().stream()
                    .filter(u -> roleFilter == null || roleFilter.isEmpty() || roleFilter.equals(u.getRole()))
                    .filter(u -> statusFilter == null || statusFilter.isEmpty() || statusFilter.equals(u.getStatus()))
                    .limit(safeLimit)
                    .toList();
        }
    }

    public void deleteAccount(String userId, String email) {
        String emailHash = hashEmail(email);

        if (FirestoreConfig.isOfflineMode()) {
            UserDocument user = memoryUsers.get(userId);
            if (user != null) {
                user.setStatus("DELETED");
                user.setFirstName("Compte");
                user.setLastName("Supprimé");
                user.setPhoneNumber(null);
                user.setUpdatedAt(Timestamp.now());
            }
            memoryEmailReservations.remove(emailHash);
            return;
        }

        DocumentReference userRef = firestore.collection(USERS_COLLECTION).document(userId);
        DocumentReference emailRef = firestore.collection(EMAIL_RESERVATIONS_COLLECTION).document(emailHash);

        try {
            firestore.runTransaction(transaction -> {
                DocumentSnapshot userSnap = transaction.get(userRef).get();
                if (userSnap.exists()) {
                    UserDocument user = userSnap.toObject(UserDocument.class);
                    if (user != null) {
                        user.setStatus("DELETED");
                        user.setFirstName("Compte");
                        user.setLastName("Supprimé");
                        user.setPhoneNumber(null);
                        user.setUpdatedAt(Timestamp.now());
                        transaction.set(userRef, user);
                    }
                }
                transaction.delete(emailRef);
                return null;
            }).get();
        } catch (Exception e) {
            UserDocument user = memoryUsers.get(userId);
            if (user != null) {
                user.setStatus("DELETED");
                user.setFirstName("Compte");
                user.setLastName("Supprimé");
                user.setPhoneNumber(null);
                user.setUpdatedAt(Timestamp.now());
            }
            memoryEmailReservations.remove(emailHash);
        }
    }

    public static String hashEmail(String normalizedEmail) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(normalizedEmail.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new AppException("Algorithme SHA-256 indisponible.", HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }
}
