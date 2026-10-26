# SecureTech — Plateforme E-Commerce avec Sécurité Exemplaire (AppSec)

Boutique en ligne sécurisée de produits électroniques conçue dans le cadre du module **« Sécurité des applications et des services » (FST Marrakech, IRISI 3)**.

Le système met en œuvre une démarche rigoureuse d'ingénierie de sécurité logicielle : architecture Zéro-Trust, Deny-by-Default, absence totale de secrets dans le code, défense en profondeur, protection contre le Top 10 OWASP / API Security, et persistance sécurisée Firestore.

---

## 1. Prérequis Système

| Outil | Version Minimale | Vérification |
| :--- | :--- | :--- |
| **Java JDK** | `21` (LTS) | `java -version` |
| **Apache Maven** | `3.9+` | `mvn -version` |
| **Node.js** | `20+` (LTS) | `node -v` |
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
- `FIRESTORE_EMULATOR_HOST=localhost:8085` (permet de développer et tester sans compte cloud)
- `JWT_SECRET=...` (clé secrète >= 512 bits)
- `INITIAL_ADMIN_EMAIL=admin@securetech.local`
- `INITIAL_ADMIN_PASSWORD=ChangeMe123!SecureTechAdmin#2026`

---

## 3. Démarrage de l'Environnement Local

### Étape 1 : Lancer l'Émulateur Firestore
L'émulateur permet d'exécuter la base Firestore en local sans coût, sans latence et en testant les règles `firestore.rules`.
```bash
cd firebase
firebase emulators:start --only firestore
```
* Firestore Emulator écoute sur : `http://127.0.0.1:8085`
* Interface graphique Firestore UI : `http://127.0.0.1:4000`

### Étape 2 : Lancer le Backend Spring Boot
Dans un nouveau terminal :
```bash
cd backend
mvn spring-boot:run
```
* L'API démarre sur : `http://localhost:8080`
* Documentation Swagger / OpenAPI (profil `dev` uniquement) : `http://localhost:8080/swagger-ui/index.html`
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

## 4. Exécution des Tests de Sécurité

Les tests automatisés incluent les tests unitaires, les tests de sécurité (Spring Security Test / REST Assured) et le contrôle de couverture JaCoCo ($\ge 70\%$) :
```bash
cd backend
mvn clean verify
```

Pour exécuter les tests d'intégration directement contre l'émulateur Firestore :
```bash
firebase emulators:exec --only firestore "mvn clean verify -f backend/pom.xml"
```

---

## 5. Documentation de Sécurité & Architecture

- **Modèle de Menaces (STRIDE)** : [`docs/threat-model/auth-users-stride.md`](file:///c:/Users/abdessamad/Documents/securetech/docs/threat-model/auth-users-stride.md)
- **Diagramme de Flux de Données (DFD)** : [`docs/threat-model/data-flow-diagram.md`](file:///c:/Users/abdessamad/Documents/securetech/docs/threat-model/data-flow-diagram.md)
- **Modèle de Données NoSQL Firestore** : [`docs/architecture/data-model.md`](file:///c:/Users/abdessamad/Documents/securetech/docs/architecture/data-model.md)
- **Matrice des Exigences de Sécurité** : [`docs/security/security-requirements-matrix.md`](file:///c:/Users/abdessamad/Documents/securetech/docs/security/security-requirements-matrix.md)
- **Checklist Secure Coding** : [`docs/security/secure-coding-checklist.md`](file:///c:/Users/abdessamad/Documents/securetech/docs/security/secure-coding-checklist.md)
- **Politique de Détection Gitleaks** : [`devops/security/.gitleaks.toml`](file:///c:/Users/abdessamad/Documents/securetech/devops/security/.gitleaks.toml)
