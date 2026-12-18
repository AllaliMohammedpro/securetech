# V4 — État de préparation et exploitation

La V4 part du contenu corrigé de `develop-final`. Une fusion a été résolue en conservant cette version et en retirant les cinq anciens fichiers produits remplacés par l'équipe. Le commit de synchronisation `f0f1c10` a un contenu identique à la branche finale lors de sa récupération.

## Contrôles ajoutés

Le workflow existant conserve la V2 et Trivy. Le staging V4 démarre aussi Prometheus, Grafana, Loki et Alloy. Un contrôle vérifie le dashboard provisionné, un scrape réel du backend et l'arrivée des événements HTTP dans Loki. ZAP baseline explore le site et effectue une analyse passive. Le gate refuse les alertes High ou un rapport absent ; les alertes Medium/Low restent dans le rapport à examiner. Ce scan est anonyme et ne couvre pas les parcours authentifiés ni une attaque active complète. Les artefacts ZAP sont conservés sept jours.

Le premier scan local a signalé trois types d'alertes moyennes : source d'images HTTPS large dans la CSP, styles inline autorisés par la CSP et intégrité SRI absente sur une ressource externe. Le seuil Medium initialement choisi pendant la préparation a été remplacé par High pour ce staging. Ces risques sont conservés comme points de durcissement du frontend ; ils ne sont pas présentés comme corrigés.

Le job conteneurs couvre ces contrôles, puis la publication GHCR est réservée aux push sur `develop-final`. Les PR ciblant `develop-final` sont maintenant écoutées. Cette décision suit la nouvelle branche commune choisie par l'équipe.

## Dashboard 5W

Le dashboard Grafana `securetech-v4` est provisionné automatiquement avec les deux sources de données. Il affiche disponibilité, débit HTTP, erreurs serveur et logs 5W. Le quand est l'horodatage du log. Les champs `who`, `what`, `where` et `why` sont extraits du JSON à la requête, sans créer de labels Loki par utilisateur.

Les événements HTTP consignent la méthode, le chemin sans query string, l'acteur connu et le statut. `COMPLETED` décrit une requête terminée, avec son statut séparé ; il ne signifie pas que l'action métier a réussi. Les événements de sécurité existants apportent le motif enregistré par leur type. Aucun corps de requête, token ou cookie n'est ajouté par le nouveau filtre. Le pair réseau observé peut être Nginx, et ne doit pas être présenté comme l'IP d'origine du navigateur.

Prometheus utilise le port interne 9090 du backend. Celui-ci n'est pas publié par Compose ni relayé par Nginx. Grafana et le frontend ne sont accessibles que sur la boucle locale de l'hôte dans cette première configuration. Loki est sans authentification interne et n'a aucun port publié. Alloy lit uniquement le volume des logs, sans socket Docker. La rétention des logs Loki et des métriques est de sept jours. Les logs d'audit applicatifs tournent avec une limite globale de 200 Mo.

## AWS — éléments à fournir avant déploiement

Le 18 décembre 2026, le profil dédié `securetech` a été authentifié. La lecture de `get-account-plan-state` a indiqué un plan `FREE/ACTIVE`, environ 130,70 USD de crédits et une expiration au 15 mars 2027. Ces montants sont un instantané du compte partagé avec l'autre projet. Ils évoluent avec sa consommation ; un profil CLI distinct ne crée pas un compte ou une enveloppe de crédits distincts. L'instance arrêtée trouvée (`boite-noire-prestataire`) appartient à l'autre projet.

- Une session AWS CLI encore valide dans le profil dédié `securetech` (`aws login --profile securetech --region eu-north-1`). Le profil `pfa-console` appartient à un autre projet et ne doit pas servir à ce déploiement. La session navigateur ne suffit pas à authentifier les commandes CLI.
- L'instance EC2 dédiée ou une autorisation chiffrée de création (région et budget mensuel). L'utilisateur demande un coût minimum ; vérifier les crédits avant toute création de ressource facturable.
- La nouvelle clé Firebase après révocation de celle partagée dans le chat, fournie dans un fichier hors Git. Vérifier avec le responsable si `securitetech` contient des données réelles avant d'y déployer le staging.
- L'URL du staging, le mode d'accès et la configuration email nécessaire aux parcours de vérification.

Aucune ressource AWS n'est créée par ces fichiers. Le script `devops/aws/deploy-staging.sh` prépare un déploiement manuel d'une révision déjà publiée. Il exige le même SHA pour le checkout et les images, puis effectue les vérifications HTTP et monitoring. L'automatisation d'accès EC2, le TLS, la publication publique et la stratégie de retour arrière devront être finalisés sur l'infrastructure retenue avant validation complète de la V4.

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
