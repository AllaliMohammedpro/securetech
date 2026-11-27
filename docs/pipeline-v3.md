# Pipeline V3 — Conteneurs et staging

La V3 garde les builds, tests et contrôles de la V2, dont le check **Security Gate V2**. Elle ajoute deux jobs dans le workflow existant `.github/workflows/ci-v2.yml`, affiché comme **CI V3 - Build, sécurité et conteneurs**. Le chemin existant évite de maintenir deux workflows concurrents.

```text
V2 : build + tests + Gitleaks + SonarQube + Dependency-Check + gate
  → Docker : images du JAR Spring Boot et du frontend React construit
  → Trivy : analyse des deux images, refus si une CVE est CRITICAL
  → Docker Compose : staging temporaire et vérifications HTTP
  → GHCR : publication des mêmes images, uniquement sur push dans develop
```

## Images et contrôle

- Le backend utilise Temurin Java 17 et tourne avec un UID non privilégié. Le frontend est servi par Nginx non privilégié, avec `/api/` redirigé vers le backend et repli sur `index.html` pour les routes React. Le build applique les mises à jour Alpine avant de revenir à l'utilisateur Nginx : le premier scan a détecté `CVE-2026-111497` dans `brotli-libs`.
- Les Dockerfiles utilisent les sorties du build déjà réalisées dans le même run. Le frontend part d'Alpine 3.24, installe la version Nginx corrigée depuis les dépôts de sécurité Alpine et tourne avec l'utilisateur non privilégié `nginx`. Les `.dockerignore` limitent le contexte aux fichiers nécessaires, sans `.env` ni identifiants Firebase.
- Trivy analyse les archives Docker. Le rapport JSON contient les alertes `HIGH` et `CRITICAL`. Toute alerte `CRITICAL`, erreur de scan ou rapport absent/invalide bloque le job. Les alertes `HIGH` restent à examiner. Aucun filtre n'écarte les vulnérabilités sans correctif.
- Les archives scannées ne sont ni reconstruites ni remplacées avant publication. Sur une branche de travail et dans une PR, le job GHCR est volontairement ignoré. Après une fusion dans `develop`, un nouveau run vérifie le commit de cette branche puis publie `ghcr.io/<propriétaire>/<dépôt>/backend:<sha>` et `…/frontend:<sha>` avec le jeton GitHub du job. La visibilité et l'accès dépendent des paramètres GHCR du dépôt.

## Staging temporaire

Le staging ne publie qu'un port lié à `127.0.0.1` du runner. Le job génère une clé JWT jetable et désactive l'initialisation du compte admin. Le backend utilise son profil `test` et bascule en mode hors ligne pour Firestore ; aucun identifiant cloud n'est fourni. Les contrôles vérifient la page d'accueil, l'accès direct à `/login` et le JSON de `/api/public/ping` à travers Nginx. Ils ne valident pas l'authentification, les données Firestore ni les paiements.

Les conteneurs sont arrêtés après le contrôle. Les artefacts `trivy-reports` et `staging-logs` sont conservés 7 jours ; les archives utilisées par le job GHCR le sont 1 jour sur `develop`. Aucun serveur distant ou environnement de production n'est déployé. Pour interdire la fusion quand la V3 échoue, configurer le job **V3 - Docker, Trivy et staging** comme contrôle requis en plus du gate V2, selon les règles de branches de l'équipe.

## Essai local

Construire d'abord le JAR (`mvnw package` dans `backend`) et `frontend/dist` (`npm ci`, puis `npm run build`). Avec Docker Desktop actif, depuis la racine sous PowerShell :

```powershell
docker build -t securetech-backend:local backend
docker build -t securetech-frontend:local frontend
$stagingKeyBytes = [byte[]]::new(64)
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($stagingKeyBytes)
$env:STAGING_JWT_SECRET = [Convert]::ToBase64String($stagingKeyBytes)
docker compose -f compose.staging.yml up -d --pull never
# Quand le backend est prêt :
Invoke-RestMethod http://127.0.0.1:18080/api/public/ping
docker compose -f compose.staging.yml down --volumes
Remove-Item Env:STAGING_JWT_SECRET
```

Références : [options Trivy image](https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/) et [authentification GHCR dans GitHub Actions](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry).
