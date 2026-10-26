# SecureTech — Rapport de Validation des Tests de Sécurité Automatisés (Phase 4)

## 1. Contexte et Objectif

Dans le cadre du module **« Sécurité des applications et des services » (FST Marrakech, IRISI 3)**, la **Phase 4** formalise la preuve mathématique et expérimentale de la résilience de l'application **SecureTech** (Périmètre Personne 1 : Socle Commun, Authentification et Gestion des Utilisateurs).

L'ensemble des mesures de défense en profondeur a été soumis à une batterie de **50 tests de sécurité automatisés** (JUnit 5, Spring Security Test, MockMvc, concurrence multithread avec `CountDownLatch`, et vérification des règles NoSQL Firestore).

---

## 2. Synthèse des Résultats d'Exécution

```text
[INFO] Results:
[INFO] Tests run: 50, Failures: 0, Errors: 0, Skipped: 0
[INFO] 
[INFO] --- jacoco:0.8.12:check (check) @ securetech-backend ---
[INFO] Analyzed bundle 'securetech-backend' with 17 classes
[INFO] All coverage checks have been met (Covered Ratio: 76% instructions, 79.5% lines >= 70% threshold).
[INFO] ------------------------------------------------------------------------
[INFO] BUILD SUCCESS
[INFO] ------------------------------------------------------------------------
```

| Métrique | Valeur Cible | Valeur Obtenue | Statut |
| :--- | :--- | :--- | :--- |
| **Nombre total de tests automatisés** | $\ge 40$ tests | **50 tests** | **SUCCÈS (100%)** |
| **Échecs / Erreurs / Ignorés** | 0 | **0** | **SUCCÈS** |
| **Couverture JaCoCo (Logique Métier & Sécurité)** | $\ge 70.0\%$ | **76.0% (Instructions) / 79.5% (Lignes)** | **SUCCÈS** |
| **Règles Firestore Zero-Trust** | `deny all` client | **`allow read, write: if false;`** | **VALIDÉ** |
| **Fuite d'informations (Stack traces)** | 0 fuite | **0 fuite (Fail-Closed uniforme)** | **VALIDÉ** |

---

## 3. Matrice Détaillée des Épreuves de Sécurité

### A. Broken Authentication & Session Management (OWASP A07:2025 / ASVS V2 & V3)
1. **Signature cryptographique forcé HS512** :
   - Signature valide $\to$ Authentification acceptée et extraction sécurisée des claims (`iss`, `aud`, `exp`, `sub`, `jti`).
   - Signature altérée ou forgée $\to$ Rejet `401 Unauthorized` immédiat.
   - Algorithme `none` (CVE-2015-9235) $\to$ Rejet catégorique côté serveur `401 Unauthorized`.
   - Token expiré $\to$ Rejet `401 Unauthorized` sans délai de grâce non autorisé.
2. **Rotation des Refresh Tokens & Détection de Réutilisation** :
   - Stockage uniquement sous forme de hash cryptographique SHA-256 dans Firestore.
   - À chaque usage, le refresh token est révoqué et un nouveau jeton est émis au sein de la famille.
   - En cas de double présentation d'un token déjà consommé (tentative de vol de session), **toute la famille de tokens de l'utilisateur est révoquée en cascade**.
3. **Politique de Mots de Passe & Anti-DoS** :
   - Hachage BCrypt avec facteur de coût $\ge 12$.
   - Longueur bornée entre 12 et 64 caractères (évite l'épuisement CPU lors du hachage de chaînes excessives).
   - Déconnexion invalidant le cookie `refreshToken` (`maxAge=0`).

### B. Contrôle d'Accès, BFLA & Anti-BOLA/IDOR (OWASP A01:2025 / API1 / API5)
1. **Broken Function Level Authorization (BFLA)** :
   - Un utilisateur avec le rôle `ROLE_CLIENT` tentant d'accéder à `/api/admin/users` reçoit un `403 Forbidden` (`CustomAccessDeniedHandler`).
   - Seul le rôle `ROLE_ADMIN` accède aux opérations d'administration.
2. **Protection Anti-BOLA / Anti-IDOR** :
   - L'endpoint `/api/users/profile` ne contient aucun identifiant utilisateur dans son URL.
   - L'identité est résolue exclusivement depuis le jeton JWT validé côté serveur via l'utilitaire `CurrentUser`.
   - L'envoi d'un paramètre externe `userId=autre_utilisateur` est ignoré.

### C. Intégrité des Données & Anti-Mass Assignment (OWASP A08:2025 / API3)
1. **Ségrégation stricte Entités ↔ DTOs** :
   - Aucun document Firestore n'est exposé directement à l'API.
   - Les DTOs d'entrée (`RegisterRequest`, `UpdateProfileRequest`) ne contiennent aucun champ de privilège (`role`, `status`, `isEmailVerified`).
   - L'injection malveillante de `{"role": "ROLE_ADMIN"}` dans le payload JSON est neutralisée par le backend, qui force strictement `ROLE_CLIENT`.

### D. Anti-Bruteforce & Concurrence NoSQL (OWASP A04:2025 / API4)
1. **Réservation Atomique d'Email (Test Multithread)** :
   - Deux threads concurrents exécutés au même instant avec la même adresse email (`CountDownLatch`).
   - La transaction Firestore sur `email_reservations/{hash}` garantit qu'**exactement 1 transaction réussit**, tandis que la seconde échoue avec un conflit `409 Conflict`.
   - Aucun compte dupliqué en base de données.
2. **Rate Limiting (Bucket4j)** :
   - Limitation à 5 requêtes par adresse IP et par compte sur les endpoints sensibles.
   - Réponse standardisée `429 Too Many Requests` avec en-tête `Retry-After`.
3. **Protection Anti-Énumération** :
   - Messages d'erreur génériques identiques (« Identifiants de connexion invalides »).
   - Exécution d'un hash BCrypt factice en cas d'email inexistant pour égaliser les temps de réponse face aux attaques par canal auxiliaire (Timing Attacks).

### E. Configuration & Défense en Profondeur (OWASP A05:2025)
1. **Règles Firestore Deny-by-Default** :
   - `firebase/firestore.rules` verrouillé avec `allow read, write: if false;` pour tout client direct.
   - Le backend s'authentifie via le compte de service / token d'administration `owner`.
2. **En-têtes HTTP Renforcés** :
   - `Content-Security-Policy: frame-ancestors 'none';`
   - `X-Frame-Options: DENY` (anti-Clickjacking)
   - `X-Content-Type-Options: nosniff` (anti-MIME Sniffing)
   - `Referrer-Policy: strict-origin-when-cross-origin`
   - `Strict-Transport-Security: max-age=31536000; includeSubDomains`
3. **Fail-Closed & Zéro Stack Trace** :
   - Toutes les exceptions interceptées par `GlobalExceptionHandler`.
   - Chaque réponse d'erreur retourne un JSON épuré avec un identifiant de corrélation unique (`correlationId`) et son en-tête `X-Correlation-Id`.

---

## 4. Répartition de la Couverture JaCoCo

```text
Couverture par Package (Business Logic & Security) :
├── com.securetech.users.controller   : 80%
├── com.securetech.users.service      : 80% (79.5% lines)
├── com.securetech.auth.service       : 76% (78.1% lines)
├── com.securetech.security           : 73% (74.6% lines)
└── com.securetech.auth.controller    : 73% (81.2% lines)

TOTAL BUNDLE ANALYSÉ : 76% Instructions / 79.5% Lignes (Seuil minimum : 70.0%)
```

---

## 5. Conclusion de la Phase 4

La **Phase 4** est **pleinement validée et conforme aux exigences académiques et industrielles**. Le socle commun, le module d'authentification et le module utilisateur disposent désormais d'une suite de tests complète, robuste et automatisée, prête pour l'intégration continue et la livraison aux Personnes 2 et 3.
