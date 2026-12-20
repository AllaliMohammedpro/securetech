# Accès public HTTPS à SecureTech

Cette extension conserve la CI V4 et rend le site accessible aux membres de l'équipe
sans tunnel ni connexion AWS. La publication et le déploiement restent réservés aux
push sur `main`, après les contrôles de sécurité. Utiliser une pull request pour
intégrer les changements ; ne pas pousser directement sur `main`.

## Architecture

```text
Navigateur → HTTPS :443 → Caddy → /api/* → Spring Boot → Firestore
                              → autres routes → Nginx / React
HTTP :80 → redirection HTTPS
```

Une troisième image, `securetech-edge`, contient Caddy. Elle est construite, scannée
par Trivy, archivée puis publiée comme les images backend et frontend. Le fichier
`compose.public.yml` complète les fichiers Compose V4 et EC2. Il expose seulement
les ports 80 et 443. Les services de supervision gardent leur accès privé ; Grafana
reste lié à l'adresse locale du serveur et accessible par tunnel d'administration.

Le binaire Caddy 2.11.9 est reconstruit avec Go 1.27.5, `golang.org/x/net` 0.64.0
et `klauspost/compress` 1.20.2 pour intégrer les correctifs manquant encore dans
l'image officielle. Les images de compilation et d'exécution sont figées par leur
empreinte SHA-256. Aucun plugin Caddy supplémentaire n'est ajouté.

## Adresse et certificat

Aucun domaine n'est acheté. Sans domaine disponible, le site utilise
`https://ADRESSE_IP_PUBLIQUE`. Le script `public_origin.py` lit l'IPv4 publique via
IMDSv2, sans lire les identifiants IAM. Caddy demande un certificat public Let's
Encrypt, avec le profil `shortlived` compatible avec les adresses IP. Ces certificats
durent environ six jours ; Caddy les renouvelle automatiquement lorsque le serveur
est allumé. Les données ACME et les certificats persistent dans un volume Docker.

L'adresse IPv4 automatique peut changer après un arrêt puis un démarrage d'EC2.
Le service `securetech-public-access.service` détecte alors la nouvelle adresse,
actualise la configuration et relance les vérifications. Il faut communiquer le
nouveau lien à l'équipe. Un domaine appartenant à l'équipe pourra être utilisé
plus tard, après configuration de son DNS vers l'instance.

Références : [certificats IP Let's Encrypt](https://letsencrypt.org/2026/01/15/6day-and-ip-general-availability),
[configuration TLS Caddy](https://caddyserver.com/docs/caddyfile/directives/tls).

## Configuration AWS et GitHub

1. Utiliser le profil AWS `securetech`, région `eu-north-1`, instance dédiée
   `i-07277e317483662c6`. Démarrer cette instance avant le déploiement.
2. Exécuter `devops/aws/open-public-web.ps1` avec PowerShell. Ce script vérifie
   le compte et le projet, crée ou réutilise le groupe `securetech-public-web`,
   autorise TCP 80/443 et l'attache à l'interface principale de cette instance.
   Il n'ouvre aucun port SSH, backend ou de supervision.
3. Définir la variable du dépôt GitHub `AWS_PUBLIC_ACCESS=true`. Laisser
   `AWS_PUBLIC_HOST` absente pour utiliser automatiquement l'IPv4. Si un domaine
   est disponible, cette variable accepte uniquement son nom, sans protocole ni port.
4. Conserver les variables AWS existantes et l'authentification OIDC limitée à `main`.
5. Après validation de la PR, fusionner vers `main`. Le workflow déploie les trois
   images qu'il vient de scanner, via S3 privé et Systems Manager.

## Vérifications et secrets

Le déploiement exige les contrôles habituels V4 puis vérifie le certificat avec
la validation TLS normale, les pages React, la réponse de l'API et la redirection
HTTP vers HTTPS. Une erreur de certificat fait échouer le déploiement.

Le backend utilise des cookies d'authentification `Secure`. Caddy transmet au
backend le protocole et l'adresse du client. Le backend reste inaccessible
directement depuis Internet. Le secret de simulation de paiement est généré sur
le serveur et conservé avec les secrets d'exécution, hors Git. La clé Firebase
reste montée en lecture seule depuis le répertoire privé existant.

Le succès de ces contrôles ne prouve pas tous les parcours métier. L'envoi d'e-mails
et les services tiers nécessitent leurs propres paramètres et tests fonctionnels.
Ne pas désactiver les contrôles d'authentification pour contourner un service absent.

## Arrêt et retour à l'accès privé

Le lien public fonctionne pendant que l'instance est allumée. Arrêter EC2 lorsque
les essais sont terminés réduit les frais de calcul ; le stockage persistant peut
continuer à être facturé. Aucune nouvelle instance ni adresse Elastic IP n'est
nécessaire. Pour revenir à l'accès privé, passer `AWS_PUBLIC_ACCESS=false`, retirer
le groupe public de l'interface puis redéployer ; les volumes de supervision et
les secrets ne sont pas supprimés.
