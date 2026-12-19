# Phase C · Plan de l’authentification mobile

État au 19 décembre 2026. Étapes HTTPS et validation du contrat approuvées. Référence backend étudiée `22f6159`. Catalogue public enregistré dans le commit `db19644`.

## Contrat Spring Boot observé

| Méthode et chemin | Entrée | Réponse et règles principales |
|---|---|---|
| `POST /api/auth/register` | `email`, `password`, `firstName`, `lastName` | `201`, corps de session et cookie dans le code actuel. Validation `400`, conflit e-mail `409`, limite de débit `429`. Rôle attribué par le serveur `ROLE_CLIENT`. |
| `POST /api/auth/login` | `email`, `password` | `200`, corps de session et cookie. Validation `400`, identifiants invalides `401`, compte désactivé ou non confirmé si la vérification est requise `403`, compte verrouillé `423`, limite `429`. Le code exempte `ROLE_ADMIN` de la vérification au login. |
| `GET /api/auth/verify-email` | Query `token` | `200` avec `success`, `message`, `email` et éventuellement `alreadyVerified`. `400` si lien invalide ou expiré, `404` si le compte est absent. |
| `POST /api/auth/resend-verification` | `email` | `200` avec réponse générique `success` et `message`. `400` pour une adresse absente dans le service. Le contrôleur utilise une map sans DTO validé et le `429` annoncé ne correspond pas à un contrôle de débit propre à ce service dans le code observé. |
| `POST /api/auth/refresh` | Cookie `refreshToken`, ou `X-Refresh-Token` si le cookie est absent | `200`, nouveau corps de session et nouveau cookie. `401` si jeton absent, invalide, expiré ou révoqué. `429` selon le quota. |
| `POST /api/auth/logout` | Cookie `refreshToken` | `204`, expiration du cookie. Révoque le jeton trouvé. Un `204` seul ne prouve pas qu’un cookie était présent. |
| `GET /api/users/profile` | Bearer, utilisateur courant | `200` avec `UserDto`, authentification `401`, état refusé `403`, compte introuvable `404`. |
| `PUT /api/users/profile` | Bearer, `firstName`, `lastName`, `phoneNumber` facultatif | `200` avec `UserDto`, validation `400`, authentification `401`, accès `403`, compte introuvable `404`. |
| `POST /api/auth/forgot-password` | `email` | `200` avec réponse générique. Validation `400`, limite `429`. |
| `POST /api/auth/reset-password` | `token`, `newPassword` | `200` avec `success` et `message`. Jeton invalide, utilisé ou expiré `400`, limite `429`. Jeton prévu pour 30 min par défaut. Le reset révoque les refresh tokens du compte. |

Le corps de session contient `accessToken`, `tokenType`, `expiresInSeconds` et `user`. `UserDto` contient l’identité, les coordonnées, le rôle, le statut, `emailVerified` et les dates. Le DTO d’inscription attend des noms de 2 à 50 caractères et un e-mail de 120 caractères maximum. Nouveau mot de passe de 12 à 64 caractères avec majuscule, minuscule, chiffre et symbole. Le login applique `NotBlank` et une taille maximale de 64 caractères au mot de passe. Le téléphone de profil est facultatif, avec 7 à 15 chiffres et un `+` initial optionnel. Spring reste la source des règles et le profil est déterminé par l’identité authentifiée.

Le frontend React garde le JWT en mémoire et utilise Axios `withCredentials`, un refresh au démarrage et une reprise sur `401`. L’intercepteur web ne coordonne pas les refresh concurrents. Ses formulaires et son profil utilisent un fond clair, des titres et boutons noirs et des états critiques rouges. Le mobile reprend ces repères avec clavier, zones sûres, affichage optionnel du mot de passe et erreurs accessibles.

## Décisions backend à faire valider

1. Centraliser le mapping `UserDocument → UserDto` pour fournir la valeur réelle de `emailVerified` et du statut au login, au refresh et au profil. Ajouter une assertion d’égalité entre ces réponses pour un compte confirmé.
2. Uniformiser la politique de session pour les comptes non confirmés ou non actifs. Aujourd’hui l’inscription émet des jetons alors que le login peut refuser un compte non confirmé. Le refresh recharge l’utilisateur après avoir opéré la rotation, sans appliquer à cet endroit le même contrôle de confirmation et de statut. Proposition à l’équipe : inscription avec réponse de confirmation sans session utilisable, contrôle d’éligibilité avant émission ou rotation, puis autorisation serveur cohérente sur les ressources protégées. Clarifier aussi l’effet attendu d’une révocation sur les JWT encore valides, compte tenu de leur expiration maximale de 15 minutes.
3. Définir des codes d’erreur stables pour vérification requise, compte inactif, session expirée et quota. Appliquer une vraie validation et une limite au renvoi de vérification. Conserver les réponses génériques de récupération du mot de passe.
4. Retirer des logs les liens de vérification et de reset, ainsi que tout secret. Configurer une boîte SMTP locale de test sans envoi externe. Garder les liens de confirmation et de reset sur une origine HTTPS contrôlée, et vérifier la protection des opérations utilisant un cookie face aux requêtes web d’autres origines.
5. Réparer OpenAPI séparément. Nouvelle vérification locale : `/api/status` répond 200 et `/v3/api-docs` 500. La base associe Spring Boot 4.1.2 et Springdoc 2.6.0. La matrice indique Springdoc 3.1.x à 3.2.x pour Boot 4.1.x. La panne de documentation ne bloque pas à elle seule les routes fonctionnelles. [Compatibilité Springdoc](https://springdoc.org/faq.html)

## Session et transport proposés

Premier choix : cookie natif existant. Le transport HTTPS dédié utilisera `credentials: 'include'` sur les appels de session, sur son origine dédiée. Spring doit émettre `HttpOnly`, `Secure`, `SameSite=Strict`. Expo SDK 58 installe `expo/fetch` sur iOS et Android et son code natif branche un stockage de cookies. Cette observation ne prouve pas la persistance après un arrêt complet de l’application. Le test Expo Go devra vérifier émission, rotation, restauration après fermeture, révocation et suppression effective. [Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/expo/) · [Limites documentées par React Native](https://reactnative.dev/docs/network.html)

Si les essais sur appareil échouent, proposer à l’équipe un contrat natif explicite : émission du refresh pour le client natif sous HTTPS, livraison du nouveau jeton après chaque rotation, révocation acceptant ce même mode, durée limitée et révocation serveur. Protéger le contrat web existant. Le fallback `X-Refresh-Token` actuel couvre uniquement l’entrée du refresh. Le nouveau jeton et le logout restent liés au cookie. Utiliser Expo SecureStore uniquement si le nouveau contrat nécessite une persistance du refresh dans le client. Le JWT reste en mémoire. [Expo SecureStore](https://docs.expo.dev/versions/v58.0.0/sdk/securestore/)

Configuration de développement : relais HTTPS sur l’IP Wi-Fi d’Ubuntu, port dédié par exemple `18443`, restriction à l’IP actuelle de l’iPhone. Certificat serveur de courte durée avec SAN de type IP correspondant exactement à l’adresse Wi-Fi, signé par une autorité dédiée aux tests. Installer et approuver sur l’iPhone uniquement le certificat public de cette autorité. Clés privées hors dépôt et hors téléphone. Valider d’abord un endpoint public dans Safari et dans Expo Go, puis commencer les flux avec des comptes de test. Renouveler le certificat si l’IP change, ou adopter un nom stable résolu localement et présent dans le SAN. [Confiance des certificats dans iOS](https://support.apple.com/en-ie/102390)

Le relais HTTP conserve les lectures publiques. Le relais HTTPS utilise une liste chemin et méthode exacte, JSON typé, limites de taille et délais, transmission contrôlée de `Authorization`, `Cookie` et `Set-Cookie` selon l’endpoint, et `Cache-Control: no-store` pour la session. Il reconstruit les informations réseau nécessaires depuis la socket et laisse les chemins d’administration hors périmètre. Spring et Firestore restent en boucle locale. Les URLs, corps, cookies et en-têtes porteurs de secrets sont exclus des traces. Pour le test iPhone, les liens de validation et reset peuvent être récupérés dans la boîte SMTP locale de test. Les liens universels de production demandent une décision sur le domaine et le build natif.

## Flux cibles à vérifier

```mermaid
sequenceDiagram
  participant A as Application
  participant R as Relais HTTPS
  participant S as Spring Boot
  A->>R: POST login
  R->>S: Formulaire validé
  S-->>R: JWT et Set-Cookie
  R-->>A: JWT en mémoire, cookie conservé par le transport
  A->>R: GET profile avec Bearer
  R->>S: Requête profil
  S-->>A: Profil public du compte courant
```

```mermaid
sequenceDiagram
  participant A as SessionProvider
  participant S as Spring via HTTPS
  A->>S: POST refresh, une requête partagée
  S-->>A: Nouveau JWT et cookie rotatif
  A->>S: Une reprise des requêtes autorisées
  A->>S: POST logout avec le cookie actif
  S-->>A: 204 et expiration du cookie
  Note over A: Vider le JWT et les données privées
```

Les diagrammes décrivent le scénario cookie à valider. En cas de refresh refusé, retour à l’état invité. En cas d’échec réseau du logout, le client nettoie l’état local et indique que la révocation distante reste à confirmer.

## Écrans, tests et preuves

L’onglet **Compte** ouvrira connexion, inscription, confirmation, récupération et profil selon l’état React Context. Les formulaires auront validation locale, clavier adapté et retours accessibles. Le catalogue restera accessible aux invités. Un seul refresh sera partagé entre les appels concurrents. La reprise sera limitée à un seul essai après un `401`. Un `403` déclenchera un état d’accès refusé.

| Pratique | Outil et intégration prévue | Détection, résultat et action corrective |
|---|---|---|
| M1, M6, M9, secrets et confidentialité | Gitleaks, inspections des traces et tests de session | Vérifier absence de mots de passe, tokens, cookies et liens secrets dans fichiers ou logs. Supprimer toute trace identifiée et revalider. |
| M3, sessions et autorisations | Tests Spring, Jest et Expo Go iOS, régression A/B | Valider compte non confirmé, profil avec/sans session, expiration, rotation, révocation, concurrence, fermeture et réouverture, et refus admin. Corriger le contrat avant de déclarer la phase validée. |
| M4 et M8, validation et configuration | Tests DTO, relais et interface, typecheck et lint | Valider entrées, limites, schémas et erreurs. Corriger à la frontière qui reçoit les données. |
| M5 et M10, transport et stockage | Contrôles HTTPS sur appareil et configuration, SecureStore si nécessaire | Certificat valide reconnu, erreurs TLS conservées, aucune requête sensible HTTP ni fuite vers le CDN. |

Pour les interfaces, prévoir typecheck, lint, Jest, tests du relais, compatibilité Expo, audit npm, Gitleaks et exports iOS/Android. Vérifier sur l’iPhone l’inscription, la confirmation, les identifiants invalides, la récupération, le profil, l’expiration, la restauration après fermeture et le logout.

## Démarrage et arrêt du laboratoire HTTPS

Le script local ignoré `securetech-runtime.local/phase-c-session/start-session-lab.sh` lance une instance séparée de Spring et de Firestore. Il utilise le JAR existant, un projet Firestore d’émulation `demo-securetech-session` et une configuration SMTP en boucle locale. Le script retire ses propres processus à l’arrêt. Les ports de la pile du catalogue restent disponibles pour Expo Go.

Depuis la racine du dépôt, avec le même Wi-Fi et les adresses actuelles :

```bash
bash securetech-runtime.local/phase-c-session/start-session-lab.sh 192.168.1.183 192.168.1.198
```

| Adresse d’écoute | Périmètre |
|---|---|
| `192.168.1.183:18443` | HTTPS, IP source iPhone `192.168.1.198`, uniquement `GET /api/status` |
| `127.0.0.1:18445` | HTTPS, test local de login, refresh, logout, profil GET et statut |
| `127.0.0.1:18444` | Spring Boot de test |
| `127.0.0.1:8086` | Émulateur Firestore de test |

Le relais refuse les champs de requête inutiles et les origines web étrangères. Il transmet `Cookie` uniquement sur refresh/logout et `Authorization` uniquement sur le profil. `Set-Cookie` est vérifié avant transmission avec `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/` et `Max-Age`. Les réponses comportent `Cache-Control: no-store`. Le port du téléphone reste en mode statut. Le test à blanc de filtrage utilise l’autorité locale uniquement pour ce processus.

```bash
SECURETECH_TLS_DIR="$PWD/securetech-runtime.local/phase-c-tls" \
  node --test mobile/scripts/session-https-relay.test.mjs
python3 mobile/scripts/check-session-lab.py --ca securetech-runtime.local/phase-c-tls/ca.pem
```

Exécuter le contrôle de session une seule fois par fenêtre du quota de connexion. La configuration du serveur limite à cinq demandes de connexion sur quinze minutes par adresse et par compte. Le contrôle utilise des comptes fictifs et marque leur adresse comme confirmée directement dans l’émulateur pour préparer la fixture. Le parcours e-mail reste à vérifier séparément. Les traces de `EmailService` et du gestionnaire global d’exceptions sont filtrées dans ce laboratoire de données fictives, via les paramètres de journalisation de l’instance de test.

### Confiance sur l’iPhone

L’iPhone peut accepter les certificats TLS signés par toute autorité racine à laquelle on donne une confiance complète. Cette confiance s’applique au système tant que le profil reste installé. Utiliser uniquement le certificat **public** `securetech-runtime.local/phase-c-tls/SecureTech-CA-test.cer`, transmis directement depuis Ubuntu. Comparer son empreinte SHA-256 avant de lui faire confiance. L’autorité expire le 26 décembre 2026 et le certificat serveur expire le 22 décembre 2026. Toute nouvelle IP Ubuntu doit figurer dans le SAN du certificat serveur.

```text
63:A0:62:88:FF:35:3D:31:B0:DE:21:3E:1C:85:A6:D1:53:1D:93:DA:1E:55:34:1E:29:A2:F7:A3:34:2B:8E:CD
```

Pour transférer le certificat, joindre uniquement le `.cer` à un message adressé à sa propre boîte et ouvrir le message dans Mail sur l’iPhone. Enregistrer une copie de la pièce jointe dans Fichiers. Créer dans Raccourcis une action de sélection de fichier, suivie de **Générer un hachage** réglée sur **SHA‑256**, puis d’**Afficher le résultat**. Sélectionner le `.cer` reçu. La somme SHA‑256 des octets du fichier DER est exactement son empreinte de certificat SHA‑256. Comparer le résultat à l’empreinte ci-dessus en ignorant la casse et les séparateurs `:`. Depuis la racine du dépôt, `sha256sum securetech-runtime.local/phase-c-tls/SecureTech-CA-test.cer` affiche la valeur de référence sur Ubuntu. En cas de différence, arrêter avant d’installer le certificat. [Action de hachage dans Raccourcis](https://matthewcassinelli.com/actions/generate-hash/)

Après vérification, ouvrir la même pièce jointe dans Mail. Dans Réglages, choisir **Profil téléchargé → Installer**, puis ouvrir **Général → Informations → Réglages des certificats** et activer la confiance totale pour **SecureTech CA locale de test**. Ouvrir `https://192.168.1.183:18443/api/status` dans Safari et vérifier `application=SecureTech` et `status=UP`. Dans Expo Go, recharger le projet et ouvrir **Diagnostic de connexion** en bas de l’accueil. Le titre doit indiquer **Diagnostic HTTPS du serveur**. L’adresse locale est configurée dans `mobile/.env.local` avec `EXPO_PUBLIC_HTTPS_PROBE_URL`. [Installation d’un profil sur iPhone](https://support.apple.com/fr-fr/102400) · [Confiance TLS sur iPhone](https://support.apple.com/fr-fr/102390)

Après le test, arrêter la pile Phase C avec `Ctrl+C` dans le terminal du script, puis supprimer le profil de test sur l’iPhone dans **Général → VPN et gestion de l’appareil**. Pour revenir au diagnostic du catalogue, retirer `EXPO_PUBLIC_HTTPS_PROBE_URL` de `mobile/.env.local` et recharger Expo. [Procédure Apple pour la confiance TLS](https://support.apple.com/fr-fr/102390)

## Résultats du 19 décembre 2026

| Contrôle | Résultat observé |
|---|---|
| TLS, liste des routes et filtrage par adresse | Autorité inconnue refusée, TLS valide avec l’autorité locale, `GET /api/status` à `200` en boucle locale. Un appel depuis Ubuntu vers le port iPhone a reçu `403`. Le test automatisé en mode LAN a aussi confirmé `404` pour l’authentification et l’administration, et `405` pour `POST /api/status`. |
| En-têtes | En-têtes injectés et cookies étrangers écartés. Le cookie conforme est transmis sans réécriture et un cookie sans `Secure` provoque `502`. Le profil ne transmet pas de `Set-Cookie`. |
| Connexion du compte fictif | `403` avant confirmation, `401` avec mauvais mot de passe, `200` après préparation du compte confirmé. Cookie `HttpOnly`, `Secure`, `SameSite=Strict` reçu. Profil accessible avec Bearer. |
| Renouvellement | Nouveau JWT et nouveau cookie émis. L’ancien refresh a renvoyé `200` au lieu de `401`. Le rejet des anciens jetons et la révocation de leur famille restent en échec ou à revalider après correction. |
| Déconnexion | `204`, cookie supprimé. Le serveur a effectivement refusé avec `401` le refresh utilisé pour cette déconnexion. |
| JWT après déconnexion | Le profil a immédiatement répondu `200` avec le JWT déjà émis. Durée annoncée à l’émission de 900 s. Le temps restant dépend de l’âge du jeton au logout. Le test n’a pas attendu son expiration. |
| Préparation du test sur iPhone | Mohammed BELEFQIH confirme avoir vérifié l’empreinte du certificat public de test avant de lui accorder sa confiance. |
| HTTPS sur iPhone, Safari | Validé par Mohammed BELEFQIH. `GET https://192.168.1.183:18443/api/status` a retourné `{"application":"SecureTech","status":"UP"}` sans avertissement TLS. |
| HTTPS sur iPhone, Expo Go | Validé par Mohammed BELEFQIH. L’écran **Diagnostic HTTPS du serveur** a confirmé la connexion à SecureTech. |
| Fin du test sur iPhone | Mohammed BELEFQIH confirme avoir supprimé le profil de certificat de test après les deux vérifications. |
| Persistance de la session sur iPhone | Validée dans Expo Go après correction de la rotation. Après fermeture complète et réouverture, le renouvellement a restauré la session avec `200`, sans nouvelle connexion. |
| Régression | TypeScript et ESLint passent. Jest à cache froid `52/52`, relais HTTP `10/10`, relais HTTPS `3/3`. |

Le profil CPU de Jest a attribué environ six secondes à la transformation initiale des dépendances de `ScrollView`, chargées à la demande pendant le premier rendu de l’accueil. Le test charge maintenant ce composant natif au niveau du module. La suite à cache froid a terminé en 15,2 secondes au total et le délai individuel de cinq secondes est inchangé.

La validation HTTPS sur iPhone est terminée. Le lot de rotation a ensuite passé **194 tests backend**, dont **9 contrôles sur Firestore Emulator**, et **24 tests frontend**. [Rapport des corrections backend](phase-c-corrections-backend.md)

Le lot suivant a harmonisé la confirmation d’e-mail et retiré les données sensibles des traces. Le contrat d’inscription sans session, l’adaptation React à valider et les prochains tests Expo Go sont documentés séparément. [Confirmation, renouvellement partagé et preuves SMTP](phase-c-confirmation-sessions.md)

Le commit web `af759f1` implémente la compatibilité d’inscription et le renouvellement partagé. Le parcours navigateur est validé. Sur iPhone, Mohammed BELEFQIH a confirmé la connexion, le profil, les deux renouvellements et la restauration à `200`, puis la déconnexion à `204` et le refus de renouveler à `401`. [Preuve du test manuel Expo Go](preuves/phase-c/session-expo-go-iphone.txt) · [Plan des écrans définitifs](phase-c-confirmation-sessions.md#plan-des-écrans-définitifs)

Les écrans de l’onglet **Compte** sont implémentés. La validation locale couvre les formulaires, la session, le catalogue de régression et le parcours réel des API avec Firestore Emulator et Mailpit. La procédure de reprise après arrêt de VS Code figure dans le rapport détaillé. [Interfaces réalisées et résultats](phase-c-confirmation-sessions.md#interfaces-réalisées-et-vérifiées-localement)

## Note à transmettre au responsable backend

Les chemins ci-dessous sont relatifs à la racine. Les clauses de session doivent être corrigées et retestées avant la mise à disposition des interfaces d’authentification mobile.

La [proposition de correction de la rotation et les scénarios de non-régression](phase-c-rotation-refresh.md) sont accompagnés des [preuves locales expurgées](preuves/phase-c/rotation-refresh-avant-correction.txt).

| Problème | Impact | Fichiers concernés et correction minimale |
|---|---|---|
| `emailVerified` incohérent | Login `true` et profil/refresh `false` pour le même compte confirmé. Les contrôles d’écran pourraient proposer une confirmation inutile. | `auth/service/AuthService.java`, `auth/dto/UserDto.java`, `users/service/UserServiceImpl.java` sous `backend/src/main/java/com/securetech/`. Utiliser un mapping commun renseignant la valeur réelle, puis comparer les trois réponses dans un test. |
| Jetons émis avant confirmation | `register` fournit un JWT et un refresh alors que `login` refuse ce même état. | `auth/service/AuthService.java` et `auth/controller/AuthController.java`. Faire de l’inscription une demande de confirmation, puis vérifier l’éligibilité avant d’émettre ou de renouveler une session. Aligner explicitement le contrat web avec l’équipe. |
| Rotation Firestore | Un refresh remplacé reste utilisable dans le laboratoire. Les documents de test montrent une divergence entre les deux marqueurs de révocation `revoked` et `isRevoked`. | `auth/repository/FirestoreRefreshTokenRepository.java`, `auth/model/RefreshTokenDocument.java`. Définir un seul champ persistant, corriger la rotation et les révocations de famille/utilisateur, traiter les documents existants à deux champs et ajouter un test avec l’émulateur. |
| Refresh, logout et persistance sur mobile | Le logout révoque le refresh présenté et le JWT déjà émis peut rester utilisable jusqu’à son expiration. Le mode cookie reste à valider après fermeture d’Expo Go. | `auth/controller/AuthController.java`, `auth/service/AuthService.java`, `backend/src/main/resources/application.yml`. Conserver le cookie comme premier choix et arrêter le flux en cas de refus. Si le stockage natif échoue, soumettre à l’équipe un contrat cohérent couvrant émission, rotation, stockage sécurisé et révocation. Documenter la fenêtre résiduelle du JWT ou déployer un mécanisme de révocation immédiate si le produit la requiert. |
| Liens sensibles dans les logs | Les liens de confirmation et de réinitialisation contiennent des jetons utilisables par un lecteur des traces. | `auth/service/EmailService.java`. Supprimer la journalisation des URLs et des détails SMTP sensibles, garder des événements génériques, puis utiliser une boîte SMTP locale pour les contrôles de liens. |
| OpenAPI `500` | La génération du contrat OpenAPI échoue localement. | `backend/pom.xml`. Spring Boot `4.1.2` et Springdoc `2.6.0` figurent dans la configuration. Confirmer l’exception racine, aligner les versions compatibles et ajouter un contrôle `GET /v3/api-docs` à `200`. [Matrice Springdoc](https://springdoc.org/faq.html) |

[OWASP Mobile Top 10](https://owasp.org/www-project-mobile-top-10/) · [OWASP MASVS](https://mas.owasp.org/MASVS/) · [OWASP MASTG](https://mas.owasp.org/MASTG/)

La Phase C est validée sur iPhone dans Expo Go par Mohammed BELEFQIH. Le test complet sur Android reste à effectuer. [Validation des écrans et des parcours](preuves/phase-c/interfaces-iphone-validation.txt)
