# SecureTech

Projet universitaire : plateforme e-commerce de produits électroniques avec un
backend Spring Boot, un frontend React et une future application mobile Flutter.

**Étape actuelle : pipeline V1 — compilation et tests automatisés.**

## Contenu actuel

- `backend/` : socle Spring Boot, endpoint `GET /api/status` et test JUnit.
- `frontend/` : page React minimale et test de rendu.
- `mobile/` : structure réservée au développement Flutter.
- `.github/workflows/ci-v1.yml` : workflow GitHub Actions de la V1.
- `devops/` et `docs/` : scripts et documentation du projet.

Le catalogue, l'authentification, les commandes et la base PostgreSQL ne sont pas
encore implémentés. Le socle permet de vérifier la CI avant leur intégration.

## Prérequis

- JDK 17 (`JAVA_HOME` doit pointer vers ce JDK).
- Node.js 24 et npm ; la version Node est indiquée dans `frontend/.nvmrc`.
- Git.

Maven est téléchargé automatiquement par Maven Wrapper au premier lancement.
Une connexion Internet est nécessaire pour télécharger les dépendances initiales.
Aucun secret ni service PostgreSQL n'est nécessaire pour ce socle.

## Vérifier le backend

Depuis la racine du dépôt, sous PowerShell :

```powershell
cd backend
.\mvnw.cmd --batch-mode --no-transfer-progress -DskipTests package
.\mvnw.cmd --batch-mode --no-transfer-progress test
```

Sous Linux/macOS, utiliser `./mvnw` à la place de `.\mvnw.cmd`.

Pour démarrer l'API depuis `backend/` :

```powershell
.\mvnw.cmd spring-boot:run
```

Consulter ensuite `http://localhost:8080/api/status` :

```json
{"application":"SecureTech","status":"UP"}
```

L'ordre des propriétés JSON peut varier.

## Vérifier le frontend

Depuis la racine du dépôt :

```powershell
cd frontend
npm ci
npm run build
npm test
```

Pour démarrer la page React depuis `frontend/` :

```powershell
npm run dev
```

Ouvrir l'adresse affichée par Vite. Cette page initiale n'appelle pas encore l'API.

## Pipeline V1 et collaboration

Le workflow s'exécute sur les push vers `feature/**` et `develop`, ainsi que sur
les Pull Requests vers `develop` et `main`.

```text
Push / Pull Request
  -> Checkout + Java 17
  -> Backend : compilation puis tests
  -> Checkout + Node 24 + npm ci
  -> Frontend : compilation puis tests
  -> Succès ou échec
```

Chaque développeur travaille sur sa branche `feature/*`, puis ouvre une Pull
Request vers `develop`. Une Pull Request de `develop` vers `main` intervient
ensuite pour une version stable. Le travail DevSecOps se fait sur
`feature/devsecops`.

Voir le [guide de la pipeline V1](docs/pipeline-v1.md) pour le détail des étapes,
les preuves à conserver et la procédure de vérification sur GitHub Actions.
