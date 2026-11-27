# Rapport de Sécurité Frontend — Phase 5 (React + AppSec Hardening)

> **Projet :** SecureTech — E-Commerce Haute Sécurité  
> **Cadre :** FST Marrakech — IRISI 3 — Module « Sécurité des applications et des services »  
> **Date d'évaluation :** 21 Octobre 2026  
> **Auteur :** Équipe AppSec SecureTech  
> **Statut :** Conforme aux exigences ASVS v4.0 Niveau 2  

---

## 1. Résumé Exécutif

La Phase 5 a porté sur la refonte et le durcissement applicatif complet de l'interface utilisateur web (React 18 + Vite). Contrairement aux applications web classiques qui stockent les jetons JWT dans le `localStorage` ou le `sessionStorage`, SecureTech applique une architecture **Zero-Storage Client-Side** pour neutraliser tout risque d'exfiltration de session par injection XSS.

---

## 2. Principes Fondamentaux d'Architecture et Mesures de Sécurité

### 2.1. Stockage des Jetons en Mémoire (In-Memory Access Token)
- **Constat de menace :** Le `localStorage` et le `sessionStorage` sont lisibles par tout script JavaScript s'exécutant dans le contexte de la page. Si une faille XSS (même mineure ou via une dépendance compromise) survient, les tokens stockés localement sont immédiatement volés.
- **Solution SecureTech :**
  - L'Access Token (durée de vie courte : 15 minutes) est conservé **strictement dans une variable JavaScript en mémoire** dans le module `frontend/src/services/api.js`.
  - Aucune persistance dans les storages du navigateur (`localStorage.getItem('token')` retourne `null`).
  - Au rechargement de la page (F5), l'application exécute automatiquement une requête silencieuse `/api/auth/refresh` pour récupérer un nouveau token sans déconnecter l'utilisateur légitime.

### 2.2. Cookie HttpOnly pour le Refresh Token
- Le jeton de rafraîchissement (durée 7 jours avec rotation automatique) est véhiculé dans un cookie HTTP configuré avec les attributs stricts :
  - `HttpOnly` : Empêche toute lecture par JavaScript (`document.cookie` ne contient pas le refresh token).
  - `Secure` : Transmis exclusivement sur canal chiffré TLS/HTTPS.
  - `SameSite=Strict` : Bloque toute transmission lors de requêtes cross-site (protection totale anti-CSRF).
  - `Path=/api/auth` : Le cookie n'est envoyé qu'aux endpoints d'authentification pertinents.

### 2.3. Intercepteur Axios Résilient & File d'Attente de Rafraîchissement
- En cas d'expiration de l'Access Token (code HTTP 401), l'intercepteur Axios intercepte l'erreur, met en pause les requêtes concurrentes dans une file (`failedQueue`), déclenche `/api/auth/refresh`, met à jour le token en mémoire et rejoue automatiquement toutes les requêtes en suspens.
- Si le refresh échoue (session révoquée ou altérée), l'utilisateur est déconnecté proprement et redirigé vers `/login`.

### 2.4. Isolation Complète de Firestore (Zéro SDK Client)
- **Règle absolue :** Aucun SDK Firebase (`firebase`, `@firebase/*`) n'est présent dans le `package.json` ni dans le bundle JavaScript compilé (`dist/assets/*.js`).
- Le frontend n'a aucune connexion directe avec Google Cloud / Firebase.
- L'intégralité des flux transite par les contrôleurs Spring Boot, sous le contrôle des filtres Spring Security, Bucket4j et du validateur Hibernate.
- Les règles `firestore.rules` verrouillent tout accès non-serveur (`allow read, write: if false;`).

### 2.5. Prévention Anti-Énumération et Anti-Bruteforce
- **Formulaire de connexion (`Login.jsx`) :** Message générique « Identifiants invalides » en cas d'échec, sans divulguer si l'email existe ou si le mot de passe est faux.
- Gestion explicite du code HTTP `429 Too Many Requests` avec affichage d'un avertissement temporisé.
- Normalisation systématique des adresses email (`trim().toLowerCase()`) avant transmission.
- Attribut `maxLength={64}` sur les champs mot de passe pour prévenir les attaques par déni de service (DoS) sur le calcul de hachage BCrypt.

### 2.6. Politique de Mot de Passe & Jauge Dynamique OWASP ASVS
- Le composant `Register.jsx` et l'onglet Sécurité de `Profile.jsx` intègrent une jauge de robustesse interactive avec critères explicites :
  1. Longueur minimale : 12 caractères (conforme ASVS v4.0)
  2. Longueur maximale : 64 caractères (protection DoS)
  3. Présence d'au moins 1 majuscule et 1 minuscule
  4. Présence d'au moins 1 chiffre
  5. Présence d'au moins 1 caractère spécial
- Validation côté client pour le confort utilisateur, **doublée d'une validation inviolable côté serveur** via `@Pattern` et Bean Validation.

### 2.7. Contrôle d'Accès par Rôle (RBAC) & Routes Protégées
- Composant `ProtectedRoute.jsx` :
  - Vérification de l'authentification active (redirection vers `/login` avec préservation de la route cible).
  - Vérification du rôle requis (`ROLE_ADMIN` vs `ROLE_CLIENT`).
  - Redirection immédiate vers la page dédiée `/forbidden` (HTTP 403) en cas de privilèges insuffisants.

### 2.8. Console d'Administration & Invariante du Dernier Administrateur
- Composant `UsersManagement.jsx` :
  - Gestion des rôles et statuts de compte (`ACTIVE`, `SUSPENDED`).
  - Modale de confirmation personnalisée sans boîte de dialogue native bloquante.
  - Mise en évidence visuelle et blocage de l'action de suspension / rétrogradation si l'utilisateur ciblé est le dernier administrateur actif du système.

### 2.9. Droit à l'Oubli RGPD & Suppression Sécurisée
- Dans `Profile.jsx`, l'onglet Suppression de Compte implémente une modal de ré-authentification exigeant la saisie du mot de passe actuel avant toute requête `DELETE /api/users/me`, prévenant les suppressions accidentelles ou par usurpation de session locale.

---

## 3. Matrice de Traçabilité des Exigences Frontend

| Exigence | Contrôle Implémenté | Fichier(s) Source | Statut |
| :--- | :--- | :--- | :---: |
| **Pas de token dans localStorage** | Access token géré via variable de closure `accessToken` | `frontend/src/services/api.js` | ✅ Conforme |
| **Refresh token sécurisé** | Cookie HttpOnly, Secure, SameSite=Strict émis par Spring Boot | `backend/AuthController.java` | ✅ Conforme |
| **Refresh silencieux transparent** | Intercepteur `axios.interceptors.response` avec queue | `frontend/src/services/api.js` | ✅ Conforme |
| **Zéro SDK Firebase client** | Bundling Vite vérifié : aucune dépendance Firebase | `frontend/package.json` | ✅ Conforme |
| **Pas de XSS via injection** | Aucun usage de `dangerouslySetInnerHTML`, fonction `sanitizeHtml` | Tout le frontend | ✅ Conforme |
| **Garde de routes RBAC** | `ProtectedRoute` avec distinction `/forbidden` vs `/login` | `frontend/src/routes/ProtectedRoute.jsx` | ✅ Conforme |
| **Validation mot de passe client** | Jauge interactive 5 critères conforme ASVS 12-64 car. | `Register.jsx`, `Profile.jsx` | ✅ Conforme |
| **Gestion HTTP 429** | Feedback spécifique temporisé pour l'utilisateur | `Login.jsx`, `api.js` | ✅ Conforme |
| **Piste d'audit / Correlation** | Affichage de l'ID de corrélation (`correlationId`) sur erreurs | Tous les formulaires | ✅ Conforme |
| **Invariante dernier admin** | Désactivation dynamique des boutons de suspension du dernier admin | `UsersManagement.jsx` | ✅ Conforme |

---

## 4. Vérification du Bundle de Production

```bash
vite v5.4.21 building for production...
transforming...
✓ 1641 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                   1.08 kB │ gzip:  0.59 kB
dist/assets/index-BVKMzAJ5.css   11.18 kB │ gzip:  3.12 kB
dist/assets/index-BNH6tiWd.js   285.13 kB │ gzip: 86.68 kB
✓ built in 34.51s
```

- **Taille totale gzippée :** ~87 kB de JavaScript (bundle ultra-léger, aucune bibliothèque lourde non auditée).
- **Audit des dépendances :** Seules les dépendances fondamentales (`react`, `react-dom`, `react-router-dom`, `axios`, `lucide-react`) sont embarquées.
