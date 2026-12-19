# SecureTech — Modèle de Données Firestore (Architecture & Sécurité)

Ce document formalise l'architecture de données NoSQL Firestore pour le périmètre **Authentification, Utilisateurs et Audit de Sécurité**.

---

## 1. Principes Fondamentaux de Sécurité des Données

1. **Mapping Explicite Entité ↔ Document** :
   - Aucun document Firestore n'est désérialisé aveuglément depuis une requête utilisateur (protection absolue contre le *Mass Assignment*).
   - Des classes DTO dédiées (`RegisterRequest`, `UpdateProfileRequest`) sont filtrées, validées, puis mappées vers des classes d'entité immuables (`UserDocument`).
2. **Minimisation des Données & Protection des Secrets** :
   - Aucun mot de passe en clair : uniquement un hash `BCrypt` à coût $\ge 12$.
   - Aucun refresh token en clair : uniquement le hash cryptographique `SHA-256` du secret aléatoire.
   - Normalisation stricte : les adresses email sont systématiquement converties en minuscules et débarrassées des espaces superflus (`trim()`).
3. **Intégrité Référentielle et Concurrence sans SQL** :
   - Les contraintes d'unicité (email) sont assurées par des **transactions atomiques** et des documents de réservation dédiés.
   - Verrouillage optimiste (*Optimistic Locking*) via un champ incrémental `version` présent sur chaque document mutable.
4. **Requêtes Typées et Pagination Bornée** :
   - Toutes les requêtes sont créées via l'API typée du SDK Firestore Java (`whereEqualTo`, `orderBy`).
   - La pagination est obligatoirement bornée (taille de page maximale fixée à 50) pour empêcher l'épuisement mémoire et le déni de service.

---

## 2. Dictionnaire des Collections

### Collection : `users`

Stocke les profils utilisateurs et l'état de sécurité des comptes.

- **Chemin** : `/users/{userId}`
- **ID du Document** : `UUIDv4` généré côté serveur (opaque, non énumérable).

| Champ | Type | Description | Sensibilité |
| :--- | :--- | :--- | :--- |
| `id` | `String` | Identifiant unique UUIDv4 | Public (interne) |
| `email` | `String` | Adresse email normalisée (minuscules, sans espaces) | Confidentiel |
| `passwordHash` | `String` | Hash BCrypt (facteur de coût $\ge 12$) | **Secret critique** (JAMAIS exposé en sortie) |
| `firstName` | `String` | Prénom de l'utilisateur (sanitisé contre XSS) | Donnée utilisateur |
| `lastName` | `String` | Nom de l'utilisateur (sanitisé contre XSS) | Donnée utilisateur |
| `role` | `String` | Rôle du compte : `ROLE_CLIENT` ou `ROLE_ADMIN` | Donnée d'autorisation |
| `status` | `String` | État : `ACTIVE`, `LOCKED_TEMPORARY`, `DISABLED` | Donnée d'autorisation |
| `failedLoginAttempts` | `Integer` | Compteur d'échecs de connexion consécutifs | Sécurité interne |
| `lockoutUntil` | `Timestamp` | Date/heure d'expiration du verrouillage temporaire | Sécurité interne |
| `version` | `Long` | Numéro de version pour le verrouillage optimiste | Intégrité NoSQL |
| `createdAt` | `Timestamp` | Horodatage UTC de création du compte | Audit |
| `updatedAt` | `Timestamp` | Horodatage UTC de dernière modification | Audit |
| `lastLoginAt` | `Timestamp` | Horodatage UTC de dernière connexion réussie | Audit |

---

### Collection : `email_reservations`

Garantit l'unicité stricte de l'adresse email sans risque de collision lors d'inscriptions simultanées.

- **Chemin** : `/email_reservations/{emailHash}`
- **ID du Document** : `SHA-256(email_normalise)` (identifiant déterministe prévisible calculé côté serveur).

| Champ | Type | Description |
| :--- | :--- | :--- |
| `userId` | `String` | Référence vers le document `/users/{userId}` associé. |
| `createdAt` | `Timestamp` | Horodatage de réservation. |

#### Protocole Transactionnel d'Inscription :
```text
Transaction Firestore :
1. Calculer H = SHA256(email.trim().toLowerCase())
2. Lire /email_reservations/{H}
3. SI le document existe :
      -> ROLLBACK & Jeter EmailAlreadyExistsException
4. SINON :
      -> Écrire /email_reservations/{H} avec { userId: newUserId, createdAt: now }
      -> Écrire /users/{newUserId} avec les données du nouvel utilisateur
5. COMMIT ATOMIQUE
```

---

### Collection : `refresh_tokens`

Gère le cycle de vie des sessions persistantes avec rotation et détection de rejeu.

- **Chemin** : `/refresh_tokens/{tokenId}`
- **ID du Document** : `UUIDv4` généré côté serveur.

| Champ | Type | Description | Sensibilité |
| :--- | :--- | :--- | :--- |
| `id` | `String` | Identifiant interne du jeton de rafraîchissement | Technique |
| `userId` | `String` | Référence vers `/users/{userId}` | Technique |
| `tokenHash` | `String` | Hash SHA-256 de la chaîne aléatoire envoyée au client | **Secret** (valeur brute jamais stockée) |
| `familyId` | `String` | UUID reliant tous les tokens d'une même session | Sécurité (Détection de rejeu) |
| `isRevoked` | `Boolean` | `true` si le token a été invalidé ou déjà renouvelé | Sécurité |
| `expiresAt` | `Timestamp` | Date d'expiration (7 jours max) | Sécurité |
| `createdAt` | `Timestamp` | Horodatage de délivrance | Audit |
| `replacedByTokenHash` | `String` | Hash du jeton qui lui a succédé (chaînage) | Audit de rotation |
| `clientIp` | `String` | Adresse IP source de la demande | Audit |
| `userAgent` | `String` | User-Agent de la demande | Audit |

---

### Collection : `security_audit_logs`

Piste d'audit immuable des événements de sécurité.

- **Chemin** : `/security_audit_logs/{eventId}`
- **ID du Document** : Auto-généré par Firestore.

| Champ | Type | Description |
| :--- | :--- | :--- |
| `eventId` | `String` | UUID de l'événement d'audit |
| `correlationId` | `String` | Identifiant MDC pour traçabilité croisée avec les logs applicatifs |
| `eventType` | `String` | Type d'événement : `LOGIN_SUCCESS`, `LOGIN_FAILED`, `ACCOUNT_LOCKED`, `TOKEN_ROTATED`, `TOKEN_REUSE_DETECTED`, `PASSWORD_CHANGED`, `ROLE_CHANGED`, `USER_DISABLED` |
| `actorId` | `String` | Identifiant de l'initiateur (`ANONYMOUS` ou userId) |
| `targetUserId` | `String` | Utilisateur cible de l'action |
| `ipAddress` | `String` | Adresse IP du client émetteur |
| `timestamp` | `Timestamp` | Horodatage précis de l'événement |
| `metadata` | `Map<String, Object>` | Données contextuelles (SANS mot de passe, secret ou token) |
