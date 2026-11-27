# SecureTech — Plateforme E-Commerce avec Sécurité Exemplaire (AppSec & DevSecOps)

Boutique en ligne sécurisée de produits électroniques conçue dans le cadre du module **« Sécurité des applications et des services » (FST Marrakech, IRISI 3)**.

Le système met en œuvre une démarche rigoureuse d'ingénierie de sécurité logicielle : architecture Zéro-Trust, Deny-by-Default, absence totale de secrets dans le code, défense en profondeur, protection contre le Top 10 OWASP / API Security, persistance Firestore sécurisée, et une **pipeline CI/CD DevSecOps V2** avec barrières de sécurité automatisées.

---

## 1. Prérequis Système

| Outil | Version Recommandée | Vérification |
| :--- | :--- | :--- |
| **Java JDK** | `17` ou `21` (LTS) | `java -version` |
| **Apache Maven** | `3.9+` ou Maven Wrapper (`./mvnw`) | `mvn -version` |
| **Node.js** | `20+` / `24` (LTS) | `node -v` |
| **npm** | `10+` | `npm -v` |
| **Firebase CLI** | `13+` | `firebase --version` |

---

## 2. Installation & Configuration

### A. Cloner le projet et initialiser les hooks de sécurité
```bash
# 1. Cloner la branche develop
git clone -b develop https://github.com/AllaliMohammedpro/securetech.git
cd securetech

# 2. Installer le hook pre-commit de détection de secrets (Gitleaks)
# Sur Linux / macOS :
bash devops/scripts/install-hooks.sh
# Sur Windows PowerShell :
powershell -ExecutionPolicy Bypass -File devops/scripts/install-hooks.ps1
```

### B. Configurer les variables d'environnement
```bash
# Copier le gabarit vers le fichier local .env (ce fichier est ignoré par Git)
cp .env.example .env
```
Les variables clés configurées dans `.env` :
- `SPRING_PROFILES_ACTIVE=dev`
- `FIREBASE_PROJECT_ID=securitetech`
- `FIRESTORE_EMULATOR_HOST=localhost:8085` (développement et tests locaux sans compte Cloud payant)
- `JWT_SECRET=...` (clé secrète >= 512 bits)
- `INITIAL_ADMIN_EMAIL=admin@securetech.local`
- `INITIAL_ADMIN_PASSWORD=ChangeMe123!SecureTechAdmin#2026`

---

## 3. Démarrage de l'Environnement Local

### Étape 1 : Lancer l'Émulateur Firestore
```bash
cd firebase
firebase emulators:start --only firestore
```
* Firestore Emulator : `http://127.0.0.1:8085`
* Interface graphique Firestore UI : `http://127.0.0.1:4000`

### Étape 2 : Lancer le Backend Spring Boot
Depuis la racine du projet :
```bash
cd backend
./mvnw spring-boot:run
```
*(Sur Windows PowerShell, utiliser `.\mvnw.cmd spring-boot:run`)*
* L'API démarre sur : `http://localhost:8080`
* Endpoint de statut CI : `http://localhost:8080/api/status`
* Documentation Swagger / OpenAPI (profil `dev`) : `http://localhost:8080/swagger-ui/index.html`
* Healthcheck Actuator : `http://localhost:8080/actuator/health`

### Étape 3 : Lancer le Frontend React (Vite)
Dans un nouveau terminal :
```bash
cd frontend
npm install
npm run dev
```
* L'application web démarre sur : `http://localhost:5173`
* Les requêtes `/api` sont automatiquement redirigées par le proxy Vite vers `http://localhost:8080`.

---

## 4. Pipeline DevSecOps V2 & Contrôles de Sécurité

Le workflow GitHub Actions (`.github/workflows/ci-v2.yml`) s'exécute automatiquement sur les pushs et Pull Requests :

```text
Push / Pull Request
  ├── 1. Backend        : Compilation Maven & Exécution des tests JUnit
  ├── 2. Frontend       : Build Vite & Tests avec couverture Vitest
  ├── 3. Gitleaks       : Détection des secrets dans l'historique Git
  ├── 4. SonarQube      : Analyse SAST & validation du Quality Gate
  ├── 5. Dependency-Check: Analyse des CVE (Maven & npm) avec seuil CVSS < 9.0
  └── 6. Security Gate  : Validation globale stricte de tous les contrôles
```

Pour exécuter les tests localement :
```bash
# Tests Backend & Couverture JaCoCo
cd backend
./mvnw clean verify

# Tests Frontend & Couverture Vitest
cd frontend
npm run test:coverage
```

---

## 5. Documentation de Sécurité & Architecture

- **Modèle de Menaces (STRIDE)** : [`docs/threat-model/auth-users-stride.md`](docs/threat-model/auth-users-stride.md)
- **Diagramme de Flux de Données (DFD)** : [`docs/threat-model/data-flow-diagram.md`](docs/threat-model/data-flow-diagram.md)
- **Modèle de Données NoSQL Firestore** : [`docs/architecture/data-model.md`](docs/architecture/data-model.md)
- **Matrice des Exigences de Sécurité** : [`docs/security/security-requirements-matrix.md`](docs/security/security-requirements-matrix.md)
- **Checklist Secure Coding** : [`docs/security/secure-coding-checklist.md`](docs/security/secure-coding-checklist.md)
- **Documentation Pipeline V1** : [`docs/pipeline-v1.md`](docs/pipeline-v1.md)
- **Documentation Pipeline V3** : [Docker, Trivy, staging temporaire et publication GHCR](docs/pipeline-v3.md)
- **Documentation des contrôles V2 conservés** : [`docs/pipeline-v2.md`](docs/pipeline-v2.md)
