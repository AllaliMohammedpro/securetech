# SecureTech — Modélisation des Menaces STRIDE (Auth & Users)

Ce document établit le modèle de menace formel selon la méthodologie **STRIDE** (Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, Elevation of Privilege) pour le périmètre **Authentification & Gestion des Utilisateurs**, avec un focus approfondi sur les risques propres à l'intégration **Firebase / Firestore**.

---

## 1. Périmètre & Acteurs

- **Client Web (React)** : Navigateur non fiable (Untrusted Boundary).
- **Backend API (Spring Boot 3)** : Zone de confiance applicative (Trusted Zone).
- **Firestore Database (Google Cloud / Émulateur)** : Zone de persistance NoSQL (Trusted Storage Zone).
- **Acteurs** :
  - `Visiteur anonyme` (non authentifié)
  - `Utilisateur CLIENT` (authentifié)
  - `Administrateur ADMIN` (authentifié avec privilèges élevés)
  - `Attaquant externe` (Internet, tentant de compromettre le système)

---

## 2. Analyse des Menaces STRIDE & Contre-Mesures

### S — Spoofing (Usurpation d'identité)

| ID Menace | Scénario d'Attaque | Risque | Contre-Mesures Implémentées |
| :--- | :--- | :--- | :--- |
| **TH-S-01** | Attaque par force brute / credential stuffing sur `/api/auth/login`. | Élevé | Rate Limiting Bucket4j par IP et par compte + Verrouillage de compte après 5 échecs consécutifs pendant 15 min. |
| **TH-S-02** | Falsification de JWT ou signature affaiblie (attaque algorithm `none`, clé HMAC faible). | Critique | Signature robuste avec clé d'entropie $\ge 512$ bits ou RSA ; algorithme forcé et validé côté serveur ; rejet strict de `none`. |
| **TH-S-03** | Vol et rejeu d'un Refresh Token (Session Hijacking). | Élevé | Refresh Token à usage unique avec **rotation automatique** et **détection de rejeu**. Si un token déjà consommé est réutilisé, **toute la famille de sessions est instantanément révoquée**. Stockage en cookie `HttpOnly; Secure; SameSite=Strict`. |
| **TH-S-04** | Usurpation via vol du compte de service Firebase (Service Account Key Leak). | Catastrophique | Clé JSON exclue du repo (`.gitignore`), scan pre-commit Gitleaks, principe du moindre privilège IAM, pas de compte de service en dev/test (utilisation exclusive de l'émulateur). |

---

### T — Tampering (Altération des données)

| ID Menace | Scénario d'Attaque | Risque | Contre-Mesures Implémentées |
| :--- | :--- | :--- | :--- |
| **TH-T-01** | Mass Assignment : le client injecte `role: "ROLE_ADMIN"` lors de l'inscription ou de la mise à jour du profil. | Critique | DTOs dédiés stricts (`RegisterRequest`, `UpdateProfileRequest`) sans champ `role` ; mapping explicite vers l'entité sans désérialisation aveugle. |
| **TH-T-02** | Modification concurrente écrasant des modifications critiques (Race Condition). | Moyen | Verrouillage optimiste avec champ `version` vérifié et incrémenté dans une transaction Firestore atomique. |
| **TH-T-03** | Modification directe des données Firestore depuis le client en contournant le backend. | Catastrophique | `firestore.rules` configuré en `allow read, write: if false;` pour toute requête client externe. Aucun SDK client n'est présent dans le frontend. |
| **TH-T-04** | Altération du rôle d'un administrateur par lui-même ou suppression du dernier admin. | Élevé | Transaction atomique vérifiant qu'un administrateur ne peut pas modifier ses propres privilèges et qu'il reste au moins un `ADMIN` actif. |

---

### R — Repudiation (Répudiation des actions)

| ID Menace | Scénario d'Attaque | Risque | Contre-Mesures Implémentées |
| :--- | :--- | :--- | :--- |
| **TH-R-01** | Un administrateur désactive un utilisateur ou modifie un rôle sans preuve traçable. | Élevé | Collection `security_audit_logs` immuable enregistrant : acteur, IP, horodatage, action, correlationId, sans jamais stocker de données sensibles. |
| **TH-R-02** | Impossibilité de corréler un incident de sécurité entre le frontend et le backend. | Moyen | Génération d'un `correlationId` (UUID) propagé dans le MDC (Mapped Diagnostic Context) de Logback et renvoyé dans chaque réponse HTTP. |

---

### I — Information Disclosure (Divulgation d'informations)

| ID Menace | Scénario d'Attaque | Risque | Contre-Mesures Implémentées |
| :--- | :--- | :--- | :--- |
| **TH-I-01** | Énumération d'utilisateurs sur le login ou le mot de passe oublié. | Élevé | Messages d'erreur génériques identiques (`"Identifiants invalides"`) et temps de réponse constant via hachage factice de mot de passe en cas d'utilisateur inexistant. |
| **TH-I-02** | Fuite de stack traces, erreurs SQL/NoSQL internes ou détails Firestore. | Élevé | `@RestControllerAdvice` avec gestion d'erreur centralisée (Fail-Closed). Seul un code d'erreur applicatif et un `correlationId` sont renvoyés au client. |
| **TH-I-03** | Fuite des hashes de mots de passe ou des tokens dans les réponses API. | Critique | DTOs de réponse (`UserResponse`, etc.) ne contenant jamais `passwordHash`, `tokenHash` ni de champs d'état interne. |
| **TH-I-04** | Fuite de données via l'API Swagger/OpenAPI en production. | Moyen | Swagger UI et l'endpoint `/v3/api-docs` sont automatiquement désactivés sur le profil `prod` (`springdoc.api-docs.enabled=false`). |
| **TH-I-05** | Exposition de données sensibles dans les logs d'application. | Élevé | Filtres de masquage Logback : interdiction d'inscrire des mots de passe, tokens ou numéros de carte dans les logs. |

---

### D — Denial of Service (Déni de service)

| ID Menace | Scénario d'Attaque | Risque | Contre-Mesures Implémentées |
| :--- | :--- | :--- | :--- |
| **TH-D-01** | DoS par épuisement CPU via calcul de hachage BCrypt sur des mots de passe démesurément longs (ex. 1 Mo). | Élevé | Validation de longueur maximale stricte (`@Size(max = 64)`) sur tous les champs de mot de passe avant tout appel au `BCryptPasswordEncoder`. |
| **TH-D-02** | Épuisement des ressources Firestore par requêtes de listing massives (coûts & DoS). | Élevé | Pagination obligatoire bornée (`limit` max imposée côté serveur, ex. 50 éléments par page) avec navigation par curseur. Interdiction absolue de scanner une collection complète. |
| **TH-D-03** | Inondation de requêtes d'authentification (Flooding). | Élevé | Bucket4j Rate Limiting appliqué en amont dans la chaîne de filtres Spring Security. |

---

### E — Elevation of Privilege (Élévation de privilèges)

| ID Menace | Scénario d'Attaque | Risque | Contre-Mesures Implémentées |
| :--- | :--- | :--- | :--- |
| **TH-E-01** | BFLA (Broken Function Level Authorization) : un simple CLIENT accède à `/api/admin/users`. | Critique | `SecurityFilterChain` deny-by-default + `@PreAuthorize("hasRole('ADMIN')")` sur tous les contrôleurs administratifs. |
| **TH-E-02** | BOLA / IDOR : un utilisateur modifie les données du profil d'un autre utilisateur en changeant l'UUID dans l'URL. | Critique | L'identité du demandeur est extraite exclusivement du `SecurityContext` (JWT validé). Un CLIENT ne peut modifier que sa propre ressource (`#id == authentication.principal.id`). |
| **TH-E-03** | Inscription concurrente avec le même email permettant une collision de compte. | Élevé | Unicité garantie par transaction atomique Firestore sur `email_reservations/{sha256}`. |
