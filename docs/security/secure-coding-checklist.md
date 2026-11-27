# SecureTech — Checklist de Revue Secure Coding (AppSec)

Cette checklist doit être validée avant la fusion de toute Pull Request et à chaque étape de livraison. Elle s'inspire directement du standard **OWASP ASVS v4.0** et des directives de sécurité pour Spring Boot 3, React et Firestore.

---

## 1. Secrets et Gestion des Clés
- [ ] **Zéro secret dans le code** : Aucun mot de passe, clé d'API, chaîne secrète JWT ou clé de compte de service n'est hardcodé.
- [ ] **Fichier de compte de service Firebase** : Le fichier JSON n'est jamais présent dans le dépôt Git et est couvert par `.gitignore` et `.gitleaks.toml`.
- [ ] **Variables d'environnement** : Toutes les valeurs sensibles sont injectées via variables d'environnement (`.env` local, masqué en prod).
- [ ] **Gitleaks** : Le hook pre-commit a scanné le commit sans détecter d'anomalie.

## 2. Authentification & Gestion des Mots de Passe
- [ ] **Hachage robuste** : Mots de passe hashés avec `BCryptPasswordEncoder` avec facteur de coût $\ge 12$.
- [ ] **Politique de mot de passe** : Longueur minimale de 12 caractères, complexité (majuscule, minuscule, chiffre, symbole), limitation à 64 caractères (anti-DoS BCrypt).
- [ ] **Protection contre l'énumération d'utilisateurs** : Messages d'erreur génériques et uniformes (`"Identifiants invalides"`) pour le login et la réinitialisation ; temporisation factice si l'utilisateur n'existe pas.
- [ ] **Verrouillage temporaire (Anti-Bruteforce)** : Blocage du compte après 5 tentatives échouées pendant 15 minutes, avec persistance dans Firestore.
- [ ] **Limitation de débit (Rate Limiting)** : Application de Bucket4j sur `/api/auth/**` (par IP et par compte).

## 3. Tokens JWT & Sessions
- [ ] **Access Token court** : Durée de vie $\le 15$ minutes, stocké en mémoire React (jamais dans `localStorage` ni `sessionStorage`).
- [ ] **Algorithme JWT forcé** : Algorithme validé côté serveur (refus strict de `none` et de toute confusion d'algorithme).
- [ ] **Validation stricte des claims** : `exp`, `iss`, `aud`, `sub` et `jti` systématiquement contrôlés.
- [ ] **Refresh Token rotatif et hashé** : Stocké exclusivement sous forme de hash (SHA-256) dans Firestore ; rotation à chaque appel ; détection de rejeu révoquant la famille entière de tokens.
- [ ] **Cookie Refresh Token** : Drapeaux `HttpOnly; Secure; SameSite=Strict` appliqués.

## 4. Contrôle d'Accès & Autorisations
- [ ] **Deny-By-Default** : `anyRequest().authenticated()` ou `denyAll()` par défaut dans Spring Security.
- [ ] **Endpoints publics restreints** : Seuls les endpoints strictement publics sont explicitement autorisés dans `SecurityFilterChain`.
- [ ] **Contrôle d'accès basé sur les rôles (RBAC)** : `@PreAuthorize("hasRole('ADMIN')")` sur toute opération sensible.
- [ ] **Anti-IDOR / Anti-BOLA** : Validation systématique que l'utilisateur connecté est le propriétaire de la ressource demandée (ou possède le rôle ADMIN).
- [ ] **Règles métier immuables** : Impossibilité pour un admin de se supprimer, se désactiver ou rétrograder le dernier admin du système (exécuté dans une transaction atomique).

## 5. Firebase & Firestore
- [ ] **Règles Firestore client = 100% refusées** : `allow read, write: if false;` testé et vérifié sur l'émulateur.
- [ ] **Aucun SDK client dans React** : Le frontend ne dialogue qu'avec l'API Spring Boot.
- [ ] **Transactions ACID pour l'intégrité NoSQL** : Unicité d'email via collection `email_reservations` dans une transaction atomique.
- [ ] **Verrouillage optimiste** : Champ `version` vérifié et incrémenté lors des modifications concurrentes.
- [ ] **Requêtes typées** : Requêtes Firestore construites exclusivement avec l'API typée (`whereEqualTo`), sans concaténation ni injection de nom de champ non filtré.

## 6. Protection des Données & Gestion des Erreurs
- [ ] **Fail-Closed & Global Exception Handler** : `@RestControllerAdvice` masquant 100% des détails internes et stack traces.
- [ ] **Identifiant de corrélation (MDC / traceId)** : Présent dans chaque log et chaque réponse d'erreur HTTP.
- [ ] **Pas de Mass Assignment** : Utilisation stricte de DTOs d'entrée avec Bean Validation (`@Valid`, `@NotNull`, `@Size`, `@Pattern`).
- [ ] **Pas de fuite d'informations (Data Minimization)** : Les DTOs de sortie n'exposent jamais `passwordHash`, `tokenHash`, `failedLoginAttempts`, etc.

## 7. En-têtes HTTP & Frontend
- [ ] **En-têtes de sécurité** : HSTS, CSP (Content Security Policy), X-Content-Type-Options: nosniff, X-Frame-Options: DENY, Referrer-Policy, Permissions-Policy.
- [ ] **CORS strict** : Origines explicites (`http://localhost:5173`), jamais de wildcard `*`.
- [ ] **Anti-XSS dans React** : Jamais de `dangerouslySetInnerHTML` sans sanitisation explicite.
