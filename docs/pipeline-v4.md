# V4 — État de préparation et exploitation

La V4 part du contenu corrigé de `develop-final`. Une fusion a été résolue en conservant cette version et en retirant les cinq anciens fichiers produits remplacés par l'équipe. Le commit de synchronisation `f0f1c10` a un contenu identique à la branche finale lors de sa récupération.

## Contrôles ajoutés

### Correction de la dépendance Vite

Le scan du commit `70401f4` a bloqué Vite 8.3.5 sur `CVE-2026-140097` / `GHSA-p4f5-76q4-ffq7`. La version 8.3.7 corrige cette vulnérabilité dans la série utilisée. Le manifeste npm et le lockfile sont mis à jour ensemble. Le build et les 24 tests frontend passent localement après la correction. Les seuils Dependency-Check et les règles de blocage du workflow sont conservés.

Référence : [avis de sécurité officiel Vite](https://github.com/vitejs/vite/security/advisories/GHSA-p4f5-76q4-ffq7).

Le workflow existant conserve la V2 et Trivy. Le staging V4 démarre aussi Prometheus, Grafana, Loki et Alloy. Un contrôle vérifie le dashboard provisionné, un scrape réel du backend et l'arrivée des événements HTTP dans Loki. ZAP baseline explore le site et effectue une analyse passive. Le gate refuse les alertes High ou un rapport absent ; les alertes Medium/Low restent dans le rapport à examiner. Ce scan est anonyme et ne couvre pas les parcours authentifiés ni une attaque active complète. Les artefacts ZAP sont conservés sept jours.

Le premier scan local a signalé trois types d'alertes moyennes : source d'images HTTPS large dans la CSP, styles inline autorisés par la CSP et intégrité SRI absente sur une ressource externe. Le seuil Medium initialement choisi pendant la préparation a été remplacé par High pour ce staging. Ces risques sont conservés comme points de durcissement du frontend ; ils ne sont pas présentés comme corrigés.

Les contrôles V4 s'exécutent sur les push `feature/**`, `develop-final` et `main`, ainsi que sur les PR ciblant les branches d'intégration ou de publication. Le déclencheur historique `develop` est également conservé. La publication GHCR et le déploiement EC2 sont réservés aux push sur `main`, après réussite des contrôles. Les PR ciblant `main` ne déploient pas.

Le workflow de l'équipe est `feature/*` → PR vers `develop-final` → PR vers `main`. L'équipe partage la V4 dès son intégration dans `develop-final`. Les développeurs peuvent tester et fusionner vers `develop-final` avec EC2 arrêtée. Le responsable du déploiement démarre EC2 avant une fusion vers `main` et attend que Systems Manager soit Online. Aucun démarrage automatique du serveur n'est configuré.

La politique de confiance du rôle GitHub est versionnée dans `devops/aws/github-oidc-trust.json`. Pour appliquer cette même restriction dans le compte du projet : `aws iam update-assume-role-policy --role-name securetech-github-deploy --policy-document file://devops/aws/github-oidc-trust.json --profile securetech --region eu-north-1`.

Le dépôt utilise le sujet OIDC immuable de GitHub : `repo:AllaliMohammedpro@210921598/securetech@1409311411:ref:refs/heads/main`. Les identifiants du propriétaire et du dépôt proviennent de l'API GitHub ; `use_immutable_subject` est activé sur ce dépôt créé en octobre 2026. La première authentification de publication a échoué parce que la politique AWS attendait encore l'ancien sujet sans identifiants. La correction conserve `StringEquals`, l'audience `sts.amazonaws.com` et la restriction exacte à `main`, sans joker ni clé AWS permanente.

Avant de préparer un autre dépôt ou de changer sa politique, vérifier le sujet configuré via `GET /repos/{owner}/{repo}/actions/oidc/customization/sub`. GitHub utilise par défaut le format immuable pour les nouveaux dépôts depuis le 15 juillet 2026 : [référence officielle OIDC](https://docs.github.com/en/actions/reference/security/oidc). Le job EC2 échoué peut être relancé après correction de la politique, en réutilisant les archives d'images déjà validées du même commit.

## Dashboard 5W

Le dashboard Grafana `securetech-v4` est provisionné automatiquement avec les deux sources de données. Il affiche disponibilité, débit HTTP, erreurs serveur et logs 5W. Le quand est l'horodatage du log. Les champs `who`, `what`, `where` et `why` sont extraits du JSON à la requête, sans créer de labels Loki par utilisateur.

Les événements HTTP consignent la méthode, le chemin sans query string, l'acteur connu et le statut. `COMPLETED` décrit une requête terminée, avec son statut séparé ; il ne signifie pas que l'action métier a réussi. Les événements de sécurité existants apportent le motif enregistré par leur type. Aucun corps de requête, token ou cookie n'est ajouté par le nouveau filtre. Le pair réseau observé peut être Nginx, et ne doit pas être présenté comme l'IP d'origine du navigateur.

Prometheus utilise le port interne 9090 du backend. Celui-ci n'est pas publié par Compose ni relayé par Nginx. Grafana et le frontend ne sont accessibles que sur la boucle locale de l'hôte dans cette première configuration. Loki est sans authentification interne et n'a aucun port publié. Alloy lit uniquement le volume des logs, sans socket Docker. La rétention des logs Loki et des métriques est de sept jours. Les logs d'audit applicatifs tournent avec une limite globale de 200 Mo.

## AWS — éléments à fournir avant déploiement

Le 18 décembre 2026, le profil dédié `securetech` a été authentifié. La lecture de `get-account-plan-state` a indiqué un plan `FREE/ACTIVE`, environ 130,70 USD de crédits et une expiration au 15 mars 2027. Ces montants sont un instantané du compte partagé avec l'autre projet. Ils évoluent avec sa consommation ; un profil CLI distinct ne crée pas un compte ou une enveloppe de crédits distincts. L'instance arrêtée trouvée (`boite-noire-prestataire`) appartient à l'autre projet.

- Une session AWS CLI encore valide dans le profil dédié `securetech` (`aws login --profile securetech --region eu-north-1`). Le profil `pfa-console` appartient à un autre projet et ne doit pas servir à ce déploiement. La session navigateur ne suffit pas à authentifier les commandes CLI.
- L'instance EC2 dédiée ou une autorisation chiffrée de création (région et budget mensuel). L'utilisateur demande un coût minimum ; vérifier les crédits avant toute création de ressource facturable.
- Un identifiant Firebase conservé hors Git et transmis au serveur par Parameter Store chiffré. Vérifier avec le responsable les données utilisées par le staging dans `securitetech`.
- L'URL du staging, le mode d'accès et la configuration email nécessaire aux parcours de vérification.

Le staging privé a été créé : EC2 `i-07277e317483662c6`, `t3.small`, disque chiffré 20 Go, Stockholm, accès SSM sans port entrant. La prévisualisation du commit `6965172` a passé les vérifications HTTP, Prometheus et logs 5W sur EC2. Les tunnels utilisent 18080 pour le site et 13000 pour Grafana.

Le bucket privé chiffré `securetech-preview-777772035783-eu-north-1` transporte les archives, expirées après un jour. Le rôle de l'instance peut lire le préfixe `previews/`. Le rôle `securetech-github-deploy` utilise OIDC, limité au dépôt et à la branche `main`, pour déposer des archives et appeler SSM sur cette instance. Les variables GitHub `AWS_INSTANCE_ID`, `AWS_STAGING_BUCKET`, `AWS_DEPLOY_ROLE_ARN`, `AWS_STAGING_MODE` sont configurées.

Après publication GHCR sur push dans `main`, le job EC2 transfère les mêmes archives validées, vérifie leur empreinte et applique la release. Le serveur actuel reste le staging privé existant ; ce changement de branche ne crée pas d'environnement de production supplémentaire. Le premier essai était hors ligne ; après autorisation de l'utilisateur, le staging a été connecté au projet Firestore `securitetech`. L'identifiant est stocké dans le paramètre chiffré `/securetech/staging/firebase-service-account` et installé dans `/opt/securetech/secrets/firebase.json`, lisible par le backend UID 10001. La variable GitHub `AWS_STAGING_MODE` vaut désormais `cloud`.

La validation du catalogue via le tunnel a renvoyé 20 produits sur la première page, une suite de pagination, 11 marques et une URL d'image pour chacun des 20 produits. Le passage en mode cloud a nécessité de supprimer réellement la variable d'environnement `FIRESTORE_EMULATOR_HOST` : une chaîne vide était interprétée comme une adresse d'émulateur invalide par le SDK Google. Le rechargement de Nginx après remplacement du backend évite également de conserver son ancienne adresse Docker. Les autres parcours métier restent à vérifier séparément.

`deploy-staging.sh` permet une installation manuelle depuis GHCR ; `apply-release.sh` utilise les archives de la CI. Le TLS et l'ouverture publique restent à préparer si l'équipe souhaite publier le site. Le staging privé fonctionne sans domaine.

## Coûts et arrêt

EC2 consomme des crédits pendant tout le temps en état `running`, même sans visiteur. L'arrêt interrompt le calcul ; le disque EBS conservé continue à consommer du stockage. L'IPv4 publique et les transferts peuvent aussi consommer des crédits. Les crédits sont partagés avec les autres projets du compte. Le plan gratuit est resté actif pendant la préparation.

Pour économiser hors des tests, après accord de l'équipe, utiliser `aws ec2 stop-instances --instance-ids i-07277e317483662c6 --profile securetech --region eu-north-1`. Pour reprendre, utiliser `start-instances` avec les mêmes paramètres, attendre que SSM soit Online et rouvrir les tunnels. Vérifier le redémarrage des conteneurs. Les volumes restent conservés.

## Installation sur un hôte EC2 déjà préparé

Installer Git, Python 3, curl et Docker avec Compose selon le système de l'instance. Utiliser un utilisateur de déploiement dédié. Stocker les secrets hors du clone avec des permissions adaptées au backend UID 10001. Le fichier doit être lisible par cet utilisateur du conteneur, sans être ouvert à tous les utilisateurs du serveur.

Variables requises pour le script, à fournir sans les commiter : `RELEASE_SHA`, `GITHUB_REPOSITORY`, `BACKEND_IMAGE`/`FRONTEND_IMAGE` (calculées par le script), `STAGING_JWT_SECRET`, `GRAFANA_ADMIN_PASSWORD`, `FIREBASE_PROJECT_ID`, `FIREBASE_CREDENTIALS_FILE`, `PUBLIC_URL`. Les paramètres SMTP sont facultatifs pour le démarrage, mais nécessaires pour vérifier les parcours email.

Authentifier Docker auprès de GHCR avec un accès de lecture approprié au dépôt privé. Dans le clone positionné au SHA publié, exécuter `bash devops/aws/deploy-staging.sh`. Le script utilise `compose.v4.yml` et l'overlay `compose.ec2.yml`. L'overlay charge `prod,v4`, monte les credentials en lecture seule et configure Firebase ; les essais CI utilisent seulement `compose.v4.yml`, le profil test et le mode hors ligne.

Pour consulter Grafana de façon privée via SSH, transférer le port local 13000 vers 13000 sur EC2. Accéder ensuite à `http://127.0.0.1:13000` avec l'utilisateur `admin` et le mot de passe choisi. La mise à disposition publique du site exigera une terminaison HTTPS et des règles réseau adaptées à l'instance retenue.

## Références

- [Spring Boot — logs structurés](https://docs.spring.io/spring-boot/reference/features/logging.html).
- [Alloy — collecte depuis des fichiers](https://grafana.com/docs/alloy/latest/reference/components/loki/loki.source.file/).
- [ZAP baseline — portée et exécution](https://www.zaproxy.org/docs/docker/baseline-scan/).
- [Google Cloud — suppression et création de clés de compte de service](https://docs.cloud.google.com/iam/docs/keys-create-delete).
