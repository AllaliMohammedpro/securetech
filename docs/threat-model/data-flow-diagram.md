# SecureTech — Diagramme de Flux de Données (DFD) & Frontières de Confiance

Ce document détaille les frontières de confiance (*Trust Boundaries*) et les flux de données entre les différents composants de l'application SecureTech.

---

## 1. Diagramme de Flux de Données (DFD Niveau 1)

```mermaid
graph TD
    %% ==========================================
    %% ACTEURS ET CLIENTS (Zone Non Fiable)
    %% ==========================================
    subgraph TB_UNTRUSTED["Frontière Non Fiable (Navigateur Client / Internet)"]
        User["Utilisateur / Attaquant"]
        ReactApp["Application Frontend React (Vite)
        - AUCUN SDK Firebase
        - Access Token en mémoire
        - Cookie Refresh HttpOnly/Strict"]
    end

    %% ==========================================
    %% DMZ / REVERSE PROXY / FILTRES (Zone Contrôlée)
    %% ==========================================
    subgraph TB_BACKEND["Frontière de Confiance Applicative (Spring Boot 3 - Backend)"]
        direction TB
        
        SecFilter["Spring Security Filter Chain
        1. SecurityHeadersFilter (CSP, HSTS, etc.)
        2. CorsFilter (Origines autorisées)
        3. RateLimitingFilter (Bucket4j anti-DoS)
        4. JwtAuthenticationFilter (Validation RS256/HS512)
        5. Deny-By-Default Enforcer"]
        
        GlobalHandler["GlobalExceptionHandler (@RestControllerAdvice)
        - Fail-Closed
        - Masquage des exceptions internes
        - Corrélation traceId"]
        
        subgraph CONTROLLERS["Contrôleurs REST (Validation & DTOs)"]
            AuthController["AuthController (/api/auth)
            - Register / Login / Logout
            - Refresh Token Rotation"]
            
            UserController["UserController (/api/users)
            - Profil personnel (anti-IDOR)
            - Gestion Admin (@PreAuthorize)"]
        end
        
        subgraph SERVICES["Services Métier & Transactions"]
            AuthService["AuthService
            - BCrypt (cost >= 12)
            - Anti-énumération (fake hash)
            - Lockout temporaire"]
            
            UserService["UserService
            - Règles de non-rétrogradation Admin
            - Optimistic Locking (version)"]
        end
        
        subgraph REPOSITORIES["Accès Firestore Typé"]
            FirestoreService["FirestoreRepository
            - Requêtes typées uniquement
            - Transactions atomiques
            - Pagination avec curseur borné"]
        end
    end

    %% ==========================================
    %% PERSISTANCE (Zone Données Sécurisées)
    %% ==========================================
    subgraph TB_DATABASE["Frontière de Données Sécurisée (Firestore Cloud / Émulateur)"]
        RulesEnforcer["firestore.rules
        (allow read, write: if false)
        Rejet direct 100% de tout client"]
        
        FirestoreStore["Collections Firestore
        - users (données sans hash exposé)
        - email_reservations (unicité stricte)
        - refresh_tokens (hash SHA-256 uniquement)
        - security_audit_logs (piste immuable)"]
    end

    %% ==========================================
    %% FLUX DE DONNEES
    %% ==========================================
    User -->|1. Requête HTTPS| ReactApp
    ReactApp -->|2. Requête API REST + Cookie HttpOnly| SecFilter
    
    SecFilter -->|3. Requête validée| AuthController
    SecFilter -->|3. Requête validée| UserController
    
    AuthController -->|4. DTO validé Bean Validation| AuthService
    UserController -->|4. DTO validé Bean Validation| UserService
    
    AuthService -->|5. Transactions atomiques| FirestoreService
    UserService -->|5. Transactions atomiques| FirestoreService
    
    FirestoreService -->|6. Admin SDK (gRPC / TLS)| RulesEnforcer
    RulesEnforcer -->|7. Accès autorisé exclusivement par Service Account| FirestoreStore
    
    GlobalHandler -.->|Interception et masquage d'erreur| SecFilter
```

---

## 2. Description des Frontières de Confiance (*Trust Boundaries*)

1. **Frontière 1 : Navigateur Web (Client)**
   - L'environnement client est considéré comme **totalement compromis ou hostile** (accès inspecteur, plugins malveillants, attaques XSS potentielles).
   - *Règle* : Aucune logique d'autorisation n'est déléguée au front. L'Access Token n'est jamais stocké dans le `localStorage` ou `sessionStorage`. Le Refresh Token est inaccessible en JavaScript (`HttpOnly; Secure; SameSite=Strict`).

2. **Frontière 2 : Point d'Entrée API Spring Boot**
   - L'API expose un modèle **Deny-by-default**.
   - Tout flux entrant passe obligatoirement par la chaîne de filtres : protection CORS, rate limiting préventif, validation cryptographique du token JWT, et validation stricte des payloads entrants (Jakarta Bean Validation).

3. **Frontière 3 : Couche de Persistance Firestore**
   - Le moteur Firestore est configuré avec la règle `allow read, write: if false;`.
   - Tout accès externe direct (via SDK JS ou REST direct depuis un attaquant ayant extrait l'URL du projet) est rejeté immédiatement au niveau de l'infrastructure Google Cloud.
   - Seul le backend, authentifié par son compte de service (IAM avec principe de moindre privilège) ou par l'hôte d'émulateur en dev, est habilité à émettre des requêtes gRPC authentifiées.
