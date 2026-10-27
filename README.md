# SecureTech

Projet universitaire : plateforme e-commerce de produits électroniques avec un
backend Spring Boot, un frontend React et une future application mobile Flutter.

**Étape actuelle : pipeline V2 — compilation, tests et sécurité du code.**

## Contenu actuel

- `backend/` : socle Spring Boot 4.1.2, endpoint `GET /api/status` et test JUnit.
- `frontend/` : page React minimale et test de rendu.
- `mobile/` : structure réservée au développement Flutter.
- `.github/workflows/ci-v2.yml` : workflow GitHub Actions de la V2.
- `devops/security/` : outils et contrôle final de sécurité.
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

La V2 met à jour le socle Spring Boot 3.5.16 de la V1 vers 4.1.2 pour traiter les
alertes de dépendances détectées par la CI. Java reste en version 17. Après la
fusion dans `develop`, l'équipe doit utiliser le `pom.xml` de cette version ;
le starter Web MVC et son starter de test suivent la structure de Spring Boot 4.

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

## Pipeline V2 et collaboration

Le workflow s'exécute sur les push vers `feature/**` et `develop`, ainsi que sur
les Pull Requests vers `develop` et `main`.

```text
Push / Pull Request
  -> Checkout + Java 17
  -> Backend : compilation puis tests
  -> Checkout + Node 24 + npm ci
  -> Frontend : compilation puis tests
  -> Gitleaks : détection de secrets
  -> SonarQube : analyse statique et Quality Gate
  -> Dependency-Check : dépendances Maven/npm et CVE
  -> Security Gate V2 : succès obligatoire de tous les contrôles
```

Chaque développeur travaille sur sa branche `feature/*`, puis ouvre une Pull
Request vers `develop`. Une Pull Request de `develop` vers `main` intervient
ensuite pour une version stable. Le travail DevSecOps se fait sur
`feature/devsecops`.

SonarQube Community démarre temporairement dans son job GitHub Actions, sans
Docker ni compte externe. L'analyse est locale au runner et les résultats sont
conservés comme artefacts pendant 7 jours. Cette installation de démonstration
ne fournit pas de tableau de bord permanent ni d'historique entre les exécutions.

Dependency-Check analyse les dépendances backend et frontend et bloque les CVE
avec un score CVSS d'au moins 9. Aucun secret permanent n'est nécessaire.

Voir le [guide de la pipeline V2](docs/pipeline-v2.md) pour les conditions de
blocage, les rapports et les limites. Le [guide V1](docs/pipeline-v1.md) reste
disponible pour comprendre la première étape du projet.
