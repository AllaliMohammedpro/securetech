# Pipeline V1 — Compilation et tests

> Document historique de la V1. Le workflow actif est maintenant
> `.github/workflows/ci-v2.yml`, décrit dans [le guide V2](pipeline-v2.md).

## Objectif et périmètre

Vérifier automatiquement que le backend Spring Boot et le frontend React se
compilent et que leurs tests passent avant intégration du travail de l'équipe.

Cette première version contient uniquement de la CI. Aucun outil des versions
V2, V3 ou V4 n'est intégré. Flutter reste hors du périmètre de cette V1.

Le dépôt initial contenait uniquement des dossiers et des `.gitkeep`. Un socle
minimal a donc été ajouté pour exécuter de vrais builds et tests. Il ne nécessite
ni base de données ni configuration de secrets.

## Fichiers et outils

| Fichier / outil | Rôle |
| --- | --- |
| `.github/workflows/ci-v1.yml` | Orchestration de la CI sur GitHub Actions |
| `backend/pom.xml` | Spring Boot 3.5.16 et Java 17 ; dépendances Web et test |
| `backend/mvnw`, `backend/mvnw.cmd` | Scripts officiels Maven Wrapper 3.3.4 |
| `backend/.mvn/wrapper/maven-wrapper.properties` | Maven 3.9.16 et empreinte SHA-256 de sa distribution |
| `frontend/.nvmrc` | Version majeure Node.js 24 |
| `frontend/package.json` | Scripts npm, React, Vite et Vitest |
| `frontend/package-lock.json` | Versions exactes des dépendances installées par `npm ci` |

Spring Boot 3.5 est une version stable compatible avec Java 17. Vite compile le
frontend React ; Vitest exécute son test de rendu sans mode interactif.

Références officielles : [Spring Boot](https://docs.spring.io/spring-boot/3.5/system-requirements.html),
[Maven Wrapper](https://maven.apache.org/wrapper/),
[Vite](https://vite.dev/guide/) et [Vitest](https://vitest.dev/guide/).

## Déclenchement

| Événement | Branches concernées |
| --- | --- |
| Push | `feature/**` et `develop` |
| Pull Request | Branche cible `develop` ou `main` |

Le filtre `pull_request.branches` désigne la branche de destination de la PR.
Une PR `feature/devsecops` vers `develop` est donc contrôlée.

Le push qui introduit le workflow sur `feature/devsecops` lance la CI. Un push
pendant qu'une PR est ouverte peut produire une exécution push et une exécution
PR : elles vérifient respectivement le commit de branche et le résultat de fusion
préparé par GitHub. Les anciennes exécutions du même événement et de la même
branche ou PR sont annulées quand un nouveau commit arrive.

## Étapes exécutées

Le job `Backend - Build et tests` :

1. Récupère le code avec `actions/checkout`.
2. Installe Java 17 Temurin avec `actions/setup-java` et active le cache Maven.
3. Lance `./mvnw --batch-mode --no-transfer-progress -DskipTests package` dans
   `backend/` pour compiler et produire le JAR exécutable.
4. Lance `./mvnw --batch-mode --no-transfer-progress test` pour exécuter les tests.

Le job `Frontend - Build et tests` dépend du succès du backend (`needs: backend`) :

1. Récupère le code.
2. Installe Node.js 24 avec `actions/setup-node` et active le cache npm.
3. Lance `npm ci` dans `frontend/` pour installer le contenu du lockfile.
4. Lance `npm run build` pour compiler la page React dans `frontend/dist/`.
5. Lance `npm test`, soit `vitest run`, qui se termine après les tests.

Références des actions : [checkout](https://github.com/actions/checkout),
[setup-java](https://github.com/actions/setup-java),
[setup-node](https://github.com/actions/setup-node).

Le cache accélère les téléchargements ; il ne remplace pas l'installation des
dépendances. `npm ci` échoue si `package.json` et `package-lock.json` divergent.

## Conditions de succès et d'échec

- Une erreur de compilation, d'installation ou de test fait échouer le job.
- Si le backend échoue, le frontend n'est pas lancé.
- Maven Surefire est configuré pour échouer en l'absence de tests.
- Vitest échoue également si aucun test n'est trouvé.
- `-DskipTests` est limité à l'étape de compilation ; l'étape suivante exécute
  obligatoirement les tests.
- Aucun `continue-on-error` ni contournement du code de retour n'est utilisé.
- Le workflow est réussi uniquement si les deux jobs sont réussis.

Les jobs s'exécutent sur `ubuntu-latest`. Le jeton de la CI dispose uniquement
du droit `contents: read` ; aucun secret personnalisé n'est demandé.

## Tests actuels et limites

Le test backend démarre le contexte Spring et effectue une requête MockMvc vers
`GET /api/status`. Il vérifie HTTP 200, le type JSON, `application=SecureTech`
et `status=UP`.

Le test frontend effectue le rendu du composant React avec `react-dom/server`
et vérifie le titre et la présentation de l'activité. Il ne teste pas les
interactions navigateur ni les échanges frontend/backend.

Ces tests prouvent le fonctionnement du socle. Ils devront être complétés par
les développeurs lorsqu'ils ajouteront leurs fonctionnalités métier. La V1 ne
prouve pas la sécurité complète de l'application.

## Vérification locale

Depuis la racine, sous PowerShell, avec Java 17 et Node 24 :

```powershell
cd backend
.\mvnw.cmd --batch-mode --no-transfer-progress -DskipTests package
.\mvnw.cmd --batch-mode --no-transfer-progress test
cd ../frontend
npm ci
npm run build
npm test
cd ..
```

Sous Linux/macOS, remplacer `.\mvnw.cmd` par `./mvnw`.

Si `JAVA_HOME` est défini, il doit désigner le dossier du JDK 17, pas son dossier
`bin/`. Maven Wrapper télécharge Maven au premier lancement ; npm installe les
dépendances dans `frontend/node_modules/`. Ces fichiers locaux et les résultats
de compilation sont ignorés par Git.

## Vérification sur GitHub

Après le push sur `feature/devsecops` :

1. Ouvrir le dépôt GitHub, onglet **Actions**.
2. Sélectionner **CI V1 - Build et tests**, puis l'exécution du commit poussé.
3. Vérifier le succès des deux jobs et les étapes de compilation et de test.
4. Consulter le nombre de tests exécutés dans les logs Maven et Vitest.
5. Conserver le lien de l'exécution, le SHA du commit et des captures des deux
   jobs dans le dossier de preuves du rapport.

Pour démontrer l'échec puis la correction, dans une branche `feature/*` dédiée,
modifier temporairement une valeur attendue dans un test, pousser, vérifier la
CI rouge, puis corriger et vérifier la CI verte. Ne pas fusionner le test
volontairement incorrect dans `develop`.

Le workflow lance les contrôles, mais ne configure pas les règles de protection
de branches. Pour rendre leur succès obligatoire avant une fusion, il faudra
configurer les contrôles requis dans les règles GitHub de `develop` et `main`.
Le workflow ne fusionne et ne déploie rien automatiquement.

## Évolution

La V1 doit être validée avant toute modification vers V2. L'ajout ultérieur
d'analyses de sécurité, de conteneurs ou de déploiement fera l'objet d'une étape
distincte.
