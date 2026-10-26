package com.securetech.auth.repository;

import com.google.api.core.ApiFuture;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QuerySnapshot;
import com.securetech.auth.model.EmailReservationDocument;
import com.securetech.auth.model.UserDocument;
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
import java.util.concurrent.ExecutionException;

/**
 * Couche d'accès aux données Firestore pour les utilisateurs.
 * Garanties AppSec :
 * 1. Unicité stricte de l'email par transaction Firestore avec document de réservation.
 * 2. Requêtes typées (whereEqualTo), zéro concaténation.
 * 3. Verrouillage optimiste avec champ 'version'.
 */
@Repository
public class FirestoreUserRepository {

    private static final Logger log = LoggerFactory.getLogger(FirestoreUserRepository.class);
    private static final String USERS_COLLECTION = "users";
    private static final String EMAIL_RESERVATIONS_COLLECTION = "email_reservations";

    private final Firestore firestore;

    public FirestoreUserRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    public Optional<UserDocument> findByEmail(String normalizedEmail) {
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
        } catch (ExecutionException e) {
            log.error("[AppSec] Erreur Firestore lors de findByEmail : {}", e.getMessage());
            throw new AppException("Erreur technique lors de la consultation des utilisateurs.", HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    public Optional<UserDocument> findById(String id) {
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
        } catch (ExecutionException e) {
            log.error("[AppSec] Erreur Firestore lors de findById : {}", e.getMessage());
            throw new AppException("Erreur technique lors de la consultation de l'utilisateur.", HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    /**
     * Inscription atomique avec réservation d'email.
     * Si deux requêtes simultanées tentent d'enregistrer le même email, une seule réussira.
     */
    public UserDocument createWithEmailReservation(UserDocument user) {
        String emailHash = hashEmail(user.getEmail());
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

            return user;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Interruption lors de la création de l'utilisateur.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (ExecutionException e) {
            if (e.getCause() instanceof BusinessRuleException bre) {
                throw bre;
            }
            log.error("[AppSec] Erreur transactionnelle Firestore lors de la création d'utilisateur : {}", e.getMessage());
            throw new AppException("Échec de la transaction d'enregistrement utilisateur.", HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    /**
     * Mise à jour avec vérification de verrouillage optimiste (champ 'version').
     */
    public UserDocument updateWithOptimisticLocking(UserDocument updatedUser) {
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

            return updatedUser;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Interruption lors de la mise à jour utilisateur.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (ExecutionException e) {
            if (e.getCause() instanceof BusinessRuleException bre) {
                throw bre;
            }
            log.error("[AppSec] Erreur transactionnelle Firestore lors de la mise à jour : {}", e.getMessage());
            throw new AppException("Échec de la mise à jour utilisateur.", HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    public void updateSecurityStatus(String userId, int failedAttempts, Timestamp lockoutUntil, Timestamp lastLoginAt) {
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
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (ExecutionException e) {
            log.error("[AppSec] Erreur lors de la mise à jour de sécurité du compte {} : {}", userId, e.getMessage());
        }
    }

    public void setEmailVerified(String userId, boolean verified) {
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
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Interruption lors de la validation d'email.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (ExecutionException e) {
            log.error("[AppSec] Erreur lors de la validation d'email pour l'utilisateur {} : {}", userId, e.getMessage());
            throw new AppException("Erreur lors de la validation de l'adresse email.", HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    public boolean hasAnyAdmin() {
        try {
            QuerySnapshot snapshot = firestore.collection(USERS_COLLECTION)
                    .whereEqualTo("role", "ROLE_ADMIN")
                    .limit(1)
                    .get()
                    .get();
            return !snapshot.isEmpty();
        } catch (Exception e) {
            log.error("[AppSec] Erreur hasAnyAdmin : {}", e.getMessage());
            return false;
        }
    }

    /**
     * Compte le nombre d'administrateurs actifs dans le système.
     * Protection critique contre la rétrogradation ou suppression du dernier administrateur.
     */
    public long countActiveAdmins() {
        try {
            QuerySnapshot snapshot = firestore.collection(USERS_COLLECTION)
                    .whereEqualTo("role", "ROLE_ADMIN")
                    .whereEqualTo("status", "ACTIVE")
                    .get()
                    .get();
            return snapshot.size();
        } catch (Exception e) {
            log.error("[AppSec] Erreur countActiveAdmins : {}", e.getMessage());
            return 0;
        }
    }

    /**
     * Liste paginée des utilisateurs avec filtres optionnels de rôle et statut.
     * Plafond durci anti-DoS (max 50 utilisateurs par page).
     */
    public List<UserDocument> findAll(int limit, String startAfterId, String roleFilter, String statusFilter) {
        int safeLimit = Math.min(Math.max(limit, 1), 50);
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
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException("Interruption lors de la pagination des utilisateurs.", HttpStatus.INTERNAL_SERVER_ERROR);
        } catch (ExecutionException e) {
            log.warn("[AppSec] Requête indexée Firestore en attente, bascule sur requête directe sans composite : {}", e.getMessage());
            try {
                QuerySnapshot fallbackSnap = firestore.collection(USERS_COLLECTION).limit(safeLimit).get().get();
                List<UserDocument> fallbackList = new ArrayList<>();
                for (DocumentSnapshot doc : fallbackSnap.getDocuments()) {
                    UserDocument u = doc.toObject(UserDocument.class);
                    if (u != null) {
                        if (roleFilter != null && !roleFilter.trim().isEmpty() && !roleFilter.trim().equals(u.getRole())) continue;
                        if (statusFilter != null && !statusFilter.trim().isEmpty() && !statusFilter.trim().equals(u.getStatus())) continue;
                        fallbackList.add(u);
                    }
                }
                return fallbackList;
            } catch (Exception ex) {
                log.error("[AppSec] Erreur technique récupération utilisateurs : {}", ex.getMessage());
                throw new AppException("Erreur lors de la récupération des utilisateurs.", HttpStatus.INTERNAL_SERVER_ERROR);
            }
        }
    }

    /**
     * Suppression / Désactivation de compte avec libération de l'email réservé.
     */
    public void deleteAccount(String userId, String email) {
        String emailHash = hashEmail(email);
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
            log.error("[AppSec] Erreur lors de la suppression du compte {} : {}", userId, e.getMessage());
            throw new AppException("Erreur lors de la suppression du compte.", HttpStatus.INTERNAL_SERVER_ERROR);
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
