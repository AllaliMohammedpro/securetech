# SecureTech — Plateforme E-Commerce avec Sécurité Exemplaire (AppSec & DevSecOps)

Préparation V4 sur `feature/devsecops` : [staging AWS privé, ZAP, métriques et audit 5W](docs/pipeline-v4.md). Le catalogue du staging est connecté à Firestore après configuration de son accès chiffré.

Boutique en ligne sécurisée de produits électroniques conçue dans le cadre du module **« Sécurité des applications et des services »**.

Le système met en œuvre une démarche rigoureuse d'ingénierie de sécurité logicielle : architecture Zéro-Trust, Deny-by-Default, absence totale de secrets dans le code, défense en profondeur, protection contre le Top 10 OWASP / API Security, persistance Firestore sécurisée, et une **pipeline CI/CD DevSecOps V2** avec barrières de sécurité automatisées.

---

## 1. Prérequis

| Outil | Version | Vérification |
| :--- | :--- | :--- |
| **Java JDK** | `17` ou plus | `java -version` |
| **Node.js** | `20` ou plus (`24` recommandé) | `node -v` |
| **npm** | `10` ou plus | `npm -v` |
| **Firebase CLI**  | `13` ou plus | `firebase --version` |

Maven n'est pas à installer : le projet contient son propre Maven (`mvnw`).

---

## 2. Lancer le projet (démarrage rapide)

Il faut **3 choses** qui tournent en même temps, chacune dans son propre terminal : la base de données, le backend, le frontend.

### Étape 0 — Récupérer le projet et configurer `.env` (une seule fois)

```bash
git clone -b develop https://github.com/AllaliMohammedpro/securetech.git
cd securetech

# Hook pre-commit qui bloque l'envoi de secrets (Gitleaks)
bash devops/scripts/install-hooks.sh                                   # Linux / macOS / Git Bash
powershell -ExecutionPolicy Bypass -File devops/scripts/install-hooks.ps1   # Windows
```

Depuis la racine du projet :

```bash
# Linux / macOS / Git Bash
cp .env.example .env
```
```powershell
# Windows PowerShell
Copy-Item .env.example .env
```

Le fichier `.env` est **ignoré par Git** : il ne part jamais sur GitHub. Ne mettez jamais de vrai secret dans `.env.example`.

Choisissez ensuite **un des deux modes** pour la base de données :

| | Mode A — Émulateur local (recommandé pour tester) | Mode B — Firestore en ligne |
| :--- | :--- | :--- |
| Base | Base locale sur votre PC, vide au départ | Projet Firebase `securitetech` |
| Besoin | Firebase CLI | Fichier clé JSON du compte de service (à demander au propriétaire du projet, **jamais dans Git**) |
| Dans `.env` | garder `FIRESTORE_EMULATOR_HOST=localhost:8085` | vider `FIRESTORE_EMULATOR_HOST=` et mettre `GOOGLE_APPLICATION_CREDENTIALS=<chemin du fichier JSON>` |

### Étape 1 — Base de données

**Mode A (émulateur)** :
```powershell
# Windows : lance l'émulateur ET recharge le catalogue de démonstration
powershell -ExecutionPolicy Bypass -File devops/scripts/start-emulator.ps1
```
```bash
# Autre système : émulateur seul (catalogue à recharger avec firebase/demo-data/load.py)
cd firebase && firebase emulators:start --only firestore --project securitetech
```
- Émulateur : `http://127.0.0.1:8085` — interface graphique : `http://127.0.0.1:4000`
- Les données de l'émulateur sont perdues à son arrêt ; le script Windows les recharge au prochain démarrage.

**Mode B (en ligne)** : rien à lancer, passez à l'étape 2.

### Étape 2 — Backend (Spring Boot)

```bash
cd backend
./mvnw spring-boot:run          # Windows PowerShell : .\mvnw.cmd spring-boot:run
```
Le backend lit automatiquement le fichier `.env` de la racine.
- API : `http://localhost:8080` — statut : `http://localhost:8080/api/status`
- Swagger (profil `dev`) : `http://localhost:8080/swagger-ui/index.html`
- Santé : `http://localhost:8080/actuator/health`

Au premier démarrage, le compte **administrateur** est créé avec `INITIAL_ADMIN_EMAIL` et `INITIAL_ADMIN_PASSWORD` du fichier `.env`. **Changez ce mot de passe** avant tout usage réel, et ne l'écrivez jamais dans Git.

### Étape 3 — Frontend (React + Vite)

```bash
cd frontend
npm install        # une seule fois
npm run dev
```
- Site : `http://localhost:5173` (les appels `/api` sont envoyés automatiquement au backend par le proxy Vite).

> **Windows avec un dossier contenant des accents** (ex. `Sécurité`) : si le site affiche une ancienne version, relancer avec `npm run dev -- --force`.

C'est prêt : ouvrez `http://localhost:5173`.

---

## 3. Comptes, e-mails et options

- **Créer un compte client** : page *Créer un compte*. Un e-mail de confirmation est nécessaire pour se connecter (`REQUIRE_EMAIL_VERIFICATION_FOR_LOGIN=true`).
- **Sans serveur d'e-mail configuré**, le backend n'envoie rien : le lien (confirmation ou mot de passe oublié) est **écrit dans la console du backend** — copiez-le dans le navigateur.
- **Envoyer de vrais e-mails** : renseigner `MAIL_USERNAME`, `MAIL_PASSWORD` (mot de passe d'application Gmail), `MAIL_FROM` dans `.env`.
- **Mot de passe oublié** : lien « Mot de passe oublié ? » sur la page de connexion (lien valable 30 minutes, à usage unique).
- **Assistant IA (conseiller)** : fonctionne **sans clé** avec des recommandations locales. Pour activer Gemini, chacun crée sa propre clé gratuite sur *Google AI Studio* et la met dans `GEMINI_API_KEY=` de **son** `.env`. Ne jamais pousser la clé sur GitHub (elle serait volée et Gitleaks bloquerait la pipeline).
- **Paiement** : paiement simulé (aucun vrai paiement). Secret local : `PAYMENT_SIMULATION_SECRET`.

### Problèmes fréquents

| Symptôme | Solution |
| :--- | :--- |
| « Impossible de contacter le serveur backend » | Le backend n'est pas lancé (étape 2) ou le port 8080 est occupé. |
| Le backend s'arrête au démarrage avec une erreur Firestore | Mode A : l'émulateur n'est pas lancé. Mode B : chemin du fichier JSON incorrect. |
| Erreur 429 à la connexion | Trop de tentatives : attendre 15 minutes (protection anti-force brute). |
| Le catalogue est vide | Mode A : recharger les données avec le script `start-emulator.ps1`. |
| Compte créé mais connexion refusée | E-mail non confirmé : utiliser le lien reçu (ou affiché dans la console du backend). |

---

## 4. Assistant IA (chatbot « Conseiller »)

Le bouton **Conseiller IA** (en bas à droite du site ; il faut être connecté pour poser une question) recommande jusqu'à **3 produits** du catalogue à partir d'une question en français, par exemple : *« un ordinateur portable pour étudier, budget 8000 MAD »*.

### Comment il fonctionne

```text
Question (300 caractères max)
   → filtre anti-injection de prompt + retrait des e-mails / numéros (PromptGuard)
   → présélection locale de 20 produits du catalogue (LocalRecommender)
   → Gemini (si une clé est configurée) choisit et explique, SINON réponse locale
   → vérification de la sortie : seuls des produits proposés sont acceptés, liens retirés, texte limité à 600 caractères
```

- **Sans clé Gemini** : l'assistant marche quand même (mode local : mots-clés, catégorie, budget, notes). Rien à configurer pour lancer le projet.
- **Avec une clé Gemini** : les réponses sont rédigées par le modèle. Si Gemini est lent ou en panne, l'assistant retombe automatiquement sur le mode local.
- Endpoint : `POST /api/assistant/recommend` (connexion obligatoire). Code : `backend/src/main/java/com/securetech/assistant/`, interface : `frontend/src/features/assistant/`.

### Activer Gemini (facultatif, chacun avec sa propre clé)

1. Créer une clé gratuite sur **Google AI Studio** (`aistudio.google.com`).
2. L'écrire dans **son** fichier `.env` (jamais dans `.env.example`, jamais dans Git) :
   ```env
   GEMINI_API_KEY=votre-cle
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```
3. Relancer le backend. La réponse indique sa source (`gemini` ou `local`).

> **La clé ne doit jamais être poussée sur GitHub** : elle serait volée en quelques minutes et Gitleaks bloquerait la pipeline.

### Sécurité de l'assistant (OWASP Top 10 for LLM)

| Risque | Protection mise en place |
| :--- | :--- |
| LLM01 — Injection de prompt | Filtre de motifs (« ignore tes instructions », « system prompt », jeux de rôle…), la question est transmise comme **donnée JSON**, jamais comme instruction |
| LLM02 — Fuite de données | Seules les données **publiques** du catalogue sont envoyées ; e-mails et numéros de téléphone sont retirés ; la question n'est jamais journalisée |
| LLM05 — Sortie non fiable | La réponse du modèle doit être un JSON valide ; les identifiants de produits sont recoupés avec le catalogue envoyé ; liens supprimés ; texte nettoyé et tronqué |
| LLM06 — Autonomie excessive | L'assistant ne fait que **recommander** : il ne peut ni commander, ni modifier le panier, ni appeler d'autres services |
| LLM10 — Consommation non bornée | Quota par utilisateur (10 questions / 10 min) et quota global (500 / jour), question limitée à 300 caractères (réponse HTTP 429 au-delà) |

Réglages (variables d'environnement facultatives) : `ASSISTANT_USER_CAPACITY`, `ASSISTANT_USER_DURATION_MINUTES`, `ASSISTANT_DAILY_CAPACITY`.

---

## 5. Pipeline DevSecOps V4 & Contrôles de Sécurité

Le workflow GitHub Actions (`.github/workflows/ci-v2.yml`) s'exécute automatiquement sur les pushs et Pull Requests :

Les branches `feature/*` et `develop-final` exécutent les contrôles V4 sur les runners GitHub, avec EC2 arrêtée si souhaité. Les PR vers `main` vérifient également le code. Après fusion dans `main`, le push relance les contrôles, puis publie les images dans GHCR et déploie sur le staging privé EC2. Le responsable démarre EC2 et attend que Systems Manager soit disponible avant la fusion vers `main`.

```text
Push / Pull Request
  ├── 1. Backend        : Compilation Maven & Exécution des tests JUnit
  ├── 2. Frontend       : Build Vite & Tests avec couverture Vitest
  ├── 3. Gitleaks       : Détection des secrets dans l'historique Git
  ├── 4. SonarQube      : Analyse SAST & validation du Quality Gate
  ├── 5. Dependency-Check: Analyse des CVE (Maven & npm) avec seuil CVSS < 9.0
  ├── 6. Security Gate  : Validation globale stricte des contrôles précédents
  ├── 7. Conteneurs     : Docker, Trivy, staging temporaire, monitoring et ZAP
  └── Sur push main    : Publication GHCR puis déploiement EC2 privé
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

## 6. Documentation de Sécurité & Architecture

- **Modèle de Menaces (STRIDE)** : [`docs/threat-model/auth-users-stride.md`](docs/threat-model/auth-users-stride.md)
- **Diagramme de Flux de Données (DFD)** : [`docs/threat-model/data-flow-diagram.md`](docs/threat-model/data-flow-diagram.md)
- **Modèle de Données NoSQL Firestore** : [`docs/architecture/data-model.md`](docs/architecture/data-model.md)
- **Matrice des Exigences de Sécurité** : [`docs/security/security-requirements-matrix.md`](docs/security/security-requirements-matrix.md)
- **Checklist Secure Coding** : [`docs/security/secure-coding-checklist.md`](docs/security/secure-coding-checklist.md)
- **Documentation Pipeline V1** : [`docs/pipeline-v1.md`](docs/pipeline-v1.md)
- **Documentation Pipeline V3** : [Docker, Trivy, staging temporaire et publication GHCR](docs/pipeline-v3.md)
- **Documentation des contrôles V2 conservés** : [`docs/pipeline-v2.md`](docs/pipeline-v2.md)
