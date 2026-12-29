# SecureTech Mobile — Phase F

Plan général validé sur `feature/mobile`. La Phase F1 est validée sur l’émulateur Android. L’APK de la Phase F2 est validé manuellement sur Medium_Phone. La Phase F3 est clôturée après le second audit et la validation manuelle de SecureTech Audit F3. F4.1 a été vérifiée localement. La pipeline indépendante F4.2 a passé la recette locale avec le registre npm officiel. Le premier push de la Phase F4.2 vers `origin/feature/mobile` est confirmé. La première exécution GitHub Actions de la pipeline mobile a réussi. La CI commune du même push a échoué dans le job Backend et son diagnostic attend les logs.

La recette iPhone de la Phase E est consignée dans le commit `4a5658c`. Gitleaks 8.30.1, issu de l’archive épinglée par la CI et vérifiée par SHA-256, a analysé l’index et n’a détecté aucune fuite. Le contrôle a porté sur 18 fichiers, avec exclusion des fichiers locaux et des clés. La concurrence de paiements entre appareils reste un risque côté serveur. [Rapport Phase E](phase-e.md) · [Validation iPhone](preuves/phase-e/validation-iphone.txt)

L’énoncé `Projet-module-Sécurité-des-Apps.pdf`, retrouvé dans le dossier local `Mini projet`, demande de démontrer les 11 pratiques Tier 1 à l’échelle du projet. Les preuves mobiles complètent ce dossier commun avec les résultats des contrôles, leur intégration et la suite donnée aux détections. La couverture globale des 11 pratiques nécessite une revue avec ALLALI.

## F1 — Inventaire Ubuntu et recette Android

| Élément | Constat local | Suite après validation |
|---|---|---|
| Système | Ubuntu 24.04.5 LTS x86_64, 8 CPU logiques, 15 Gio de RAM, 157 Go libres selon l’affichage de `df -h`. | Réutiliser le poste Ubuntu. |
| Node.js | Le shell ouvre Node 22.23.2. Node 24.24.0 est installé via nvm et satisfait la plage du projet `>=24 <25`. | Activer Node 24 dans le terminal du projet, puis utiliser `npm ci`. |
| Java | JDK 17 et 21 présents. Java 17 est le défaut. Le composant React Native indique AGP 9.2.1, famille pour laquelle la documentation Android indique JDK 17 et Gradle 9.4.1 comme minimum. | Confirmer le JDK et le wrapper prescrits par le projet Expo natif généré. |
| Android Studio | Installé via Snap, build `AI-262.10968.63.2623.17128235`. | Ouvrir **SDK Manager** et **Device Manager**. |
| Android SDK | Installé sous `~/Android/Sdk`. API 34, 36 et 37.0 présentes. Build-Tools 34.0.0, 35.0.0, 36.0.0 et 36.1.0. Aucun `sdkmanager` trouvé dans le SDK ni dans Android Studio. | Installer **Android SDK Command-line Tools** et les versions manquantes demandées par la génération native. RN 0.88.2 indique min SDK 24, cible 36, compilation 37, Build-Tools 37.0.0 et NDK 27.1.12297006 dans son catalogue. Le projet de développement généré fixe le wrapper à Gradle 9.4.1 et hérite des paramètres SDK et NDK déclarés par le modèle Expo. |
| ADB et émulateur | ADB système et ADB SDK 37.0.1, émulateur SDK 37.2.12. Images x86_64 API 34 et 36.1. Quatre AVD configurés, dont Pixel_4a. L’hôte expose VT-x et `/dev/kvm`, avec l’utilisateur dans le groupe `kvm`. | Utiliser l’ADB du SDK, vérifier l’accélération au démarrage, puis lancer un AVD dédié. Garder les données des AVD existants. |
| Gradle | Aucune commande `gradle` dans le PATH, aucune distribution épinglée par un wrapper Android versionné. Le cache contient 8.10.2, 8.13 et 9.6.0. | Utiliser le wrapper produit par Expo et consigner la version et les paramètres effectivement utilisés. |
| Docker | CLI 29.10.2 présent. Le socket existe et le compte actuel ne peut pas y écrire. | Valider un accès rootless ou un moteur local administré avant de démarrer MobSF. |

Le lockfile fixe Expo 58.1.4 et React Native 0.88.2. La copie native de développement utilise le modèle Expo Android `58.0.40` et l’identifiant local du laboratoire F1. Elle permet de maîtriser la configuration TLS et de vérifier le transport de cookies. La validation iPhone sous Expo Go reste la référence iOS. [Compilation native Expo](https://docs.expo.dev/guides/local-app-development/) · [Compatibilité AGP 9.2](https://developer.android.com/build/releases/agp-9-2-0-release-notes)

**HTTPS et données de recette.** Réutiliser les contrôles du relais et un certificat valide pour le nom ou l’adresse réellement utilisée par l’émulateur. Configurer le seul certificat de laboratoire approuvé avec des ancres de confiance limitées à la variante Android de développement via `debug-overrides`, si nécessaire. Vérifier le succès avec le certificat attendu et le refus d’un certificat non approuvé ou d’un nom incorrect. Conserver Firestore Emulator et Spring Boot en boucle locale. Utiliser deux comptes fictifs, une boîte SMTP locale et une commande livrée fictive. [Configuration réseau Android](https://developer.android.com/privacy-and-security/security-config)

| Phase | Parcours Android à rejouer | Preuve attendue |
|---|---|---|
| A | Lancement, navigation et disponibilité du backend sur HTTPS. Reprise après une indisponibilité. | Statut du service, résultat TLS et résultat de la reprise. |
| B | Accueil, catalogue, catégories, recherche, filtres, pagination, fiches, images HTTPS et avis publics. | Captures avec données fictives et preuve que la pagination s’arrête. |
| C | Inscription avec confirmation par SMTP local, connexion, profil, édition et récupération. Deux renouvellements, arrêt complet du processus Android, réouverture et restauration sans saisir d’identifiants, puis logout. | Attributs `HttpOnly`, `Secure` et portée du cookie vérifiés sans sa valeur. Rotation confirmée par les assertions backend. Profil et refresh autorisés pendant la session, refus `401` après logout. Vérifier aussi les renouvellements simultanés dans l’application et l’absence de données du premier compte après bascule. |
| D | Ajouter, modifier et supprimer dans le panier. Adresse, commande, historique, détails et annulation autorisée. Reprise après résultat réseau incertain. | Montants et statut serveur, vérification d’idempotence et isolation A/B. |
| E | Simuler le refus et le succès, actualiser le statut, publier, afficher et supprimer un avis, contrôler l’éligibilité et l’isolation. | Résultats visibles et états serveur correspondant aux opérations. La concurrence interappareils reste un risque à traiter avec le backend. |

## F2 — APK local de développement et APK d’audit

- **Développement** — Dans un espace de build isolé, installer par le lockfile avec Node 24, générer le projet Android avec Expo Prebuild et compiler la variante debug via `expo run:android`. Elle utilise l’environnement de laboratoire et la signature de développement. Vérifier les paramètres Gradle et conserver la trace des versions.
- **Audit** — Dans un espace propre issu d’un commit identifié, utiliser un environnement de build contrôlé, puis `npx expo prebuild --platform android` et `./gradlew --no-daemon app:assembleRelease` après avoir configuré la signature d’audit. Épingler le modèle de génération, le wrapper et les composants SDK. Utiliser un identifiant Android approuvé, des origines HTTPS explicites et une clé dédiée à l’audit, stockée hors dépôt. Consigner la version des outils et le SHA-256 de l’APK. L’APK d’audit sert à l’analyse locale et représente la configuration de release. Toute distribution ultérieure relève de l’équipe.
- **Variables et données** — Les variables `EXPO_PUBLIC_*` sont publiques dans le bundle. Exclure `.env.local` et les fichiers de laboratoire du contexte de build. Faire vérifier explicitement `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_AUTH_API_ORIGIN` et `EXPO_PUBLIC_AUTH_WEB_ORIGIN`. La variante d’audit doit être dépourvue de l’origine de diagnostic `EXPO_PUBLIC_HTTPS_PROBE_URL`, des adresses de LAN, certificats de laboratoire, données fictives, credentials ou écrans de diagnostic empaquetés. Garder les sources maps et preuves de contrôle dans l’espace d’audit privé.
- **Contrôles de l’APK** — Examiner le manifeste fusionné avec `apkanalyzer manifest print`, les permissions avec `apkanalyzer manifest permissions`, le contenu et les ressources avec `apkanalyzer files list`, la signature et le certificat public avec `apksigner verify --print-certs`. Vérifier l’identifiant, SDK min/cible, permissions nécessaires, composants exportés, schémas, sauvegardes, `debuggable=false`, blocage des connexions en clair et ancres de confiance attendues. Examiner le bundle et ses assets à la recherche de données et de configurations de laboratoire et corroborer le contrôle des diagnostics à l’exécution.
- **Prérequis de release** — `app.json` ne fixe pas encore `android.package`. Le dépôt ne contient ni projet Android généré ni APK de cette phase. Les permissions, la signature, le manifeste et le contenu de release restent donc à vérifier sur l’artefact.

[Compilation release Expo](https://docs.expo.dev/guides/local-app-production/) · [Variables Expo](https://docs.expo.dev/guides/environment-variables/) · [Analyseur d’APK Android](https://developer.android.com/tools/apkanalyzer) · [Vérification de signature](https://developer.android.com/tools/apksigner)

## F3 — Audit local et dépendances

L’analyse statique utilise une image MobSF officielle épinglée par version et digest, exposée uniquement sur `127.0.0.1`. Charger uniquement l’APK d’audit dans le conteneur local. Réserver un répertoire aux rapports JSON et PDF, limiter les accès et la rétention, et restreindre les sorties réseau après récupération de l’image et des données nécessaires. Les résultats MobSF sont revus sur le manifeste, le bundle et le code correspondant. Les vérifications dynamiques utilisent l’AVD local et Firestore Emulator. [Documentation MobSF](https://mobsf.github.io/docs/)

| Pratique | Outil | Intégration | Détection | Résultat | Action corrective |
|---|---|---|---|---|---|
| Données et secrets — MASVS-STORAGE, PRIVACY | MobSF, Gitleaks, inspection locale | APK d’audit et scénario Android de changement de compte | Variables en clair, données après logout, journaux et bundle | Gitleaks Phase E réussi sur l’index. Contrôles Android non exécutés. | Retirer toute donnée sensible persistée ou distribuée. Rejouer logout et bascule de compte. |
| Authentification — MASVS-AUTH, API2 | Jest, Spring et AVD | Tests de contrat et recette F1 | Attributs de cookie, restauration, révocation et rotation | iPhone validé en Phase C. Équivalent Android non exécuté. | Corriger le transport ou le contrat avec l’équipe si les critères échouent. |
| HTTPS — MASVS-NETWORK, Mobile M5 | Configuration réseau Android, tests TLS locaux | Variantes debug et release séparées | Trafic en clair, identité TLS non valide, inclusion d’une CA de test | HTTPS iPhone validé dans le laboratoire. APK Android non vérifié. | Corriger les origines et la configuration de confiance, puis recompiler. |
| Permissions et intégration — MASVS-PLATFORM | Analyseur APK et MobSF | Examen du manifeste fusionné et de l’artefact final | Permissions excessives, export, sauvegarde et URI | Non exécuté | Réduire le manifeste et confirmer les opérations légitimes. |
| Entrées et autorisations — MASVS-CODE, API1/API3/API6 | Jest, tests Spring et Emulator | Jeux de données A/B, vérification backend et interface Android | Validation des entrées et contrôles d’appartenance, paiement et avis | Isolation iPhone Phase E confirmée. Android et concurrence interappareils non vérifiés. | Corriger côté serveur avec l’équipe si le contrat échoue. |
| Chaîne logicielle — Mobile M2 | npm audit, lockfile, graphe npm et Metro | Audit complet et inventaire du bundle | Vulnérabilités directes et transitives et présence dans l’artefact | 22 entrées modérées en Phase E. Exposition dans l’APK à confirmer. | Mettre à jour par changement compatible et vérifié. Documenter les alertes ouvertes. |
| Configuration et distribution — MASVS-CODE et PLATFORM | Gradle, apksigner, MobSF | Contrôle du manifeste, signature et bundle release | Signature, options de laboratoire, mode debug et secrets | Non exécuté | Bloquer la distribution de l’artefact jusqu’à correction et nouveau scan. |

Les références MASTG servent à définir les procédures de vérification associées aux contrôles MASVS. La démonstration consigne pour chaque test le commit, l’environnement, la version de l’outil, le résultat et la preuve expurgée. Les états utilisés sont réussi, échoué, non exécuté et risque résiduel. Le verdict est limité au périmètre effectivement vérifié. [OWASP Mobile Top 10](https://owasp.org/www-project-mobile-top-10/) · [OWASP MASVS](https://mas.owasp.org/MASVS/) · [OWASP MASTG](https://mas.owasp.org/MASTG/) · [OWASP API Security Top 10](https://owasp.org/www-project-api-security/)

### Analyse des 22 entrées npm déjà consignées

L’audit Phase E compte 22 paquets signalés, tous modérés, et cinq avis sources dans la preuve, trois sur `glob` et deux sur `minimatch`. Les autres entrées propagent ces avis via leurs dépendances. [Audit Phase E](preuves/phase-e/audit-npm.txt)

| Graphe vérifié | Usage et classement |
|---|---|
| `@react-native/jest-preset` et `jest-expo` | Dépendances directes de test, marquées développement dans le lockfile. |
| Jest, ses modules `@jest/*`, Babel Istanbul et `test-exclude` | Outils de tests et de couverture. Une partie du graphe reste dans `npm ls --omit=dev` via `expo-router → @testing-library/react-native → jest`. Leur présence sur le poste de build ne prouve pas leur présence dans le bundle Android. |
| `expo → @expo/fingerprint → minimatch` | Expo fournit le runtime, et cette chaîne particulière mène à l’outillage Node d’empreinte de build. Le graphe `--omit=dev` montre aussi `glob` et `minimatch` dans la chaîne Jest. Inspecter les modules réellement embarqués avant d’attribuer ces avis à l’exécution Android. |

Le premier audit F comparera les rapports complets et `--omit=dev` pour le même lockfile, puis rapprochera les chaînes du graphe de modules Metro et de l’APK. Chaque décision conservera l’identifiant de l’avis, la version résolue, l’exposition, le propriétaire et l’action. Toute modification fera l’objet d’un contrôle de compatibilité Expo et d’une nouvelle recette. Les alertes de l’outillage restent pertinentes pour la CI. Aucune correction forcée n’est prévue.

## F4 — Pipeline de sécurité mobile indépendante

L’accord avec ALLALI réserve la CI mobile aux pushes sur `feature/mobile`, avec une gate, des scans et des preuves propres. Aucun déploiement mobile n’est prévu. Le [plan F4](phase-f4-plan.md) conserve la correspondance Tier 1, les preuves de F4.1 et les résultats locaux de F4.2. La gate locale a réussi avec 22 alertes npm modérées dans le graphe complet et 20 dans le graphe filtré. Les deux rapports comportent zéro alerte élevée ou critique. GitHub Actions a confirmé la réussite de la pipeline mobile #1. La CI commune #56 du même push a échoué dans le job Backend. Les deux exécutions sont documentées en fin de rapport. Le build APK, MobSF et l’IA ne sont pas inclus dans F4.2.

## Actions manuelles et conditions de démarrage

1. Consigner la recette manuelle Android avant de lancer les phases APK d’audit et MobSF. Cette étape est terminée.
2. Dans Android Studio, confirmer le chemin du SDK, ouvrir **SDK Manager**, accepter les licences SDK et valider l’installation des outils requis. Dans **Device Manager**, choisir l’AVD à réserver à SecureTech. Le groupe KVM est déjà présent sur Ubuntu.
3. Confirmer avec l’équipe l’identifiant Android, les origines HTTPS autorisées pour le build d’audit et le responsable de la clé de signature. Confirmer un accès à un moteur local pour MobSF, de préférence rootless.
4. Rejouer la grille F1 dans l’émulateur avec les deux comptes fictifs déjà prévus, puis valider les résultats réels avant de conclure la recette Android.
5. Obtenir l’autorisation finale avant de créer la branche distante F4.2. Le registre npm officiel est approuvé et la recette locale a réussi.

## Journal de réalisation F1

### Environnement et lancement

- L’inventaire du 20 décembre confirme Java 17.0.21.1, Node 22.23.2 par défaut, Node 24.24.0 pour le projet, ADB 37.0.1 et Android Emulator 37.2.12. Les variables du SDK et du JDK étaient chargées pour le seul terminal de travail.
- L’AVD **Medium_Phone** a démarré en mode temporaire. ADB a indiqué `device`, `sys.boot_completed=1`, Android 16, API 36 et architecture x86_64. Les deux sondes TLS ont été exécutées dans l’AVD sans réinitialiser ses données existantes. **Device Manager → Play** permet de relancer le même profil avec une fenêtre. Si le profil manque sur un autre poste, choisir **Create Device → Phone → Medium Phone**, image Google Play x86_64 Android 16, et garder la mémoire proposée par Android Studio.
- Firestore Emulator, Spring Boot et Mailpit ont été exécutés sur la boucle locale. Le catalogue fictif contenait 12 catégories, 65 produits et 111 avis avant la recette.
- Les redirections ADB séparaient les trois relais HTTPS et le port Metro. Les relais ont rejeté les routes et méthodes hors périmètre.
- L’identité TLS du serveur de boucle locale a été vérifiée. Seule la copie native debug embarquait l’ancêtre de confiance public du laboratoire. Le trafic HTTP de développement était limité à Metro sur la boucle locale.

### Installation guidée dans Android Studio

1. À l’accueil d’Android Studio, ouvrir **More Actions → SDK Manager**. Depuis un projet ouvert, choisir **Tools → SDK Manager**.
2. Vérifier **Android SDK Location** → `~/Android/Sdk`. Dans **SDK Platforms**, l’API 37.0 est déjà présente pour la compilation. L’AVD reste sur Android 16 API 36.
3. Dans **SDK Tools**, cocher **Show Package Details**. Cocher **Android SDK Command-line Tools (latest)**, **Android SDK Build-Tools → 37.0.0** et **NDK (Side by side) → 27.1.12297006**. Laisser les composants déjà installés cochés. Ajouter un composant CMake seulement si la compilation indique la version exacte qu’elle attend.
4. Cliquer sur **Apply**, puis **OK**. Lire les licences. Si tu les approuves, choisir **Accept**, **Next**, puis attendre **Finish**. Lorsque l’installation se fait en terminal, `sdkmanager --licenses` affiche les licences en attente. [Documentation sdkmanager](https://developer.android.com/tools/sdkmanager)
5. Dans **Tools → Device Manager**, démarrer **Medium_Phone**. Avec le SDK configuré, vérifier l’état `device` avec `adb devices -l`.

### Ouvrir SecureTech sur l’émulateur

Utiliser les lanceurs et paramètres conservés dans le dossier privé de recette après l’installation des composants SDK.

- Démarrer Spring Boot, Firestore Emulator, Mailpit et Metro localement.
- Compiler la variante debug. Identifier l’AVD avec ADB, appliquer les redirections et ouvrir SecureTech.
- Vérifier **Connecté à SecureTech**, puis rejouer la grille du catalogue et la session avec les comptes fictifs. Les liens de confirmation et de réinitialisation se consultent dans Mailpit depuis un navigateur de recette qui valide le certificat.
- Après connexion, ouvrir le profil. Dans les réglages Android, ouvrir la fiche de l’application SecureTech de développement, choisir **Forcer l’arrêt**, puis rouvrir l’application dans l’AVD. Le profil restauré valide le scénario de fermeture complète si la nouvelle demande de refresh réussit. Rejouer ensuite la déconnexion, le refus d’un nouveau refresh via le diagnostic de développement, puis basculer vers le compte B et vérifier l’absence des données de A.
- Avec le compte A, conserver la commande fictive livrée pour tester l’avis. Créer une nouvelle commande pour le paiement simulé, effectuer un refus puis une réussite et vérifier l’état après relecture. Utiliser une autre commande en attente pour vérifier l’annulation. Le compte B doit conserver des données distinctes. Ne noter dans les preuves que les résultats et les codes HTTP.

La preuve iOS existante porte sur Expo Go sur l’iPhone. Sur Android, le diagnostic de la variante native de développement a confirmé la restauration par le cookie après l’arrêt complet du processus. Mohammed BELEFQIH a confirmé que la recette manuelle proposée sur **Medium_Phone** s’est bien déroulée. Cette validation globale complète les preuves automatisées ci-dessous.

### Résultats F1 constatés

La plateforme Android 37.0, les Build-Tools 37.0.0 et le NDK 27.1.12297006 sont présents. Gradle a demandé CMake 3.22.1 et l’a installé après vérification de la licence Android SDK existante. La commande `sdkmanager` reste absente du SDK inspecté. La première tentative avec le wrapper Gradle 9.4.1 a échoué sur la résolution DNS du dépôt de plugins. Le téléchargement de l’artefact officiel a réussi lors d’une tentative suivante. L’extension Java de VS Code a ensuite détenu le verrou Gradle de la copie ouverte dans le dépôt. La compilation de développement a réussi dans une copie temporaire hors de VS Code, avec deux workers. Le build x86_64 est signé pour le développement et a été installé par ADB.

Au premier démarrage, la politique réseau Android a refusé la connexion HTTP initiale de Metro. Après la redirection ADB de Metro sur la boucle locale, l’accueil, le catalogue et le diagnostic de connexion ont fonctionné. Les origines API restent en HTTPS.

| Pratique | Outil | Intégration | Détection | Résultat | Action corrective |
|---|---|---|---|---|---|
| Confiance TLS Android | ADB et sonde Android `HttpsURLConnection` | AVD API 36 et trois relais HTTPS derrière `adb reverse` | Confiance de la CA et différence entre erreur TLS et service indisponible | Réussi. Trois codes 200 avec la CA, trois refus TLS avec le magasin système seul. Un port inutilisé a produit une erreur de connexion dans les deux cas. | Conserver la CA dans la seule variante locale debug. Rejouer le contrôle dans SecureTech. |
| Session et révocation | Script HTTPS local, Spring Boot, Mailpit, Firestore Emulator et ADB | Comptes fictifs, assertions sur le cookie et diagnostic natif Expo | Attributs, rotation, confirmation SMTP, persistance après arrêt complet puis révocation | Réussi côté API. `201` sans session, `403` avant confirmation, confirmation et réinitialisation `200`, rotation puis ancien cookie `401`. Sur Android, connexion, profil, refresh et restauration sans identifiants `200`, logout `204`, refresh révoqué `401`. | Conserver ce scénario pour les régressions Android. |
| Autorisations et parcours métier | Scripts HTTPS locaux et Firestore Emulator | Deux comptes distincts et produit livré fictif | Routes interdites, idempotence, montant, paiement et avis | Réussi côté API. Retrait unique du stock, rejeu divergent `409`, opérations tierces refusées, simulateur et avis conformes aux assertions. | Rejouer les mêmes parcours sur l’interface Android. |
| Journalisation | Contrôle local des valeurs du scénario | Journaux de Spring, des relais, du web et de Mailpit du laboratoire relancé | Identifiants sensibles, JWT, cookies et message de mot de passe généré | Le premier démarrage Spring a journalisé un mot de passe de secours généré. Après redémarrage et contrôle ciblé, aucune des valeurs recherchées ne figurait dans les journaux examinés. | Filtrer le message du composant Spring dans le seul lanceur F1. Contrôler aussi les journaux Android lors de la recette. |
| Régressions et démarrage | TypeScript, ESLint, Jest, Expo Metro, Gradle et ADB | Sources de la Phase E et copie Android de développement | Régressions JS, bundle, build natif, installation et navigation | Réussi. 85 tests Jest, bundle Metro `200`, build debug signé, accueil et catalogue ouverts sur l’AVD, diagnostic HTTPS connecté. Recette manuelle confirmée par Mohammed BELEFQIH. | Conserver la grille des parcours A à E pour les régressions. |

[Preuve locale expurgée F1](preuves/phase-f1/controle-local.txt)

## Journal de réalisation F2

### Régression et configuration du build

L'état Git initial était `feature/mobile` au commit `4a5658c`, avec le rapport et les preuves F1 en cours de suivi local. La recette Android de Mohammed BELEFQIH et les résultats initiaux restent consignés. TypeScript, ESLint, les 85 tests Jest et les 16 tests de relais ont été rejoués avec succès. La suite HTTPS de laboratoire utilise le dossier de certificats F1 uniquement pour sa propre exécution. [Preuve F1](preuves/phase-f1/controle-local.txt)

Le projet Android d'audit provient d'une copie temporaire du commit `4a5658c`. Il réutilise Node 24.24.0, Expo 58.1.4, React Native 0.88.2 et le modèle Expo 58.0.40. La chaîne native utilise Java 17.0.21.1, Gradle 9.4.1, Android Gradle Plugin 9.2.1, compile SDK 37, SDK cible 36, SDK minimal 24, Build-Tools 37.0.0, NDK 27.1.12297006 et CMake 3.22.1. Le lockfile est installé avec `npm ci`. Le cache hors ligne était incomplet, donc npm a récupéré les dépendances manquantes depuis son registre avant la compilation locale.

- **F1** utilise son propre paquet, le bundle de développement Metro et la confiance TLS limitée à la variante debug.
- **F2** utilise le paquet local provisoire `com.securetech.audit`, le libellé **SecureTech Audit** et la signature d'audit dédiée. L'identifiant sert à installer les deux variantes côte à côte. L'identifiant de distribution reste une décision d'équipe.
- Le profil d'audit retire la signature debug du type release généré, refuse le HTTP en clair, autorise les certificats du magasin système Android, bloque la sauvegarde Android et le transfert des données applicatives, et retire les permissions de superposition et de stockage historique. Ces réglages s'appliquent uniquement à la copie Android d'audit. [Build release local Expo](https://docs.expo.dev/guides/local-app-production/) · [Politique réseau Android](https://developer.android.com/privacy-and-security/security-config) · [Sauvegarde Android](https://developer.android.com/identity/data/autobackup)

### Commandes et traçabilité

Depuis une copie temporaire issue de `git archive`, avec Node 24 puis le SDK Android et le JDK 17 installés, la recette exécute les commandes suivantes.

```bash
npm ci --no-audit --no-fund
EXPO_NO_DOTENV=1 CI=1 npx expo prebuild --platform android --no-install --template /chemin/expo-template-58.0.40.tgz
# Appliquer le profil local d'audit configure-release.py.
cd android
./gradlew --no-daemon --no-parallel --max-workers=2 --console=plain \
  -PreactNativeArchitectures=x86_64,arm64-v8a :app:assembleRelease
```

Le lanceur d’audit écarte les variables `EXPO_PUBLIC_*`, empêche le chargement des fichiers d’environnement, aligne l’APK et le signe avec `apksigner`. La clé et les paramètres privés de signature sont conservés hors Git.

- SHA-256 du lockfile npm `6fab7ba34f44e5e5cbec2a87e63ff43adca4b865e8da25d026cbd04ca7fe6d80`
- SHA-256 du modèle Expo `ae6ee819dd6d59016ff37668b2f393603691959b5063184e76a82883a84e0d56`

### Origines réseau et contrôle manuel

Le build d'audit est compilé sans origine API ou web. Le démarrage autonome et la navigation se testent à l'état invité. Le catalogue et le compte suivent l'état prévu pour une origine absente. La recette fonctionnelle avec le backend fictif reste couverte par la Phase F1.

Pour une prochaine recette réseau en release, l'équipe doit désigner les origines de test et le nom DNS réellement servi. Il faut un certificat dont le nom correspond et dont la chaîne est reconnue par le magasin système Android normal, ainsi qu'un backend de test qui utilise Firestore Emulator. Renseigner à la compilation `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_AUTH_API_ORIGIN` et, si les parcours web sont testés, `EXPO_PUBLIC_AUTH_WEB_ORIGIN`. Adapter la liste explicite du lanceur pour ne conserver que ces origines HTTPS approuvées, sans fichiers ou variables de laboratoire. Toute valeur `EXPO_PUBLIC_*` devient publique dans le bundle.

L'artefact est déjà installé sur **Medium_Phone**. En cas de réinstallation, ouvrir l’émulateur via **Device Manager** dans Android Studio, puis exécuter les commandes suivantes depuis la racine du dépôt. Renseigner le numéro affiché et le chemin local de l’APK d’audit vérifié.

```bash
ADB="$HOME/Android/Sdk/platform-tools/adb"
"$ADB" devices -l
APPAREIL_AUDIT=emulator-NNNN
APK_AUDIT=/chemin/vers/SecureTech-audit.apk
"$ADB" -s "$APPAREIL_AUDIT" install -r "$APK_AUDIT"
"$ADB" -s "$APPAREIL_AUDIT" shell am start -n com.securetech.audit/.MainActivity
```

Ouvrir **SecureTech Audit**, vérifier l'accueil, puis les onglets **Catalogue** et **Compte**. Pour cet artefact autonome sans origine API, les messages attendus sont **Catalogue indisponible** et **Session indisponible**. L'APK s'installe à côté du build F1. Cette validation manuelle de F2 est consignée dans le journal F3.

### Artefact signé et contrôles de sécurité F2

La première compilation a été annulée après déconnexion du client de Gradle. Aucun APK release n'existait avant la reprise. Le même répertoire temporaire, la même clé d'audit et les résultats intermédiaires ont été réutilisés. Gradle a terminé en 3 min 22 s avec 171 tâches à jour, sur 507. R8 et `lintVitalRelease` ont été exécutés. [Preuve APK](preuves/phase-f2/controle-apk.txt)

| Caractéristique | Valeur vérifiée |
|---|---|
| Artefact | `SecureTech-audit.apk` |
| Taille | 54 403 939 octets, soit environ 51,9 Mio |
| SHA-256 | `66b2e84939176ad5490d7f6082909cf8a112f5f91bf2155ff62f26ff9245a776` |
| Version et identifiant | `0.1.0`, versionCode 1, `com.securetech.audit` |
| Plates-formes | `arm64-v8a`, `x86_64`. API minimale 24, API cible 36, compilation 37. |
| Signature | Un signataire d'audit. Schémas APK v2 et v3 vérifiés. Alignement contrôlé. |
| SHA-256 du certificat public de signature | `9492147d27f5cf8af2128f86f457cfb404c1e33735d7d54e258c0bacdfbc12e4` |

| Pratique | Outil | Intégration | Détection | Résultat | Action corrective |
|---|---|---|---|---|---|
| Intégrité de l'artefact | Gradle, zipalign, apksigner | Variante release R8, signature locale dédiée | APK mal aligné, APK non signé ou signataire inattendu | Signature v2/v3 et alignement valides. | Conserver la référence du commit et l'empreinte du fichier signé. |
| Configuration release et permissions | AAPT2 et manifeste fusionné | Inspection de l'APK signé et de ses ressources compilées | Mode debug, permissions sensibles, composants exportés | APK non débogable. Permissions `INTERNET`, `VIBRATE` et permission interne de signature `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`. Activité `MainActivity` et récepteur AndroidX `ProfileInstallReceiver` exportés. Ce dernier exige `android.permission.DUMP`. Les deux fournisseurs AndroidX/Expo sont privés. | Garder le minimum de permissions. Le schéma `securetech-audit` est local à la variante. Vérifier avec l'équipe le périmètre des liens avant une distribution. |
| Transport et sauvegardes | AAPT2 et table des ressources | Résolution des XML renommés par l'optimisation de l'APK | HTTP en clair, confiance de test, sauvegarde et transfert des données | HTTP bloqué. Seules les CA système sont déclarées. Sauvegarde historique désactivée. Règles Android 12+ excluant les domaines app des sauvegardes cloud et transferts. | Utiliser un nom DNS et une chaîne TLS approuvés pour la prochaine recette avec l'API. |
| Fuites dans les artefacts | Liste ZIP, chaînes Hermes, Gitleaks 8.30.1 | Inspection locale du bundle et des ressources textuelles sélectionnées | Secrets, fichiers privés, CA ou marqueurs du laboratoire | Aucun secret détecté sur 2,36 MB de données analysées. Détection ciblée négative pour les marqueurs F1. | Rejouer ces contrôles pour chaque nouvel artefact. |
| Exécution autonome | ADB et interface Android | Installation à côté de la variante F1 sur Medium_Phone | Dépendance à Metro, à Expo Go ou à une redirection de développement | APK installé. Accueil, Catalogue et Compte ouverts sans installation Expo Go, serveur Metro ni redirection Metro. Les écrans réseau affichent l’indisponibilité attendue. | Faire valider manuellement l’APK avant la Phase F3. |

Restent à couvrir lors d'une recette réseau release les appels métier, le cycle de session et les contrôles négatifs TLS sur une origine approuvée. Les contrôles statiques décrivent la politique intégrée à l'APK. La variante d'audit actuelle ne contient aucune origine serveur. L'AVD x86_64 seul sert au test d'exécution de cette phase. Les messages d'erreur applicatifs mentionnent encore parfois le relais de développement. Une formulation générique pour la release pourra être ajoutée au client d'API sans changer son comportement. Gradle signale également des appels d'API de plugin obsolètes en prévision de Gradle 10. La chaîne validée reste épinglée sur 9.4.1 pour cette recette.

[Méthode MASTG d'inspection du manifeste](https://mas.owasp.org/MASTG/techniques/android/MASTG-TECH-0150/) · [Contrôle MASTG du mode débogable](https://mas.owasp.org/MASTG/tests/android/MASVS-RESILIENCE/MASTG-TEST-0039/) · [Contrôle MASTG des exclusions de sauvegarde](https://mas.owasp.org/MASTG/tests/android/MASVS-STORAGE/MASTG-TEST-0216/)

### Revalidation sur Medium_Phone après signalement de l’écran rouge

ADB a identifié l’application au premier plan comme le paquet du laboratoire F1, version `0.1.0`, versionCode 1, avec le drapeau `DEBUGGABLE`. Le paquet `com.securetech.audit` était absent de cette session de l’émulateur. L’APK F1 installé avait une empreinte différente de l’APK d’audit. L’écran rouge concernait donc le lancement de la variante de développement.

L’APK signé a été installé sous son identifiant distinct `com.securetech.audit`. La lecture de son `base.apk` par ADB a confirmé une empreinte SHA-256 identique à celle de l’artefact. L’empreinte du paquet F1 est restée identique et aucune donnée d’application n’a été effacée. L’APK d’audit contient `assets/index.android.bundle`, un bundle Hermes de 2 163 608 octets.

Après `am force-stop com.securetech.audit`, le lancement explicite de `com.securetech.audit/.MainActivity` a affiché l’accueil, puis les onglets Catalogue et Compte. Les ports de Metro étaient fermés, aucun tunnel ADB Metro n’était actif et Expo Go était absent. La variante d’audit est affichée au premier plan. [Preuve APK et revalidation](preuves/phase-f2/controle-apk.txt)

## Journal de réalisation F3

Mohammed BELEFQIH a validé **SecureTech Audit** sur Medium_Phone. Le lancement autonome et les états d’indisponibilité du catalogue et de la session correspondent à la variante F2 livrée sans serveur. Avant l’audit, l’APK de **54 403 939 octets** a de nouveau été comparé au SHA-256 F2 `66b2e84939176ad5490d7f6082909cf8a112f5f91bf2155ff62f26ff9245a776`. L’empreinte correspond. L’APK, son certificat et le commit applicatif `4a5658c` sont préservés. [Validation F2](preuves/phase-f2/controle-apk.txt)

### Exécution locale de MobSF

Docker est installé et son socket appartient à `root:docker`. Le compte de travail ne peut pas y accéder et `sudo` demande un mot de passe. Docker rootless existe comme option, mais Ubuntu ne fournit pas actuellement les utilitaires `newuidmap` et `newgidmap` dans cet environnement. Une installation native MobSF demande un environnement Python isolé et des outils Java et PDF supplémentaires. Aucun groupe ni permission Docker n’a été changé. [Docker rootless](https://docs.docker.com/engine/security/rootless/) · [Installation MobSF](https://mobsf.github.io/docs/#/installation)

Le lanceur de MobSF utilise l’image officielle v4.7.1. Le registre attribue à la variante Linux amd64 le digest `sha256:76298df5a4fbd78e24a098e083249b92b90866ed4612941fa34cd3a830188b9c`. Exécuter le lanceur à la racine du dépôt depuis un terminal Ubuntu interactif. Le mot de passe sudo reste saisi dans le terminal. Après téléchargement de l’image, le conteneur utilise `--network none`, sans port publié. L’API MobSF est interrogée sur sa propre boucle locale. VirusTotal et l’analyse de réputation de domaines sont désactivés. Seul l’APK vérifié est copié dans le conteneur. Les rapports bruts sont conservés dans un dossier local ignoré par Git. [Version MobSF épinglée](https://github.com/MobSF/Mobile-Security-Framework-MobSF/releases/tag/v4.7.1)

### Contrôles indépendants et tri initial

| Pratique | Outil | Intégration | Détection | Résultat | Action corrective |
|---|---|---|---|---|---|
| Intégrité et manifeste, MASVS-PLATFORM | apksigner, AAPT2, zipalign | Inspection du fichier signé F2 | Signataire, permissions, composants exportés et mode débogable | Réussi. Signatures v2/v3, pas de mode débogable. `MainActivity` exportée pour le lanceur et le schéma local. Le récepteur AndroidX exige la permission système `DUMP`. | Conserver les exports nécessaires. Confirmer l’usage du schéma avant une distribution publique. |
| HTTPS, MASVS-NETWORK, Mobile M5 | AAPT2 et revue TypeScript | Lecture XML compilée et client d’API | HTTP en clair, CA de laboratoire, paramétrage HTTPS et redirections | Réussi en statique. Politique système uniquement. Aucun test de bout en bout TLS avec l’APK F2 et un serveur. | Valider les origines exactes au build et vérifier l’identité TLS sur une recette release. |
| Secrets et stockage, MASVS-STORAGE et PRIVACY | Gitleaks 8.30.1, inspection du bundle, Jest | Chaînes Hermes et ressources textuelles, inspection des sauvegardes, tests Compte | Valeurs sensibles, stockage JS, libération de session locale | Aucune détection dans les données analysées. Sauvegarde bloquée par la configuration. Le JWT d’accès reste en mémoire dans le client, le cookie de renouvellement est géré par le transport natif. Deux suites Jest, 13 tests réussis. | Vérifier les journaux, caches, cookies et données après changement de compte dans une recette release connectée. |
| Déconnexion, MASVS-AUTH | Revue de `session.ts` et test Jest existant | Gestion d’un logout dont la révocation réseau ne peut pas être confirmée | Écart entre effacement mémoire et invalidation du cookie | Gestion d’erreur confirmée en code. Le client efface la session mémoire, mais ne conserve aucun verrou durable empêchant la restauration suivante. Impact potentiel moyen si un cookie valide subsiste. L’impact en release connectée reste à confirmer. | Afficher « Déconnexion non confirmée », puis empêcher la restauration automatique jusqu’à nouvelle connexion ou confirmation serveur. Proposer un marqueur local non sensible si nécessaire, sans stocker le token. |
| Dépendances, Mobile M2 | npm lockfile, avis GitHub, carte Metro du build F2 | Inventaire des versions et rapprochement avec les modules incorporés | 22 entrées historiques et cinq avis sources concernant glob et minimatch | Dépendances affectées confirmées sur le poste de build. Ces deux paquets sont absents des 1 159 sources de la carte Metro release. | Suivre les mises à jour Expo/Jest compatibles et maintenir une politique SCA pour la chaîne de build. Exécuter un inventaire des bibliothèques natives distinct. |

Le récepteur `ProfileInstallReceiver` n’est accessible qu’avec la permission `android.permission.DUMP`. Si un scanner le présente comme accessible sans contrôle d’accès, cette interprétation est à écarter au vu du manifeste. Le schéma `securetech-audit` constitue une surface d’entrée documentée, mais aucune action privilégiée par ce schéma n’a été démontrée. Les fournisseurs de contenu sont déclarés privés. Pour une distribution, revoir les URI réellement requises et privilégier des liens d’application vérifiés pour les usages publics. [Inspection MASTG du manifeste](https://mas.owasp.org/MASTG/techniques/android/MASTG-TECH-0150/) · [Preuves des contrôles indépendants](preuves/phase-f3/controle-independant.txt)

### Les 22 alertes npm de la Phase E

Le chiffre de **22** correspond au nombre d’entrées du rapport historique, avec cinq avis publics à leur origine. Les autres lignes correspondent aux paquets affectés via leurs dépendances. Certains outils de test, comme `jest-expo` et `@react-native/jest-preset`, sont marqués développement. Une autre partie du graphe Jest reste visible dans `npm ls --omit=dev` via `expo-router → @testing-library/react-native → jest`. De même, `expo → @expo/fingerprint → minimatch` est dans le graphe de production npm. Les paquets affectés et ces intermédiaires n’apparaissent pas dans la carte Metro F2, utilisée ici comme preuve de non-inclusion JavaScript. [Audit historique](preuves/phase-e/audit-npm.txt) · [Preuve de rapprochement](preuves/phase-f3/controle-independant.txt)

| Avis | Versions du lockfile dans la plage | Proposition |
|---|---|---|
| GHSA-3g3m-2fjr-6pw4 | glob 10.5.0 | Suivre un parent compatible apportant un correctif sur la branche concernée. [Avis](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) |
| GHSA-c6wh-w8c3-cv3g | glob 7.2.3, 10.5.0 et 13.0.7 | Le correctif publié est 14.0.6. Vérifier d’abord les contraintes des parents. [Avis](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g) |
| GHSA-qxr8-q827-836c | glob 13.0.7 | Le correctif publié est 14.0.6. Vérifier la compatibilité avec Jest. [Avis](https://github.com/advisories/GHSA-qxr8-q827-836c) |
| GHSA-c859-jr93-m5j4 | minimatch 9.0.9 et 10.2.6 | Le correctif publié est 11.0.8. Réévaluer les chaînes Jest et Expo. [Avis](https://github.com/advisories/GHSA-c859-jr93-m5j4) |
| GHSA-g3hv-75wg-m249 | minimatch 9.0.9 et 10.2.6 | Le correctif publié est 11.0.1. Prioriser les parents qui couvrent aussi l’autre avis. [Avis](https://github.com/advisories/GHSA-g3hv-75wg-m249) |

Aucune mise à jour forcée, exclusion d’avis ni modification du verrou n’a été effectuée. Pour la prochaine mise à jour compatible, rejouer TypeScript, ESLint, Jest, l’export et le build release, puis comparer le nouveau rapport avec le rapport initial.

### Faisabilité des tests dynamiques

**Medium_Phone** utilise Android 16, API 36, dans sa variante Google Play. MobSF 4.7.1 documente un mode d’instrumentation pour les images modernes. L’analyse instrumentée peut changer l’artefact ou sa signature. Elle aurait donc un périmètre distinct de l’APK signé de référence et n’a pas été démarrée. [Analyse dynamique MobSF](https://github.com/MobSF/docs/blob/master/dynamic_analyzer_docker.md)

Pour la recette fonctionnelle release, utiliser un AVD séparé, Spring Boot et Firestore Emulator sur boucle locale, Mailpit et des comptes fictifs. L’équipe devra autoriser un nom DNS de recette et un certificat répondant à la politique TLS système Android. Générer alors une variante release dédiée avec les origines HTTPS approuvées. Vérifier la connexion et l’échec d’une identité TLS inattendue, la rotation, la fermeture complète, la déconnexion en succès et en erreur réseau, le stockage et l’isolation entre comptes. Conserver l’APK F2 intact. Son lancement autonome, validé en F2, reste une preuve de démarrage uniquement.

### Rapport initial MobSF obtenu

MobSF **v4.7.1** a analysé localement l’APK signé. Le SHA-256 retourné est celui de F2 et la trace Docker indique `NetworkMode=none`. Les rapports JSON et PDF sont conservés intacts dans le dossier privé de l’audit initial, avec droits locaux `0600`. Le score du tableau de bord est **52/100** et il affiche **1 alerte haute, 14 avertissements, 1 information et 3 contrôles réussis**. Les résultats natifs par bibliothèque sont détaillés séparément. MobSF rapporte **0 traceur détecté sur 432 signatures** et a reconnu et décompilé le bundle Hermes. Son inventaire contient 53 entrées avec version et 14 entrées de paquets. [Empreintes et résultats MobSF expurgés](preuves/phase-f3/mobsf-initial.txt)

| Pratique | Outil | Intégration | Détection | Résultat et impact | Action corrective proposée |
|---|---|---|---|---|---|
| Système supporté, MASVS-PLATFORM | MobSF, manifeste fusionné | APK signé F2 | `vulnerable_os_version` | **Haute selon MobSF.** `minSdk=24` permet une installation sur Android 7.0. C’est une exposition confirmée de la politique de compatibilité. Le test F2 utilise Android 16. | Fixer avec l’équipe une version et un niveau de correctifs minimaux adaptés au parc, puis tester le seuil retenu. |
| Composants exportés, MASVS-PLATFORM | MobSF et AAPT2 | Manifeste compilé | Récepteur AndroidX signalé pour vérification de protection | **Avertissement écarté comme exposition publique.** `ProfileInstallReceiver` exige `android.permission.DUMP`. Les fournisseurs de contenu ne sont pas exportés. | Conserver le périmètre nécessaire et recontrôler le manifeste après mise à jour AndroidX. |
| TLS, MASVS-NETWORK | MobSF, AAPT2 et carte Metro | Politique native et code JS | Confiance système, chaînes HTTP et adresse IP remontées | **Confiance système observée et assumée.** Aucun HTTP en clair autorisé par le manifeste. Les chaînes HTTP de la carte Metro se trouvent dans les bibliothèques. L’adresse de code correspond aux réglages React Native de connexion au serveur de développement. Aucun accès réseau de release n’a été validé. | Valider les origines HTTPS exactes et la politique de confiance pour la distribution. Tester le transport réel avec une chaîne système valide. Évaluer le pinning selon le périmètre, la rotation des certificats et MASVS-NETWORK. |
| Entrées et WebView, MASVS-PLATFORM et CODE | MobSF, mapping R8, source map Metro | Analyse des modules natifs et JS | WebView et accès fichiers, exécution JS dynamique, liens externes | **Surface potentielle.** Les deux règles WebView visent `expo.modules.webview.DomWebView`. Aucun écran applicatif WebView ou directive `use dom` n’a été trouvé. Les occurrences `eval` ou `new Function` de la carte sont côté Expo. L’appel `Linking.openURL` applicatif utilise une origine HTTPS de build et des chemins fixes, sans liste de noms d’hôtes explicite. L’APK F2 ne configure aucun hôte. | Évaluer le retrait de WebView si le SDK le permet. Ajouter une liste d’origines web de distribution et maintenir les chemins fixes. Vérifier la joignabilité des alertes de bibliothèque avant de les classer comme vulnérabilités. |
| Secrets, stockage et traces, MASVS-STORAGE et PRIVACY | MobSF, mapping R8 et Gitleaks | Classes obfusquées, chaînes signalées et bundle Hermes | 1 083 chaînes candidates, avertissements d’identifiants en dur, stockage externe, fichiers temporaires et traces Android | **Aucun secret confirmé.** Les 1 083 candidats ont une forme base64 ou base64url et ont été analysés sans les afficher. Gitleaks et les motifs ciblés n’ont rien détecté. Les règles de stockage/temporaires pointent notamment vers Fresco et AndroidX FileProvider. Aucun accès de stockage externe demandé dans le manifeste. Le comportement avec les données privées reste à tester en release connectée. | Examiner les chemins actifs vers fichiers temporaires, caches et traces lors de la recette réseau. Conserver le rapport brut privé. |
| Primitives signalées, MASVS-CRYPTO | MobSF et mapping R8 | Corrélation des classes décompilées | Aléa générique et SHA‑1 | **Usage sensible non confirmé.** Les classes d’aléa signalées relèvent notamment de Kotlin et OkHttp. Le code mobile appelle `expo-crypto.randomUUID` pour l’idempotence. La référence SHA‑1 signalée remonte à Fresco. | Vérifier la fonction et l’usage des valeurs avant de retenir une vulnérabilité. Étendre la revue si un de ces appels apparaît sur un chemin d’authentification ou de protection de données. |
| Durcissement natif, MASVS-RESILIENCE | MobSF et readelf | 48 fichiers ELF inspectés sur ARM64 et x86_64 | Absence de canari dans deux `libc++_shared.so` et 18 alertes FORTIFY | **Constat de durcissement, sans défaut mémoire démontré.** La référence à `__stack_chk_fail` est effectivement absente des deux copies de la bibliothèque NDK. Pour `libappmodules.so`, le canari et au moins un symbole `*_chk` ont été retrouvés sur les deux architectures. L’absence d’un symbole seul ne démontre pas une vulnérabilité. | Examiner les bibliothèques amont et les options de compilation avec l’équipe. Rejouer le contrôle après toute évolution compatible du NDK. |
| Dépendances natives, Mobile M2 | MobSF SBOM, Gradle `dependencyInsight`, avis publics | Rapprochement de l’inventaire APK avec `releaseRuntimeClasspath` | React Native 0.88.2, Hermes 260318099.0.5, Fresco 3.7.0, AndroidX ProfileInstaller 1.3.1, OkHttp 4.9.2 et demandes Okio anciennes | **Versions vérifiées.** Okio 2.9.0 est une version demandée, remplacée à la résolution par 3.16.0, hors de la plage de CVE‑2023‑3635. OkHttp 4.9.2 est la version corrigée pour CVE‑2021‑0341. Ces deux vérifications ne couvrent pas tous les avis natifs. | Prioriser un SCA natif complet fondé sur les versions réellement résolues. [Avis Okio](https://github.com/advisories/GHSA-w33c-445m-f8w7) · [Avis OkHttp](https://github.com/advisories/GHSA-3cqm-mf7h-prrj) |

Les corrections proposées sont soumises à la revue et aucune correction applicative n’a été appliquée à l’APK d’audit initial.

### Remédiation F3 en attente de validation

Le rapport JSON initial a été relu en entier. Les 14 avertissements du tableau de bord se répartissent en un avertissement réseau, un avertissement de manifeste, huit avertissements Java, trois avertissements JavaScript et une alerte de chaînes candidates. Les constats APKID et ELF sont des sorties supplémentaires. La note B et le score 52/100 sont conservés comme état initial. [Preuve de l’audit initial](preuves/phase-f3/mobsf-initial.txt)

| Constat | Sévérité MobSF | Preuve et impact | Référentiel | Statut et action corrective |
|---|---|---|---|---|
| Android 7.0 installable | Haute | `minSdk=24` confirmé par AAPT2. Des versions de système anciennes deviennent éligibles à l’installation. | MASVS-PLATFORM | **Risque résiduel confirmé de compatibilité.** Seuil à décider avant modification. |
| CA système | Moyenne | XML compilé, magasin système Android seul, HTTP interdit. Pas de pinning des serveurs contrôlés et aucune origine embarquée dans F2. | MASVS-NETWORK-1/2 | **Risque résiduel et contrôle NETWORK-2 non validé.** Cadrer les hôtes et le renouvellement des certificats avant décision. |
| `ProfileInstallReceiver` exporté | Moyenne | Le manifeste compilé exige `android.permission.DUMP`. MobSF demande une vérification de la permission. | MASVS-PLATFORM, MASTG-TECH-0150 | **Exposition publique écartée.** Conserver la permission et rejouer le contrôle après mise à jour. |
| Aléa générique Java | Moyenne | Mapping R8 vers Kotlin, OkHttp et classes AndroidX. L’application utilise `expo-crypto.randomUUID` pour les identifiants d’idempotence. | MASVS-CRYPTO | **Investigation native.** Aucun aléa applicatif sensible identifié par la règle. |
| Accès au stockage externe | Moyenne | Règle sur des classes Fresco et AndroidX FileProvider. Aucune permission de stockage dans le manifeste final. | MASVS-STORAGE, MASVS-PLATFORM | **Investigation.** Contrôler les chemins actifs et les fichiers réels en recette connectée. |
| Chaînes en dur Java | Moyenne | Quatre classes R8 correspondent à des types de navigation, conversion d’enregistrements et cache image. Résultat des détecteurs ciblés négatif. | MASVS-STORAGE | **Secret non confirmé.** Conserver les résultats pour comparaison. |
| Adresse IP Java | Moyenne | Mapping vers `PackagerConnectionSettings`. Aucun endpoint de laboratoire actif dans le fichier release. | MASVS-NETWORK | **Faux positif pour une IP applicative exposée.** Surveiller les origines injectées. |
| WebView et exécution JavaScript | Moyenne | `expo.modules.webview.DomWebView` apportée par Expo. Aucune directive `use dom` ou WebView applicative dans le bundle localisé. | MASVS-PLATFORM | **Investigation de surface native.** Étudier l’exclusion du module si prise en charge par le SDK. |
| Accès fichiers depuis WebView | Moyenne | Même classe Expo, aucun flux applicatif identifié. | MASVS-PLATFORM, MASVS-STORAGE | **Investigation.** Écarter les entrées non prévues si une WebView devient nécessaire. |
| Fichier temporaire | Moyenne | Référence associée à Fresco. L’analyse ne démontre aucun contenu sensible écrit. | MASVS-STORAGE | **Investigation.** Vérifier les fichiers et caches avec données fictives sur la release connectée. |
| SHA‑1 dans une bibliothèque | Moyenne | Classe issue de Fresco via mapping R8. Aucun recours applicatif identifié pour les sessions. | MASVS-CRYPTO | **Investigation limitée à l’usage.** Prioriser une correction si un chemin sensible est confirmé. |
| Exécution dynamique JS | Moyenne | Les occurrences `eval` ou `new Function` localisées par la carte de sources appartiennent à Expo. | MASVS-CODE | **Investigation de dépendance.** Aucun appel direct trouvé dans le code applicatif. |
| URL HTTP dans le JS | Moyenne | 14 sources de bibliothèques comportent le littéral, aucune source applicative. Politique Android interdisant le HTTP. | MASVS-NETWORK | **Faux positif pour une communication HTTP constatée.** Conserver test négatif et revue de build. |
| Lien dynamique `Linking.openURL` | Moyenne | Chemins de compte fixes. L’origine HTTPS vient du build, sans liste stricte d’hôtes. Elle est absente de F2. | MASVS-PLATFORM, MASVS-NETWORK | **Risque de configuration.** Ajouter une liste d’origines autorisées lorsque l’équipe les fixe. |
| 1 083 chaînes candidates | Moyenne | Gitleaks et contrôles de motifs sans correspondance. Les valeurs brutes restent privées. | MASVS-STORAGE | **Aucun secret confirmé.** Conserver ce contrôle et vérifier chaque nouvel APK. |
| Traces Java | Information | 114 fichiers signalés par la règle de traces. Aucune valeur de session détectée dans les journaux ciblés F1. | MASVS-STORAGE, PRIVACY | **Investigation en release connectée.** Vérifier les traces des opérations d’authentification et d’achat. |
| Canaris et FORTIFY | Haute / moyenne dans les sorties ELF | Deux alertes canari `libc++_shared.so` et 18 alertes FORTIFY. Build IDs des deux copies identiques aux binaires NDK 27.1.12297006 de chaque ABI. `libappmodules.so` référence `__stack_chk_fail` et un symbole `*_chk` sur les deux ABI. | MASVS-RESILIENCE | **Constats de durcissement**, exploitabilité non établie. Examiner la chaîne NDK et les mises à jour compatibles. |

Le manifeste contient les permissions `INTERNET`, `VIBRATE` et une permission interne de niveau `signature`. AAPT2 confirme `MainActivity` exportée, avec lanceur et schéma d’audit. Le tableau récapitulatif MobSF affiche zéro activité exportée car son inventaire ne reflète pas ici le lanceur, alors que sa section des activités navigables répertorie cette même activité. Les deux fournisseurs restent privés. La signature v2/v3, le mode non débogable et le HTTP bloqué sont confirmés indépendamment. [Inspection de manifeste MASTG](https://mas.owasp.org/MASTG/techniques/android/MASTG-TECH-0150/)

**APKID.** La règle `compiler:r8` correspond à `minifyReleaseWithR8`. Les étiquettes `Resources Confusion` et `DexGuard` sont heuristiques. Le build n’utilise pas de configuration DexGuard, et le renommage des ressources a été observé à l’étape `optimizeReleaseResources`. Aucune attribution à DexGuard n’est retenue. Les marqueurs `Build.FINGERPRINT`, `Build.MANUFACTURER` et `Build.SERIAL` sont compatibles avec les fonctions d’identification d’appareil Expo et React Native. L’APK a démarré sur Medium_Phone. Leur seule présence ne démontre aucune stratégie d’évasion.

### Correctif mobile de déconnexion

Avant correction, un test Jest de cycle de vie avec un transport fictif a constaté un appel de renouvellement indésiré lors de la création d’un nouveau gestionnaire après une erreur de logout. Après correction, le gestionnaire enregistre un marqueur vide et privé **avant** la demande réseau. Le prochain démarrage ouvre l’état invité sans lancer de renouvellement. Le marqueur ne contient ni valeur de cookie, ni JWT, ni identifiant. Expo FileSystem 58.0.18 était déjà résolu dans le lockfile et devient une dépendance directe. Une connexion explicite qui établit une nouvelle session retire le marqueur. Une connexion refusée ou une inscription sans session ne le retire pas. [Expo FileSystem](https://docs.expo.dev/versions/latest/sdk/filesystem/) · [Preuve avant/après](preuves/phase-f3/remediation-session.txt)

La déconnexion locale et la révocation serveur restent distinctes. Le code efface immédiatement le JWT en mémoire, attend les demandes de connexion et de renouvellement en cours et ignore leurs réponses tardives côté session. Le serveur doit confirmer la révocation du cookie. En cas d’erreur réseau, l’interface indique que la révocation demeure non confirmée. Une erreur de lecture du marqueur bloque la restauration. Si l’écriture locale et la révocation serveur échouent ensemble, l’interface signale que le blocage au redémarrage n’a pas pu être enregistré. Ce dernier cas est couvert séparément par un test unitaire. [OWASP MASWE-0024](https://mas.owasp.org/MASWE/MASVS-AUTH/MASWE-0024/)

| Pratique | Outil | Intégration | Détection | Résultat | Action corrective |
|---|---|---|---|---|---|
| Fin de session, MASVS-AUTH | Jest et React Native Testing Library | Faux transport et stockage simulé, cycle de vie recréé | Renouvellement involontaire et réponse tardive après logout | Avant, 1 renouvellement involontaire. Après, aucun renouvellement sur l’état bloqué, nouvel accès explicite possible, information utilisateur vérifiée. | Marqueur local vide et attente de la confirmation serveur. |
| Régression multiplateforme | TypeScript, ESLint, Jest et Expo Metro | Mobile seulement, versions natives inchangées | Formulaires, contrats et export de l’app | 91 tests et 12 suites réussis. Export Hermes Android et iOS réussi. | Vérifier la persistance réelle sur la future release de recette. |

### Décisions d’équipe avant une nouvelle baseline

| Plancher Android | Conséquence | Avis |
|---|---|---|
| API 24, Android 7.0 | Capacité actuelle du projet Expo/RN. Aucun appareil exclu par ce changement. | Écart de politique confirmé par MobSF. |
| API 31, Android 12 | Écarte Android 7 à 11. Compromis pour un parc plus ancien. | À retenir seulement avec un inventaire justifiant ce support et une politique de correctifs. |
| API 34, Android 14 | Écarte les appareils sous Android 14. Les AVD locaux Android 14 et Android 16 permettent de tester le seuil et le comportement actuel. | **Proposition pour une première distribution ciblée**, sous réserve du parc de l’équipe et de la politique de correctifs. |

Les options 31 et 34 relèvent d’un plancher applicatif supérieur au minimum actuel de React Native 0.88.2. Vérifier l’installation au seuil et le rejet sous le seuil ainsi que l’accès sur les appareils ciblés. Le niveau d’API seul ne garantit pas l’état des correctifs du constructeur. La valeur reste 24 dans la configuration présente. [Versions Android](https://developer.android.com/about/versions)

**Dépendances npm.** La consultation des manifestes publics a confirmé que les dernières versions dans les plages actuelles sont Expo 58.1.4, Expo Router 58.1.1, Jest 30.5.2, Jest Expo 58.0.17 et Expo Fingerprint 0.22.0. Les versions maximales observées dans les plages testées restent `glob` 10.5.0 et 13.0.7, ainsi que `minimatch` 10.2.6. Les correctifs complets identifiés pour les avis concernés dépassent ces plages sur les chaînes affectées. Reporter l’évolution au premier ensemble compatible validé par les parents, sans `npm audit fix --force` ni override. Les 22 entrées historiques demeurent ouvertes pour l’outillage.

**MASVS-NETWORK-2.** Le contrôle demande d’épingler l’identité des endpoints distants sous contrôle du développeur. Identifier d’abord les hôtes API et web contrôlés, leurs propriétaires, le comportement du transport `expo/fetch` sur Android et iOS et les procédures de déploiement et rotation. Si retenu, valider un jeu d’identités maintenu, une identité de secours et les scénarios de rotation et de refus, en plus des vérifications TLS ordinaires. Le magasin système et les contrôles HTTPS actuels sont préservés. [MASVS-NETWORK-2](https://mas.owasp.org/MASVS/controls/MASVS-NETWORK-2/) · [Configuration réseau Android](https://developer.android.com/privacy-and-security/security-config)

### Plan dynamique et second audit après validation

1. **F1 debug** conserve ses résultats antérieurs sur Android et iOS. **F2 signé** conserve son SHA‑256 et le rapport initial MobSF. **Release laboratoire** recevra un identifiant distinct, un certificat validé par le magasin système, des origines HTTPS approuvées, et des comptes fictifs avec Spring Boot, Mailpit et Firestore Emulator.
2. Sur cette release connectée, consigner séparément connexion, renouvellement normal et concurrent, déconnexion confirmée, indisponibilité lors du logout, fermeture et redémarrage, puis nouvelle connexion explicite. Vérifier l’isolement A/B et l’effacement de l’état visible. Contrôler le marqueur sans contenu, les cookies et les autres données de stockage sans enregistrer leurs valeurs, les journaux, et l’échec sur une identité TLS inattendue.
3. Après validation des corrections et décision sur le seuil Android, générer une nouvelle baseline signée et isolée avec le même profil d’audit, en conservant l’APK F2. Relancer MobSF v4.7.1 avec le digest et les contrôles identiques. Conserver JSON, PDF et SHA-256 de l’ancien et du nouvel artefact. Comparer règle, sévérité, emplacement, résultat et éventuelle correction. Consigner séparément les contrôles dynamiques et la chaîne native. Aucun nouveau scan ou APK signé n’a été lancé pour cette remédiation.

### Validation dynamique et préparation du second audit F3

L’équipe a confirmé le seuil **Android 14, API 34**, pour la distribution académique, et le relais HTTPS de boucle locale avec l’autorité F1 pour la seule release de recette. Medium_Phone est configuré avec l’image Android 16 x86_64. React Native 0.88.2 fixe un minimum par défaut de 24. Expo SDK 58 transmet `android.minSdkVersion` au catalogue Gradle, puis au manifeste Android. La valeur 34 est appliquée au profil académique avec `-Pandroid.minSdkVersion=34`. Les builds F1 et F2 restent séparés et l’application iOS conserve sa configuration. [Expo BuildProperties](https://docs.expo.dev/versions/latest/sdk/build-properties/) · [Règles Android uses-sdk](https://developer.android.com/guide/topics/manifest/uses-sdk-element)

| Variante | Origines et confiance | Usage |
|---|---|---|
| F1 développement | Relais et certificat limités au développement | Preuves F1 conservées. |
| F2 signé, `com.securetech.audit` | Aucune origine, seules les CA système | APK initial et rapport MobSF de référence préservés. |
| F3 release laboratoire | Relais HTTPS via ADB. CA F1 limitée à l’origine de boucle locale, vérification TLS active et HTTP bloqué. | Recette connectée. |
| F3 release d’audit, `com.securetech.audit.f3` | Aucune origine, seules les CA système, aucun certificat de laboratoire | Artefact distinct pour la comparaison MobSF. |

La recette utilise des redirections ADB dédiées au catalogue et à l’authentification. Le mode hors réseau isole cette dernière sans arrêter le backend ou Firestore Emulator. Les contrôles TLS négatifs s’exécutent dans le même laboratoire isolé.

Les fichiers d’audit F2 et les rapports initiaux ne sont jamais modifiés par les scripts F3. Le lanceur de seconde analyse réutilise la même image MobSF v4.7.1 épinglée et l’isolation `--network none`, avec stockage des rapports dans un nouveau dossier. Le premier dossier temporaire de compilation F3 a été perdu après une interruption de l’environnement. La préparation a été reprise sous un dossier local ignoré, avec les caches Gradle disponibles.

#### Recette manuelle de la release laboratoire

1. Démarrer **Medium_Phone** dans **Android Studio → Device Manager**, puis lancer les services isolés de recette depuis les lanceurs privés.
2. Activer les redirections HTTPS de la recette. Ouvrir **SecureTech Recette F3** et utiliser les deux comptes fictifs mis à disposition dans le fichier privé du laboratoire.
3. Avec A, ouvrir **Compte**, se connecter, accéder au profil et vérifier l’historique depuis **Panier → Mes commandes**. Déconnecter A avec le réseau actif et vérifier le message de confirmation.
4. Reconnecter A. Couper la redirection réseau de la session, puis se déconnecter. Attendre l’information de révocation serveur non confirmée, puis rétablir le réseau.
5. Dans les réglages Android, ouvrir la fiche de **SecureTech Recette F3**, puis choisir **Forcer l’arrêt**. Rouvrir **SecureTech Recette F3 → Compte**. Le formulaire de connexion doit être affiché. Se connecter explicitement avec B, puis vérifier le profil et l’absence de commandes de A dans son historique.
6. Pour les cas réseau négatifs, les contrôles de laboratoire utilisent des services de boucle locale distincts et des redirections ADB temporaires. Rétablir le mode `online` après ces contrôles. Les cas d’échec d’écriture du marqueur, de renouvellements concurrents et de réponses tardives restent reproductibles par les tests Jest sans modifier le stockage Android de production.

#### Résultats de la release laboratoire

| Pratique | Outil | Intégration | Détection | Résultat | Action corrective ou suivi |
|---|---|---|---|---|---|
| Fin de session, MASVS-AUTH | ADB, interface React Native et Firestore Emulator | Release du laboratoire F3 non débogable sur Android 16 | Révocation, réponse réseau absente, relance et renouvellement indésirable | Réussi. Logout en ligne confirmé côté client et côté serveur. Hors réseau, révocation non confirmée et état invité après arrêt complet puis redémarrage, même après rétablissement du réseau. Les compteurs de la session ancienne sont restés inchangés. Connexion explicite B réussie. | Conserver le marqueur de blocage et distinguer systématiquement logout local et révocation serveur. |
| Isolation, MASVS-AUTH et STORAGE | ADB, interface Compte et commandes | Deux comptes fictifs distincts sur la release connectée | Précédent compte et commandes après bascule | Réussi. Profil de B affiché, historique B vide, profil A absent. | Rejouer le scénario avec la recette manuelle. |
| TLS, MASVS-NETWORK | ADB, TLS sur boucle locale, sonde Android non débogable | Origine autorisée et deux répondants négatifs | Certificat inconnu et serveur HTTP sur l’origine HTTPS | Réussi dans l’app. Le catalogue refuse les deux répondants négatifs. Une sonde séparée utilisant le même XML a également refusé une requête explicitement HTTP via la politique Android. | Garder la CA locale hors du paquet d’audit et renouveler le certificat de test avant son échéance. |
| Stockage et journaux, MASVS-STORAGE et PRIVACY | ADB, Jest et inspection de code | Cycle de vie Android et filtrage des journaux de l’application | Empreinte du mécanisme local et valeurs courantes de session | Aucun JWT, mot de passe fictif ou cookie de forme attendue dans les journaux ciblés. Persistance du marqueur démontrée indirectement par le comportement après arrêt complet. Le contenu du stockage privé Android n’a pas été extrait. | Couvrir la panne d’écriture/lecture du marqueur par les tests unitaires. Conserver l’inspection du stockage plus large comme contrôle à réaliser. |
| Concurrence et erreurs de stockage, MASVS-AUTH | Jest | Transport et stockage simulés | Double renouvellement, réponses tardives et défaut de lecture/écriture | Réussi dans les tests unitaires. Course réseau native et erreur de stockage Android simulée au niveau du système non exécutées. | Compléter au besoin avec une variante instrumentée distincte du paquet d’audit. |

Le build de recette utilise `minSdk=34`, `targetSdk=36` et la même configuration de sauvegarde désactivée que la release F2. Medium_Phone rapporte API 36 x86_64 et le niveau de correctif **2025-09-05** pour son image de test. Ce niveau n’est pas une référence pour une distribution. L’empreinte de la variante connectée est conservée dans le dossier privé. [Preuves de recette release](preuves/phase-f3/recette-release.txt)

#### Reprise après validation de la recette dynamique

Mohammed BELEFQIH a validé les résultats obtenus sur Medium_Phone. Ils sont repris comme preuves de la variante laboratoire. La compilation de l’APK d’audit a été interrompue par déconnexion du client Gradle. La reprise utilise le même dossier Android et les résultats de compilation disponibles. L’APK F2 est toujours associé au même SHA-256 et aucun test dynamique déjà validé n’a été relancé pour cette reprise.

#### Nouvel APK d’audit signé

Gradle a repris dans le répertoire de la première tentative après l’annulation par déconnexion du client. Le projet compilé correspond au correctif mobile validé. Le build a réussi en **3 min 9 s** avec **448 tâches à jour sur 507**. L’ancienne vérification statique exigeait v2 parce qu’elle avait été écrite pour F2. Avec un SDK minimal de 34, le nouvel APK est signé en v3 et la vérification d’APK Signer réussit. Le certificat d’audit est le même que précédemment.

| Caractéristique | APK d’audit initial F2 | Nouvel APK d’audit F3 |
|---|---|---|
| Paquet Android | `com.securetech.audit` | `com.securetech.audit.f3` |
| SDK minimal / cible | 24 / 36 | 34 / 36 |
| SHA-256 | `66b2e84939176ad5490d7f6082909cf8a112f5f91bf2155ff62f26ff9245a776` | `29d230af1df8b2bee16b98df9b4cd3bf327a16af47c1664df6dc21f1e82e0436` |
| Signature vérifiée | APK v2 et v3 | APK v3, même certificat |
| Taille | 54 403 939 octets | 57 274 899 octets |

Le nouvel artefact est `SecureTech-audit-F3.apk`. AAPT2 a confirmé un manifeste non débogable, la politique HTTPS avec CA système seulement, l’absence de HTTP autorisé et les exclusions de sauvegarde et de transfert. Les permissions restent `INTERNET`, `VIBRATE` et la permission de signature interne. `MainActivity` et le récepteur AndroidX protégé par `DUMP` restent exportés. Le bundle Hermes est présent pour x86_64 et ARM64. Aucune CA de laboratoire ni paramètre de relais n’a été détecté. Gitleaks n’a rien détecté dans les chaînes et ressources textuelles analysées sur 2,41 MB. [Preuves de l’APK d’audit F3](preuves/phase-f3/apk-remediation.txt)

Le nouveau paquet a démarré sur Medium_Phone après `am force-stop`, sans Expo Go, serveur Metro ni tunnel ADB Metro. Le SHA-256 du `base.apk` réellement installé correspond à celui de l’artefact signé. L’accueil, Catalogue et Compte sont accessibles. Les deux onglets signalent l’indisponibilité attendue en l’absence d’origine configurée. La version F2 et la version connectée de laboratoire restent installables séparément. [Preuve du démarrage autonome](preuves/phase-f3/apk-remediation.txt)

#### Second audit MobSF et comparaison

MobSF 4.7.1 a analysé le nouvel APK dans un conteneur `--network none`, avec le même digest d’image que l’audit initial. Le lanceur de collecte a été interrompu après le démarrage du conteneur. Les deux rapports disponibles ont été récupérés dans ce conteneur, sans recommencer le scan. Le SHA-256 retourné par MobSF correspond à l’APK signé vérifié. Les fichiers bruts sont conservés en JSON et PDF dans deux dossiers privés distincts. [Résultats et empreintes des rapports](preuves/phase-f3/comparaison-mobsf.txt)

| Indicateur MobSF | F2 initial | F3 après remédiation |
|---|---:|---:|
| Score | 52/100 | 55/100 |
| Note PDF | B | B |
| Alertes élevées du tableau de bord | 1 | 0 |
| Alertes moyennes du tableau de bord | 14 | 15 |
| Informations | 1 | 1 |
| Contrôles classés sûrs | 3 | 3 |
| Points sensibles déclarés (hotspots) | 0 | 0 |
| Traceurs détectés | 0 | 0 |
| Fichiers ELF analysés | 48 | 48 |
| Alertes canari ELF, catégorie séparée | 2 | 2 |
| Avertissements FORTIFY ELF, catégorie séparée | 18 | 18 |

| Pratique | Outil | Intégration | Détection | Résultat | Action corrective ou suivi |
|---|---|---|---|---|---|
| Compatibilité Android | AAPT2 et MobSF | MinSdk de la release et comparaison des règles | Installation sur une version ancienne | Corrigé pour la distribution ciblée. `minSdk` passe de 24 à 34 et `vulnerable_os_version` disparaît. | Conserver API 34 pour ce profil et vérifier aussi le niveau de correctifs des appareils réels. |
| Hash dans les dépendances — MASVS-CRYPTO-1 | MobSF, mapping R8, revue du code | Rapprochement des fichiers signalés avec les dépendances et le client | `android_md5` | Alerte moyenne. Usages confirmés comme métadonnée de fichier facultative dans Expo FileSystem et clé de cache ou contrôle de copie locale dans Expo Asset. Une troisième correspondance est attribuée à SoLoader par le mapping R8. Son rôle reste à confirmer. | Maintenir l’alerte en suivi. Réexaminer l’exposition si un digest devient un contrôle de confiance. |
| Secrets intégrés | MobSF et Gitleaks | Candidats du rapport et chaînes de l’APK | 1 084 chaînes candidates, contre 1 083 à l’origine | Aucun secret confirmé par le contrôle ciblé. Gitleaks n’a détecté aucune correspondance parmi les candidats du second rapport. | Préserver les preuves et maintenir la vérification sur les artefacts suivants. |
| Confiance, composants et durcissement | MobSF, AAPT2 et lecture ELF | Artefacts signés inspectés séparément | TLS système, exports, règles Java/JS et protections natives | Les règles classées auparavant concernant la confiance système, les bibliothèques WebView, le récepteur protégé et les autres alertes Java/JS restent présentes. Les alertes ELF sont stables. | Conserver la qualification initiale par contexte. Les décisions d’origine et de pinning restent distinctes. |
| Identification de l’outil de compilation | APKID et preuve Gradle | Métadonnées du rapport et tâche du build | Heuristiques de packer et compilateur | Les marqueurs d’appareil, `Resources Confusion` et `DexGuard` persistent. Le second JSON indique aussi un échec d’identification YARA sur le DEX et un compilateur inconnu pour APKID. La tâche `minifyReleaseWithR8` est attestée dans le journal. | Conserver ce diagnostic de détecteur sans l’interpréter comme changement de compilateur ou alerte applicative. |

Le score statique ne mesure pas le résultat du logout hors réseau. La **release laboratoire** a démontré séparément une révocation serveur confirmée en ligne, une déconnexion locale avec révocation non confirmée hors réseau, puis un démarrage en invité sans renouvellement après rétablissement du réseau. La reconnexion explicite et l’isolement entre comptes ont aussi été confirmés. Les erreurs de stockage et la concurrence restent couvertes par Jest, avec les limites expliquées dans les preuves. [Preuve dynamique validée](preuves/phase-f3/recette-release.txt)

**Contexte de la règle MD5.** `expo-file-system` calcule ce digest à la demande pour renvoyer des métadonnées. `expo-asset` l’utilise pour nommer ses fichiers en cache et comparer une copie locale à un digest fourni. Ce contrôle de cache ne garantit pas l’authenticité d’un asset. La correspondance avec `NativeLoader` de React Native SoLoader provient du mapping R8. La revue n’a pas confirmé le rôle exact de MD5 dans cette classe. La recherche dans les sources applicatives et la lecture de `session-restore-guard.ts` n’ont identifié aucun appel MD5. Le marqueur ne manipule que la présence d’un fichier vide. Le constat reste ouvert pour les bibliothèques et aucun usage lié aux mots de passe, aux tokens ou à la validation TLS n’a été identifié.

**Limite APKID/YARA.** Le premier rapport identifie R8. Le second signale « dex file recognized by apkid but not yara module » et classe le compilateur comme inconnu. Les journaux Gradle attestent `minifyReleaseWithR8` et `optimizeReleaseResources` pour les builds concernés. Les étiquettes `Resources Confusion`, `DexGuard` et les marqueurs d’appareil sont des indices heuristiques. La détection YARA incomplète limite la portée de la comparaison APKID. Le contrôle doit s’appuyer aussi sur le manifeste, les tâches de compilation et le démarrage réel.

**Clôture F3.** Mohammed BELEFQIH a confirmé le contrôle visuel de **SecureTech Audit F3** sur Medium_Phone et validé la phase. La recette dynamique reste attribuée à **SecureTech Recette F3**. Les APK F2 et F3, les deux paires JSON/PDF et les preuves détaillées restent conservés localement, hors Git. Les preuves versionnées sont expurgées des paramètres et identifiants de laboratoire. Leurs empreintes ont été revérifiées à la clôture. Les contrôles de non-régression TypeScript et ESLint ont réussi. Jest a exécuté 91 tests avec succès dans 12 suites sous Node 24.24.0. [Preuve de comparaison](preuves/phase-f3/comparaison-mobsf.txt)

## F4.2 — Première publication et vérification GitHub Actions

Le 21 décembre 2026, Mohammed BELEFQIH a autorisé le premier push de `feature/mobile`. La branche active et l’arbre de travail propre ont été vérifiés. Le SHA attendu était `8b82c04e3934d05fe10fe1fe1139e975d5e52322`, avec les 13 commits locaux validés. La référence distante était absente avant la commande `git push -u origin feature/mobile`. Après la commande, GitHub a confirmé la création de la branche et `git ls-remote` a confirmé le même SHA. Le suivi `origin/feature/mobile` est configuré.

| Pratique | Outil | Intégration | Détection | Résultat | Action |
|---|---|---|---|---|---|
| Intégration continue | Git et GitHub | Push de `feature/mobile` | Présence de la référence distante et égalité du SHA | **Réussi.** La référence distante correspond au commit validé. | Suivre les exécutions à cette révision. |
| Contrôles mobile et gate | GitHub Actions | SecureTech Mobile Security #1 sur `8b82c04` | Tests, recherche de secrets, SAST, SCA et verdict | **Réussi en 1 min 40 s.** 91 tests Jest dans 12 suites. Gitleaks à 0 constat. Semgrep à 0 constat sur 49 fichiers. SCA complet avec 22 alertes modérées et SCA runtime avec 20 alertes modérées, zéro élevée et zéro critique dans les deux rapports. Mobile Security Gate **PASS**. | Maintenir le suivi des alertes modérées. |
| CI Web et Backend | GitHub Actions | CI V3 #56 sur `8b82c04` | Jobs communs et Security Gate V2 | **Échec du job Backend — Build et tests.** La gate commune a échoué et les autres contrôles ont été ignorés. | Examiner la première étape Backend en échec et son journal, puis présenter le diagnostic et les corrections proposées à ALLALI. |
| Publication des preuves mobiles | Artefacts GitHub Actions | SecureTech Mobile Security #1 | Disponibilité de l’artefact | **Un artefact disponible**, selon le relevé de l’exécution transmis par Mohammed BELEFQIH. Son contenu n’a pas été vérifié. | Ouvrir l’artefact pour contrôler les résumés expurgés JSON et Markdown. |

Les résultats distants ci-dessus sont ceux communiqués par Mohammed BELEFQIH pour les deux exécutions. Le workflow commun impose le succès du Backend avant le Frontend, puis chaîne les contrôles communs suivants. Sa gate finale s’exécute avec `if: always()` et exige le succès de chacun des jobs requis. L’échec Backend explique donc le blocage de la chaîne et rend possible un échec de la gate même si les scans suivants sont ignorés. La cause de l’échec Backend et l’étape précise restent à identifier à partir des journaux de CI V3 #56. [Workflow CI V3](../../.github/workflows/ci-v2.yml) · [Règle de la gate commune](../../devops/security/security_gate.py)

[Branche publiée](https://github.com/AllaliMohammedpro/securetech/tree/feature/mobile) · [Exécutions de la branche](https://github.com/AllaliMohammedpro/securetech/actions?query=branch%3Afeature%2Fmobile)

### Diagnostic Backend de CI V3 #56

Le relevé GitHub transmis indique que la compilation a abouti, puis que Maven Surefire 3.5.6 a annoncé **200 tests, 10 échecs d’assertion, 9 erreurs et 9 ignorés**. L’archive Surefire locale de référence contient **200 tests, zéro échec, zéro erreur et zéro ignoré**. Elle indique Java 17.0.21.1 Ubuntu, une connexion à Firestore Emulator en boucle locale et l’activation de `securetech.refresh.emulator.tests=true`. Le wrapper du commit fixe Maven 3.9.16. La CI demande Java 17 Temurin et appelle le même wrapper.

La CI V3 ne prévoit aucun démarrage d’un émulateur avant `mvnw test` et ne passe ni profil Spring global ni option d’activation de la suite rotation. Les classes annotées `@ActiveProfiles("test")` utilisent `application-test.yml`, où Firestore pointe par défaut vers `localhost:8085`. Sans annotation ni surcharge, `application.yml` utilise le profil `dev`. Les données des tests d’intégration sont créées par les fixtures. `MockMvc` simule le transport HTTP, tandis que certains tests utilisent les vrais dépôts Firestore. Les tests unitaires de service avec Mockito, dont `OrderServiceTest`, utilisent des doublures. La suite `RefreshRotationEmulatorTest` comporte neuf scénarios et requiert explicitement l’option d’activation et un émulateur sur `127.0.0.1:18086`. Elle correspond au décompte des cas ignorés, à confirmer dans son XML distant.

Un essai ciblé du commit `8b82c04` dans une copie temporaire avec Java 17 et Maven 3.9.16, sans service sur la boucle locale au port 8085, a produit **1 test, 1 erreur**. `ProductApiSecurityTest#listIsPublic` échoue dans `seedCategories`, qui écrit une donnée de test avant la requête HTTP. Le journal de l’essai local contient `UNAVAILABLE: io exception`. Cette expérience établit qu’une dépendance Firestore indisponible peut faire échouer la préparation d’un test. Elle ne permet pas d’attribuer les 19 résultats distants à cette cause sans les XML de CI V3 #56.

À obtenir depuis l’artefact `backend-build`. Prendre les `TEST-*.xml` où `failures` ou `errors` est supérieur à zéro ainsi que `TEST-com.securetech.auth.RefreshRotationEmulatorTest.xml` pour les neuf cas ignorés. Fournir les noms de tests, exceptions ou assertions et premières causes imbriquées. Masquer les données sensibles présentes dans les propriétés et sorties des rapports bruts. Si les résultats distants confirment l’indisponibilité Firestore, proposer à ALLALI de démarrer un émulateur isolé avant les tests d’intégration, avec vérification de disponibilité et projet de test distinct. Traiter séparément les échecs unitaires éventuels.

### Validation définitive de F4.2

Mohammed BELEFQIH a confirmé la réussite des cinq jobs et le verdict **PASS** de la Mobile Security Gate pour le commit `d851c07`. GitHub Actions a enregistré les quatre contrôles indépendants au même instant, puis l’exécution de la gate après leur fin. La durée totale affichée est passée de **1 min 40 s à 1 min 11 s**, soit **29 secondes gagnées** sur ces deux exécutions. Ce relevé concerne la pipeline mobile. [Exécution SecureTech Mobile Security](https://github.com/AllaliMohammedpro/securetech/actions/runs/52401633357)

| Preuve | Disponibilité vérifiée | Contenu vérifié |
|---|---|---|
| Quatre artefacts `mobile-evidence-52401633357-1-*` | Les artefacts qualité, Gitleaks, Semgrep et SCA figurent dans l’inventaire du run. | Les résultats des jobs sont visibles dans GitHub Actions. Les quatre archives n’ont pas été ouvertes. |
| `securetech-mobile-security-1` | L’artefact final figure dans l’inventaire du run. | Le verdict **PASS** a été vérifié dans le résumé GitHub par Mohammed BELEFQIH. Le contenu JSON et Markdown de l’archive n’a pas été vérifié directement. |

Le téléchargement direct des archives via l’API utilisée pour le relevé a renvoyé HTTP 401. Ce contrôle confirme donc leur présence et distingue le verdict affiché du contenu des fichiers téléchargeables. Les résultats de la CI commune Web et Backend relèvent de leur propre exécution.

## F4.3 — Première recette avec transfert chiffré entre jobs

Cette section conserve les résultats de l’architecture initiale. Les cinq jobs F4.2 et leurs dépendances étaient conservés. Les trois nouveaux jobs prévoyaient l’activation explicite de `MOBILE_AUDIT_ENABLED=true`. Le build démarre après la Mobile Security Gate, puis MobSF analyse le binaire produit. La Release Security Gate examine les résultats des deux contrôles et s’exécute même si un job requis a échoué ou a été ignoré. [Architecture actuelle et activation](phase-f4-plan.md#f43--build-android-audit-mobsf-et-verdict-release)

| Pratique | Outil | Intégration | Détection | Résultat | Action corrective |
|---|---|---|---|---|---|
| Contrôles de non-régression | Node 24.24.0, TypeScript, ESLint, Jest, tests des relais | Contrôles existants rejoués sous Ubuntu | Régressions applicatives et accès réseau indûment autorisés | **Réussi.** 91 tests Jest dans 12 suites en 16,361 s, couverture de lignes 70,81 %. Les 16 tests de relais passent avec l’accès de test aux ports de boucle locale. | Garder les tests et leurs seuils actuels. |
| Configuration CI et secret scanning | actionlint 1.7.12 et Gitleaks 8.30.1 | Validation YAML et analyse des fichiers préparés | Configuration invalide ou secret embarqué | **Réussi.** YAML valide. Aucun constat Gitleaks sur le périmètre préparé. Les cinq jobs existants et les fichiers communs ont été comparés à `d851c07`. | Relire les mêmes fichiers avant le commit autorisé. |
| Intégrité et durcissement Android | Gradle, apksigner, AAPT2, zipalign, Hermes et Gitleaks | Profil d’audit F3 dans une copie Expo de la révision | Signature, SDK, permission, export, sauvegarde, HTTP en clair, bundle ou trace du laboratoire non conforme | **Réussi sur l’APK F3 de référence et sur le nouvel APK F4.3 compilé localement.** Signature v3 vérifiée, SDK 34/36, autorités système seules, sauvegardes, débogage et HTTP en clair désactivés. Les contrôles d’export et de permissions, le bundle Hermes et le scan de ses chaînes par Gitleaks passent. | Contrôler les mêmes preuves sur le premier runner GitHub. |
| Confidentialité du transfert | GnuPG AES-256 et SHA-256 | Un seul artefact chiffré, rétention d’un jour | Clé invalide, fichier tronqué ou empreinte différente | **Réussi localement** avec l’APK F3 et le nouvel APK F4.3. Chaque APK déchiffré est identique à son original. Mauvaise clé et fichier tronqué refusés lors de la recette F3. | Vérifier la règle d’accès à l’environnement et la rétention lors du premier run. |
| Analyse de l’APK | MobSF 4.7.1, Poppler et comparaison F3 | Conteneur sans réseau. Résumés construits à partir du JSON et du PDF | Analyse incomplète, rapport rattaché à un autre APK, nouveau constat, aggravation | **Réussi sur les fichiers F3 existants.** Extraction identique à la référence, score 55/100, note B, zéro élevée et 15 moyennes. Le PDF de l’autre APK F3 a été refusé. **Nouveau scan réussi.** Après un délai TLS dépassé vers Docker Hub, le lanceur a réutilisé le digest exact de l’image F3 depuis le cache local. Le JSON et le PDF ont été validés contre l’APK signé F4.3. | Vérifier les mêmes preuves lors du premier run GitHub approuvé. |
| Verdict fail-closed | Python, 19 tests de gate mobile et 11 tests de gate release | Provenance et preuves récupérées dans la même tentative | Job invalide, rapports absents ou malformés, empreinte différente, configuration affaiblie, nouvelle alerte | **Réussi localement** sur les cas de non-régression. Rejeu complet du transfert et du verdict avec les preuves historiques F3 sous une identité de test locale. Le rejeu donne PASS et retrouve 57 identifiants de constat inchangés. GitHub Actions F4.3 reste à exécuter. | Rejouer tous les jobs ensemble si une tentative doit être relancée. |

La validation locale a utilisé Java 17.0.21.1, GnuPG 2.4.4, Poppler 24.02.0 et Gitleaks 8.30.1. Le build local depuis `d851c07` a repris avec les caches Gradle après interruption de la première tentative. La reprise `:app:assembleRelease` a réussi en **8 min 20 s**, puis l’ensemble reprise, signature et contrôle s’est terminé en **505 s**. Le nouvel APK mesure **57 274 899 octets**. Son SHA-256 est `a7445454d71ba7b901a9072e4e71b5bd247949827d844fffd17ace4023adbf79`. L’empreinte du certificat public éphémère est `823c970190bcd87862b9e1105dd39f928994ac46b2aa655c0e7f55195060343f`. L’APK et le journal sont conservés respectivement dans `securetech-runtime.local/f4-3.m0A3TV/build/SecureTech-audit.apk` et `securetech-runtime.local/f4-3.m0A3TV/resume-local.log`. La clé et son mot de passe ont été supprimés après la signature. Ce temps de reprise exclut le premier passage de préparation et ne prédit pas la durée d’un runner neuf.

Les empreintes publiques des rapports F3 d’origine restent dans la [preuve de référence](preuves/phase-f3/comparaison-mobsf.txt). La pipeline compare notamment les règles de manifeste, Java et JavaScript, les constats réseau et certificat, les alertes ELF, les heuristiques APKID, les traceurs et les chaînes candidates. Les libellés libres sont remplacés par des empreintes ou des décomptes. Le score et la note servent au suivi. Les alertes élevées du tableau de bord bloquent. Tout constat nouveau ou aggravé exige une revue humaine, y compris hors tableau de bord. Les constats connus observés en F3 restent visibles et liés à leur analyse, dont la règle MD5, les signaux APKID/YARA et les garde-fous natifs. Le build d’audit hors ligne ne couvre pas les tests de session et de communication de la variante de recette.

### Recette locale finale du 29 décembre 2026

MobSF 4.7.1 a terminé en **160 secondes** dans un conteneur sans réseau. Le SHA-256 calculé sur le fichier signé, celui de sa copie déchiffrée et celui déclaré dans le JSON sont identiques. Le PDF de 94 pages contient la même empreinte, vérifiée par extraction de texte. Le SHA-256 de l’APK est `a7445454d71ba7b901a9072e4e71b5bd247949827d844fffd17ace4023adbf79`.

| Indicateur MobSF | Référence F3 | F4.3 |
|---|---:|---:|
| Score et note | 55/100, B | 55/100, B |
| Élevées au tableau de bord | 0 | 0 |
| Moyennes | 15 | 15 |
| Informatives | 1 | 1 |
| Contrôles classés « Secure » | 3 | 3 |
| Hotspots | 0 | 0 |
| Canaris de pile, alertes hors tableau de bord | 2 | 2 |
| Bibliothèques natives examinées | 48 | 48 |
| Traceurs détectés | 0 | 0 |
| Chaînes candidates signalées pour examen | 1 084 | 1 084 |

La politique MobSF retrouve **57 identifiants inchangés**, zéro nouveau ou aggravé et zéro supprimé ou réduit. Les chaînes candidates restent heuristiques. Les résultats F3 concernant le durcissement natif, notamment les canaris des deux `libc++_shared.so`, la règle MD5, les limites APKID/YARA et la validation dynamique de la session et du TLS restent à lire dans leur contexte. Le scan statique n’ajoute aucune preuve sur la session en cours d’exécution.

| Pratique | Outil | Intégration | Détection | Résultat | Action corrective |
|---|---|---|---|---|---|
| Analyse statique du binaire | MobSF 4.7.1 et SHA-256 | Image épinglée en cache, conteneur sans réseau | Rapport rattaché au binaire et constats comparés à F3 | **Réussi.** Même empreinte dans l’APK et les deux rapports. Aucune régression selon la référence MobSF. | Conserver la référence et les deux rapports bruts en privé. |
| Contrôle des dépendances | npm audit | Nouvelle exécution des deux périmètres sur le registre officiel après vérification du lockfile public | Alertes publiées depuis la recette précédente | **Bloquant.** Complet avec 20 moyennes et 5 élevées. Graphe `--omit=dev` avec 20 moyennes et 1 élevée. Zéro critique dans les deux. L’alerte élevée du graphe filtré vise `node-forge@1.4.5`, dépendance transitive de `@expo/cli@58.1.26` via `expo@58.1.4`. | Examiner une mise à jour compatible du lockfile, puis rejouer les deux audits. Les seuils et dépendances restent inchangés lors de cette recette. |
| Verdict de sécurité release | Release Security Gate et 12 tests Python | Preuves réelles du build signé, du scan MobSF et des contrôles mobiles sur `d851c07` | Échec de la Mobile Security Gate sur l’alerte élevée du graphe filtré | **FAIL** avec code de sortie 1. Le verdict conserve la comparaison MobSF réussie. | Traiter le blocage de dépendance avant activation. En CI, l’échec de la Mobile Security Gate empêche de démarrer le build Android. |

Le graphe npm filtré décrit les dépendances installées avec les dépendances de développement omises. La présence de `node-forge` dans le binaire Android n’a pas été établie. Le seul import trouvé dans le code compilé de la CLI Expo examinée se trouve dans son outil de signature iOS. Cette observation ne change pas le seuil de la gate mobile.

Les preuves locales expurgées de cette recette se trouvent sous `securetech-runtime.local/f4-3.m0A3TV/validation.AI0nja/`. Les verdicts sont dans `mobile-gate/gate-summary.json` et `release-gate/release-summary.json`. Les rapports bruts sont conservés hors Git dans le dossier de scan local `mobsf-local.QyoXQJ/raw/`. Leur SHA-256 vaut `b8009f153ad782c7abbf4099537222fcb80d362598ed74035fb85659b81c0f1a` pour le JSON et `9d740caf53b49e3e4d84a2c2a9d9ab1f2c108f008db71403790dd447097d0b8b` pour le PDF. La recette locale réunit des contrôles indépendants. La première exécution des trois jobs sur GitHub reste à valider.

### Remédiation de l’alerte npm `node-forge`

Le scan npm du lockfile de la recette du 29 décembre 2026 a classé `node-forge@1.4.5` comme une entrée **élevée** dans les deux graphes. Cette entrée agrège sept avis. Les versions ci-dessous viennent des avis officiels. La dernière colonne indique les fonctions que le projet devrait utiliser avec des entrées externes pour être exposé au problème signalé.

| Avis | Sévérité | Versions affectées | Première version corrigée | Fonction concernée |
|---|---|---|---|---|
| [CVE-2026-159115 · GHSA-4f24-j528-49r3](https://github.com/advisories/GHSA-4f24-j528-49r3) | Faible | `<1.5.0` | `1.5.0` | Vérification de certificats X.509 fournis à Forge |
| [CVE-2026-159084 · GHSA-8vcw-c7rf-mfwq](https://github.com/advisories/GHSA-8vcw-c7rf-mfwq) | Faible | `>=1.4.3 <1.5.0` | `1.5.0` | Validation X.509 avec des identités de courrier SMTP internationalisées |
| [CVE-2026-159119 · GHSA-v27q-xm59-5w47](https://github.com/advisories/GHSA-v27q-xm59-5w47) | Moyenne | `<=1.4.5` | `1.4.6` | Émission de certificats à partir de noms fournis à Forge |
| [CVE-2026-159116 · GHSA-j9p8-jr9h-jf4f](https://github.com/advisories/GHSA-j9p8-jr9h-jf4f) | Moyenne | `<1.5.0` | `1.5.0` | Validation d’une chaîne présentée à Forge avec un magasin d’autorités |
| [CVE-2026-159117 · GHSA-9qhm-wq3j-j774](https://github.com/advisories/GHSA-9qhm-wq3j-j774) | Élevée | `>=1.4.3 <1.5.0` | `1.5.0` | Vérification de l’identité du serveur par le client HTTP/TLS de Forge |
| [CVE-2026-161164 · GHSA-q5xr-2c22-5qfr](https://github.com/advisories/GHSA-q5xr-2c22-5qfr) | Élevée | `<=1.4.5` | `1.4.6` | Lecture et vérification par Forge de certificats PEM provenant d’une source externe |
| [CVE-2026-159118 · GHSA-cr65-7wx4-q5vw](https://github.com/advisories/GHSA-cr65-7wx4-q5vw) | Faible | `>=1.4.3 <=1.4.5` | `1.4.6` | Vérification par Forge des contraintes d’identité dans les chaînes X.509 |

**Dépendances et exposition.** `npm explain` et `npm ls --all --omit=dev` montrent les deux chemins suivants. `expo@58.1.4` demande `@expo/cli@^58.1.26`. La CLI installée, en version `58.1.26`, et son paquet `@expo/code-signing-certificates@0.0.7` demandent tous deux `node-forge@^1.4.0`. Ils partagent la même installation. L’analyse des sources de la CLI trouve un import direct dans la gestion de la signature iOS. Le second chemin est utilisé par les outils de signature de manifeste dans le serveur Expo Go. Le paquet est installé dans les étapes Node de la CI, où ces usages sont pertinents si les fonctions correspondantes sont appelées. La recette Android utilise `expo prebuild`, Metro, la politique TLS native Android et la signature de l’APK par `keytool` et `apksigner`. Aucun appel applicatif au client HTTP de Forge ni aucune vérification de certificat entrant par Forge n’a été trouvé sur ce parcours.

**Preuve sur le binaire avant correction.** Le bundle embarqué dans l’APK signé est identique octet pour octet au bundle généré. SHA-256 du bundle `9e880297cc897d665d1fd2bef949e4b7147a2d2d41ada353bce2868cd4a50324`. La sourcemap Metro recense 1 206 sources et la sourcemap composée Hermes en recense 1 176. Aucune ne contient de module `node-forge`. Le seul fichier référencé de `@expo/cli` est le chargeur de modules de Metro. La recherche de marqueurs de Forge dans le bundle et les entrées de l’APK n’en a retrouvé aucun. L’alerte concerne l’outillage Node installé pour Expo, avec un blocage conservé par la politique du graphe npm filtré.

**Correction.** Le registre npm officiel propose `node-forge@1.6.0`, compatible avec les deux contraintes `^1.4.0` et Node 24. La résolution a été générée avec `npm update node-forge --package-lock-only --ignore-scripts --no-audit --no-fund` dans une copie isolée. Seule l’entrée `node_modules/node-forge` a été reprise dans le lockfile. Le manifeste npm, Expo 58.1.4, React Native 0.88.2 et les seuils des deux gates sont conservés. La validation Expo locale via `expo install --check` a réussi avec l’avertissement connu sur la vérification hors ligne. Le test de compatibilité du paquet Expo de signature a réussi avec `node-forge@1.6.0`. Il a généré un certificat fictif en mémoire, relu sa représentation PEM et vérifié la signature d’un message fictif. [Publication officielle de Forge 1.6.0](https://github.com/digitalbazaar/forge/releases/tag/v1.6.0)

| Périmètre npm | Avant | Après |
|---|---|---|
| Graphe complet | 20 moyennes, 5 élevées, 0 critique | 20 moyennes, 4 élevées, 0 critique |
| Graphe `--omit=dev` | 20 moyennes, 1 élevée, 0 critique | 20 moyennes, 0 élevée, 0 critique |
| Présence de `node-forge` dans les rapports | Oui, les deux graphes | Aucun avis sur ce paquet dans les deux exécutions |

Les quatre entrées élevées du graphe complet qui restent à suivre sont `parse5`, `jsdom`, `@types/jsdom` et `jest-environment-jsdom`. Le graphe filtré conserve ses 20 entrées moyennes. Les preuves brutes avant correction restent dans le dossier de recette F4.3 précédent et celles après correction dans `securetech-runtime.local/f4-3-forge.VNYyO4/`.

**Contre-vérification après correction.** Le build Gradle Android a réussi en **11 min 30 s**. La durée avec prébuild, signature et vérification est de **710 s**. L’APK signé mesure **57 274 899 octets** et son SHA-256 est `5776c06a9d1531d8d4b573fe148cdd391f5fc8817a93e9f3ea645fd5ee6fd28c`. AAPT2, apksigner, zipalign et les vérifications du bundle et du manifeste ont confirmé les exigences d’audit. Le SHA-256 du bundle Hermes est identique avant et après correction. Les deux sourcemaps et la recherche dans l’APK confirment les mêmes résultats qu’avant la mise à jour, avec zéro module Forge embarqué.

| Pratique | Outil | Intégration | Détection | Résultat | Action corrective |
|---|---|---|---|---|---|
| Vérification des dépendances | npm ci, npm explain, npm ls et npm audit | Lockfile corrigé testé par la commande d’installation de la pipeline | Version effective et deux graphes d’audit | Les deux parents résolvent `node-forge@1.6.0`. Les avis Forge disparaissent des deux rapports. | Garder le suivi des 4 entrées élevées du graphe complet et des 20 moyennes du graphe filtré. |
| Non-régression et compatibilité | Expo CLI, TypeScript, ESLint, Jest et tests des relais | Copie locale isolée | Compatibilité avec SDK 58 et régression applicative | TypeScript, ESLint et **16 tests des relais** réussis. **91 tests Jest dans 12 suites** réussis lors de la vérification finale. Gitleaks et Semgrep signalent zéro constat. | Conserver les tests et leurs délais. |
| Analyse de l’APK | MobSF 4.7.1 | Même image épinglée que F3, conteneur Docker sans réseau | Correspondance entre APK, JSON et PDF et comparaison à F3 | Scan terminé en **128 s**. **55/100, note B, 0 élevée et 15 moyennes** au tableau de bord. **57 identifiants inchangés**, aucun ajout ni aggravation. | Conserver les risques résiduels déjà décrits pour F3. |
| Verdict de release | Mobile Security Gate, GnuPG et Release Security Gate | Même recette locale, avec contrôle du lockfile, de la provenance, du déchiffrement et des rapports MobSF réels | Cohérence des empreintes, seuils et preuves | **Mobile Security Gate PASS et Release Security Gate PASS.** Les 19 tests Python de la gate mobile et les 12 tests de la gate release passent. | Soumettre la correction et les résultats à validation avant la publication et l’activation. |

Le premier passage Jest exécuté pendant la compilation concurrente a produit deux échecs dans la suite Compte, dont un dépassement du délai de 5 secondes. Après la compilation, les tests ont tous réussi. Une seconde collecte a rencontré un chemin invalide dans l’identifiant de recette locale, puis le rejeu final a produit les deux verdicts PASS avec les délais et règles existants. Les échecs et les traces de reprise restent conservés.

Les preuves sont stockées hors Git. Le dossier `securetech-runtime.local/f4-3-forge.VNYyO4/` contient les rapports npm dans `verification-finale/sca/`, les preuves de qualification du bundle dans `qualification/` et les verdicts dans `verification-finale/mobile-gate/` et `release-recette/result/`. Le SHA-256 du lockfile vérifié est `d04cc23ea72128eaf3c433ee62d1302b09f8c966e48d5ad7fecfbd372892240e`. Les deux rapports MobSF conservés dans `mobsf-local.nHcyWS/raw/` ont pour SHA-256 `dcf590c9b8b8d38a467a0661695a3758e5dabc27e8c6dc5ae11f9aedba34e6bf` pour le JSON et `bcf10ed97ec9e400c403a068c51a00d974c6fb87543b2c3eb8b164dffdbe50ff` pour le PDF. Les preuves de la recette antérieure avec le verdict FAIL et l’ancien APK sont préservées.

### Preuve de blocage pour la soutenance

La version `node-forge@1.4.5` reste disponible dans le lockfile archivé de la recette initiale et dans la révision `d851c07`. Le lockfile du workspace conserve `1.6.0`. Le dossier privé `securetech-runtime.local/f4-3-forge.VNYyO4/preuves-soutenance/` réunit les deux lockfiles archivés, le comparatif expurgé et les empreintes des rapports npm et des verdicts avant/après. Les fichiers référencés ont passé la vérification des empreintes.

La lecture de l’historique GitHub Actions de `feature/mobile` recense deux exécutions du workflow mobile, toutes deux réussies. Le **FAIL** sur `node-forge` et le **PASS** obtenu après la mise à jour proviennent de recettes locales réelles. Le comparatif de soutenance indique l’origine de chaque preuve. [Exécution GitHub Actions #2](https://github.com/AllaliMohammedpro/securetech/actions/runs/52401633357)

### F4.3 — Android et MobSF sur un même runner

La version locale courante conserve les cinq jobs F4.2 à l’identique. Après la réussite de la Mobile Security Gate, **Android — Build, signature et audit MobSF** prépare Expo, compile le profil release, crée une clé d’audit éphémère, signe et vérifie le binaire, puis transmet son contenu au conteneur MobSF hors réseau sur le même runner. La signature et le scan sont liés par le SHA-256 calculé avant l’import dans MobSF, dans le conteneur, dans le JSON et le PDF, puis vérifié à nouveau sur le fichier local. La clé et son mot de passe sont supprimés après signature.

La publication est limitée aux trois preuves Android expurgées et au verdict expurgé. Le build, le scan et la comparaison portent la révision, l’identifiant d’exécution et la tentative. La preuve de build enregistre aussi le SHA-256 du lockfile. La **Release Security Gate** recalcule la comparaison F3 à partir de ces preuves. Elle signale un échec si la gate mobile ou Android échoue, si un téléchargement manque ou si une preuve est absente, invalide ou rattachée à un autre contexte. Les tests couvrent aussi une preuve issue d’un autre APK ou d’un autre lockfile, un manifeste affaibli, une analyse hors isolation, une comparaison incohérente et l’aggravation des constats au-delà de la politique existante.

La configuration actuelle s’active au premier push autorisé sur `feature/mobile`. Elle utilise les permissions héritées `contents: read` et les téléchargements d’artefacts de la même exécution. Le transfert chiffré de la première recette, son secret d’environnement et la variable d’activation ont été retirés du workflow. Les preuves historiques restent archivées. [Architecture et prérequis du runner](phase-f4-plan.md#f43--build-android-audit-mobsf-et-verdict-release)

#### Résultats de la recette à sept jobs

| Job | Rôle | Résultat local |
|---|---|---|
| Mobile — Qualité du code et tests | Installe le lockfile, contrôle TypeScript et ESLint, teste l’application et les relais | **Réussi.** 91 tests Jest, 12 suites, 771 lignes couvertes sur 1 152. Les 16 tests des relais passent. |
| Gitleaks — Détection des secrets | Contrôle l’historique approuvé. Le build contrôle également le bundle | **Réussi.** 0 constat dans l’historique, le bundle et la vérification des fichiers de cette recette. |
| Semgrep — SAST | Examine les sources avec les règles mobiles versionnées | **Réussi.** 0 constat sur 49 fichiers. |
| npm audit — SCA | Audite le graphe complet et le graphe filtré | **Réussi selon la politique actuelle.** Complet avec 20 moyennes et 4 élevées. `--omit=dev` avec 20 moyennes et 0 élevée. Zéro critique dans les deux périmètres. `node-forge@1.6.0` a été vérifié dans le lockfile du build. |
| Mobile Security Gate | Vérifie les quatre preuves et autorise le job Android | **PASS.** 19 tests Python passent. |
| Android — Build, signature et audit MobSF | Produit et vérifie l’APK, l’analyse sur place, puis compare ses constats à F3 | **Réussi.** APK signé de 57 274 899 octets, SDK 34/36 et manifeste conformes. MobSF 4.7.1 hors réseau en 120 s, **55/100, B**, 0 élevée et 15 moyennes au tableau de bord, 57 identifiants inchangés. |
| Release Security Gate | Vérifie les résultats mobile et Android, puis recalcule le verdict à partir des preuves | **PASS.** 13 tests Python passent. Le verdict est **FAIL** avec comparaison absente, preuve d’une autre tentative ou job précédent en échec. |

La compilation Gradle initiale a réussi en **9 min 51 s**. Une modification du lanceur pendant ce passage a interrompu sa fermeture après compilation. La reprise de Gradle a réutilisé 474 tâches et a réussi en **27 s**, suivie de la signature et de la vérification. La suppression de la clé temporaire, de son mot de passe et de l’intermédiaire d’alignement a été vérifiée localement. YAML validé avec actionlint 1.7.12. La comparaison octet pour octet confirme les cinq jobs F4.2 inchangés. Les fichiers de la CI commune n’ont pas de diff.

Le SHA-256 de l’APK est `c70794cabca87376193dd9a52a7aecaa066163c4645ff8f7f5bdc4926757127c` et les deux rapports MobSF y sont rattachés. Le lockfile vérifié reste `d04cc23ea72128eaf3c433ee62d1302b09f8c966e48d5ad7fecfbd372892240e`. Les preuves privées se trouvent sous `securetech-runtime.local/f4-3-single.60z0MI/`, dans `android-evidence/`, `release-gate/`, `failure-tests/` et `mobsf-local.tnLA9H/raw/`. Les SHA-256 des fichiers MobSF bruts sont `863efd3e34cfee4992ca78d1dc3349f210e7b70a845ce347f519fbc9954dfdf8` pour le JSON et `8e777ee106d0442add704da543134f77b339805b9b781ffaf7bc1e1d42290d9e` pour le PDF. Cette recette locale porte sur les modifications en cours, avec la révision de base et le lockfile identifiés dans les preuves. L’exécution sur un runner GitHub de la nouvelle architecture reste à observer après autorisation.
