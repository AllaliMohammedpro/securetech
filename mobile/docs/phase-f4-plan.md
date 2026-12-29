# SecureTech Mobile — Plan F4 DevSecOps

**Décision avec ALLALI Mohammed.** La sécurité mobile dispose d’un workflow et d’une gate indépendants, déclenchés uniquement par les pushes sur `feature/mobile`. La CI Web et Backend et son déploiement restent sous la responsabilité d’ALLALI. Aucun déploiement mobile n’est prévu. Les changements de F4.3 restent locaux en attendant l’autorisation de commit et de push. Le dossier conserve les preuves F1 à F4.1 et les résultats locaux F4.2.

## État de la pipeline commune

Le [workflow CI V3](../../.github/workflows/ci-v2.yml) est défini pour les pushes sur `feature/**`, `develop`, `develop-final`, les PR vers `develop` ou `main` et les lancements manuels. Les constats ci-dessous proviennent du workflow versionné. Son historique d’exécution et les règles de protection GitHub restent à vérifier avec ALLALI.

| Contrôle configuré | Périmètre constaté | Besoin mobile |
|---|---|---|
| Maven et React | Build et tests Spring sur Java 17. React web sur Node 24 avec `npm ci`, build et couverture. Rapports de tests publiés. | Ajouter TypeScript, ESLint et Jest pour le lockfile mobile. |
| Gitleaks 8.30.1 | Historique du dépôt avec remasquage des valeurs. Inclut les fichiers mobiles suivis. | Réutiliser le job. Scanner séparément les chaînes et ressources de l’APK ainsi que les preuves avant publication. |
| SonarQube 26.10 | Serveur temporaire, scanner 8.3.0.16463 et Quality Gate. Sources Java backend et React web. | Analyser les sources mobiles avec Semgrep et conserver la couverture Jest dans le profil mobile. |
| OWASP Dependency-Check 13.0.0 | Maven et dépendances npm du frontend, blocage CVSS à partir de 9, rapports dédiés. | Analyser le graphe npm de `mobile/`. Prévoir l’inventaire Gradle pour l’audit APK. |
| Security Gate | Agrège les résultats de cinq jobs communs. | Évaluer les preuves dans une gate mobile indépendante. |
| Docker, Trivy 0.76.2 et smoke test | Scan critique des images web et backend, staging Compose éphémère, publication GHCR sur `develop`. | Construire et vérifier l’APK Android, puis proposer une recette dynamique isolée. |

[Périmètre SonarQube](../../sonar-project.properties) · [Versions des outils communs](../../devops/security/tools.json) · [Security Gate](../../devops/security/security_gate.py) · [Smoke test staging](../../devops/scripts/check-staging.sh)

## Les onze pratiques Tier 1

Les catégories suivent Prates et Pereira. Le sujet du professeur, pages 3 et 5 à 7 du PDF local `Projet-module-Sécurité-des-Apps.pdf`, demande une démonstration des onze pratiques au niveau du projet, avec automatisation quand elle est possible. Chaque preuve suit **Pratique → Outil → Intégration dans la pipeline → Détection → Résultat → Action corrective**. Un outil configuré établit le périmètre prévu. Une exécution avec résultat et artefact établit le contrôle effectué sur une révision donnée. [Étude de Prates et Pereira](https://link.springer.com/article/10.1007/s10207-024-00914-z)

| Pratique | Outil et intégration observés | Détection, résultat et action corrective à démontrer |
|---|---|---|
| SAST | SonarQube analyse le backend et le web. MobSF a analysé les APK localement en F3. | Exécuter les règles Semgrep versionnées sur le TypeScript et le TSX mobiles. Conserver la règle, la localisation, le tri humain et le résultat de la contre-vérification. |
| DAST | Smoke test du staging commun. Recette Android F3 sur l’application en cours d’exécution. Aucun job DAST mobile observé. | Automatiser une recette HTTPS sur Spring Boot et Firestore Emulator isolés, avec deux comptes fictifs. Consigner réussite ou échec des invariants de session, TLS et isolation. |
| Tests de sécurité automatisés | Tests Maven et web dans la CI. Jest mobile exécuté localement. | Faire remonter les tests de révocation, stockage, TLS et contrôles d’accès. Produire le résultat des assertions et les tests ajoutés pour chaque régression. |
| Scan de vulnérabilités | Dependency-Check, Gitleaks et Trivy configurés. MobSF et audit npm mobiles déjà exécutés localement. | Couvrir les dépendances npm et Android, puis analyser l’APK. Relier chaque avis ou alerte à son exposition, sa correction et sa vérification. |
| Surveillance continue | Les répertoires Prometheus et Grafana suivis contiennent des marqueurs. Aucune preuve locale de suivi continu pour le mobile. | Nommer un responsable. Faire un rescan périodique des composants et, si le staging le permet, produire des alertes agrégées sur les échecs de disponibilité, sans données personnelles. Vérifier le déclenchement et le traitement. |
| Intégration continue | Workflow commun sur push et PR. Aucun contrôle mobile automatisé dans la configuration observée. | Exécuter la CI au push de la branche mobile et relier le résultat à la révision du run. |
| Modélisation des menaces | Diagramme de flux et analyse STRIDE authentification/utilisateurs versionnés. | Ajouter les flux cookie natif, marqueur local, distribution Android et preuves IA. Lier chaque risque à un responsable et à un test. |
| Sécurité en amont | Tests, analyses et gate avant le job conteneurs. Gitleaks couvre déjà le dépôt. | Faire remonter les tests, le SAST et le SCA mobiles dès le push sur la branche de travail. Montrer un échec contrôlé puis un passage après correction. |
| Collaboration | Backlog commun et validations locales documentées. | Consigner les accords mobile, backend et CI sur les contrôles, leur propriétaire, et toute acceptation de risque. |
| Déploiement continu | Publication des images GHCR et staging temporaire configurés. Aucun déploiement mobile continu démontré. | La distribution mobile est hors périmètre par décision d’équipe. Le déploiement Web et Backend fournit les preuves de cette pratique au niveau du projet. |
| Revue de code | Enregistrement des validations de Phase C à F3. Configuration distante des règles de revue non vérifiée. | Vérifier avec ALLALI les revues obligatoires et les propriétaires de fichiers sensibles. Conserver la référence de la PR et des approbations. |

[Modèle STRIDE](../../docs/threat-model/auth-users-stride.md) · [Flux du projet](../../docs/threat-model/data-flow-diagram.md) · [Rapport Phase F](phase-f.md)

## Architecture retenue pour la sécurité mobile

```mermaid
flowchart TD
    Push[Push sur feature/mobile] --> CI[Workflow mobile indépendant]
    CI --> Tests[npm ci et contrôles TypeScript ESLint Jest relais]
    CI --> Analyse[Gitleaks Semgrep et SCA npm]
    Tests --> Gate[Security Gate mobile déterministe]
    Analyse --> Gate
    Gate --> Preuves[Résumé expurgé JSON et Markdown]
```

F4.2 couvre les sources et les dépendances npm. Le build APK, MobSF, l’inventaire Gradle et les contrôles dynamiques automatisés feront l’objet d’étapes distinctes. Le contrôle local d’un APK existant préparé en F4.1 est conservé. Les rapports bruts restent dans le dossier de travail éphémère de l’exécution. Le workflow mobile publie uniquement les résumés de sa propre gate.

## IA d’assistance à la revue

1. **Préparer les entrées.** Un traitement déterministe construit une liste validée à partir des résultats d’outils. Il autorise les identifiants de règles et d’avis, les composants, versions, niveaux, catégories et références internes de preuves. Exclure les commentaires, descriptions libres, extraits de code, HTML, logs, URL, données personnelles et chaînes candidates Gitleaks. Limiter longueur, type et valeurs des champs. Préférer un modèle local isolé, avec version identifiée et sans accès aux outils ni au réseau. Tout service externe exige l’accord de l’équipe sur les données et leur destination.
2. **Produire une note consultative.** Pour un identifiant connu, demander une explication, une estimation de l’exposition, une priorité suggérée, une correction et une preuve à vérifier. Par exemple, à partir de `android_md5` dans Expo Asset, distinguer une clé de cache d’un mécanisme d’authenticité. Le relecteur valide l’exposition sur le code réellement embarqué avant de retenir la recommandation. Le modèle ne peut appeler d’outil, modifier un fichier ou seuil, approuver une dérogation ni écrire le statut de gate.
3. **Vérifier les sorties.** Valider un schéma JSON fixe, rejeter les identifiants inventés et afficher le texte comme contenu inerte. En cas de délai dépassé, de résultat invalide ou d’incertitude, marquer la note indisponible et revenir à la revue humaine. Traiter les rapports comme des entrées non fiables. Tester sur données synthétiques l’injection de consignes dans les champs, une valeur sensible factice, un identifiant inconnu, une réponse malformée et une panne du modèle. Comparer le verdict de la gate avec et sans note IA.
4. **Tracer la décision humaine.** Conserver la version du modèle, l’empreinte de l’entrée expurgée, le résultat du validateur et la décision motivée du relecteur. Relier les corrections retenues aux tests et à la revue de PR. Le prototype et ses tests d’acceptation restent à exécuter avant toute déclaration d’intégration opérationnelle. [OWASP LLM01 — Prompt Injection](https://genai.owasp.org/llmrisk/llm01-prompt-injection/)

## Décisions en attente pour les étapes suivantes

Le registre npm officiel est approuvé pour les dépendances publiques. Confirmer les personnes chargées du tri des alertes élevées et le niveau d’accès aux artefacts. L’audit Android utilise une clé éphémère dédiée sur le runner. L’architecture retenue en F4.3 ne requiert pas d’environnement GitHub. L’éventuelle note IA sera coordonnée avec ALLALI et reste hors périmètre de F4.2.

## F4.1 — Préparation locale des contrôles mobiles

Tout le code F4.1 se trouve dans [mobile/scripts/ci](../scripts/ci/). Le brouillon YAML se trouve hors de `.github/workflows/`. Les actions y portent des références symboliques à remplacer par des SHA complets approuvés avec ALLALI. Aucun workflow GitHub, réglage SonarQube ou contrôleur de la gate commune n’a été modifié.

| Fichier préparé | Fonction et dépendances |
|---|---|
| [run-checks.sh](../scripts/ci/run-checks.sh) | Node 24, npm, Bash et Python. Installe avec `npm ci --include=dev --no-audit --no-fund`. Exécute TypeScript, ESLint, les relais et Jest en mode CI. Produit un JSON Jest, un LCOV pour `app/` et `src/`, les codes de sortie et une durée par étape. Exige un nouveau dossier de rapports. |
| [test-relays.sh](../scripts/ci/test-relays.sh) | Node 24 et OpenSSL 3. Génère une petite chaîne TLS éphémère, limitée à la boucle locale. Les tests utilisent explicitement l’autorité de test et les fichiers sont supprimés en sortie. |
| [quality_gate.py](../scripts/ci/quality_gate.py) et [test_quality_gate.py](../scripts/ci/test_quality_gate.py) | Python 3 et bibliothèque standard. Vérifient statuts, JSON Jest, LCOV et les deux sorties npm audit. Les cas de test couvrent réussite, échec, vulnérabilité et rapports absents, malformés ou incohérents. |
| [check-android-apk.py](../scripts/ci/check-android-apk.py) | Python 3.11+, JDK, Build-Tools 37.0.0, `strings` et Gitleaks approuvé. Contrôle d’un APK audit existant avec `apksigner`, `zipalign` et `aapt2`. Vérifie paquet, SDK, certificat de signature attendu, manifeste, exports, sauvegarde, politique TLS, bundle Hermes et certaines traces de laboratoire. |
| [mobile-ci.draft.yml](../scripts/ci/mobile-ci.draft.yml) | Brouillon `workflow_call` sous Ubuntu 24.04 et Node 24.24.0, avec `contents: read` et sans transmission de secrets. Expose le résumé expurgé dans le journal du job. Conserver les rapports bruts dans l’espace de travail du runner jusqu’à accord sur l’accès et la rétention. |

### Critères retenus pour le prototype

Le profil PR exige le succès de chaque commande, au moins un test et une suite Jest réussis, un LCOV présent ainsi que deux rapports d’audit cohérents. Le brouillon bloque sur **toute vulnérabilité critique** signalée par npm dans le graphe complet ou filtré avec `--omit=dev`. Les niveaux élevés sont visibles pour revue humaine. Ce seuil est cohérent avec le blocage Trivy à `CRITICAL` dans les CI V3 et V4 et proche du seuil CVSS 9,0 de Dependency-Check. Les catégories npm et les scores CVSS proviennent de référentiels distincts. Le profil ZAP de la V4 bloque ses alertes hautes et reste une décision DAST séparée. ALLALI doit approuver ces seuils et décider si les alertes npm hautes exposées à l’exécution deviennent bloquantes.

Le script SCA demande `MOBILE_CI_AUDIT_REGISTRY`, une origine HTTPS approuvée par l’équipe et accessible sans secret sur le runner PR. Ce réglage est nécessaire parce que `npm audit` envoie des métadonnées de dépendances au registre. Le second rapport distingue le graphe npm filtré des dépendances de développement, avec une exposition binaire à confirmer dans le bundle. L’inventaire Gradle du profil audit et un scanner avec base locale approuvée restent des choix à valider si le registre est indisponible. [Contrat de npm audit](https://docs.npmjs.com/cli/v11/commands/npm-audit/) · [Installation par lockfile](https://docs.npmjs.com/cli/v11/commands/npm-ci/)

Le contrôle APK est autonome pour être utilisé depuis un futur job protégé. Il refuse une signature ou une politique Android inattendue. Le seul littéral de boucle locale de l’APK F3 indexé comme connu est le fallback natif Expo Router `http://localhost:8081`, retrouvé dans `expo-router/build/rsc/router/client.js`. Il est signalé dans le rapport. Le refus du HTTP par le manifeste et la politique réseau reste obligatoire. Le scan de chaînes Gitleaks et cette recherche ciblée complètent la revue de l’artefact. Ils ne couvrent pas la totalité des secrets ou de l’activité à l’exécution.

### Historique F4.1 — Déclencheurs des workflows communs

Les constats Git utilisent les références locales existantes. Aucun historique de runs GitHub n’a été consulté.

| Référence observée | Workflow | Cibles de PR déclarées |
|---|---|---|
| `feature/mobile` à `7c952d5` | V3 | `develop`, `main` |
| `origin/develop` à `0b876b1` | V3 | `develop`, `main` |
| `origin/develop-final` à `0783dd9` | V4 | `develop`, `develop-final`, `main` |

La branche de départ et la cible de la PR sont deux choix distincts. Le filtre `pull_request.branches` porte sur la cible. Le déclencheur `push` pour `feature/**` ne démontre pas qu’un contrôle déclenché par PR existe pour une autre cible. Cette comparaison sert de contexte aux futures PR. Le workflow mobile F4.2 ne dépend d’aucune cible de PR. La V4 visible sur `origin/develop-final` configure déjà un baseline ZAP, des contrôles de surveillance et un job IA consultatif Gemini. Leur définition est observable. Leur exécution effective reste à vérifier avec ALLALI. Il faudra réutiliser les contrôles communs applicables sans envoyer les rapports mobiles au job IA au cours de F4.1. [Filtres de déclenchement GitHub](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request)

Le raccordement au workflow commun et le transfert de couverture vers son SonarQube étaient des hypothèses F4.1. La décision F4.2 retient une pipeline indépendante sur push. Les cibles des workflows existants sont conservées. [Workflow réutilisable GitHub Actions](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows)

### Vérifications locales

Exécution sous Ubuntu avec Node 24.24.0, npm 11.21.3, Python 3.12.3 et OpenSSL 3.0.13. Les commandes ont été exécutées dans une copie propre de `7c952d5` contenant les scripts F4.1. Le cache npm local a permis l’installation hors ligne et le lockfile correspond toujours à la révision de départ.

| Pratique | Outil et intégration | Détection et résultat local | Durée observée | Suite |
|---|---|---|---:|---|
| CI et installation reproductible | `npm ci`, en copie propre, cache déjà disponible | Réussi, lockfile inchangé | 14 s | Mesurer un cache froid sur le runner approuvé. |
| Vérification TypeScript | `npm run typecheck` | Réussi | 2 s | Publier le statut PR. |
| Analyse de style | `npm run lint` | Réussi | 4 s | Appliquer le contrôle sur PR. |
| Tests et couverture | Jest CI, JSON et LCOV | 91 tests réussis, 12 suites. 66,92 % des lignes, 63,47 % des instructions, 59 % des branches et 55,63 % des fonctions. | 11 s | Fixer la politique de couverture avec ALLALI et vérifier l’import SonarQube. |
| Tests de sécurité des relais | Node Test, OpenSSL temporaire et boucle locale | 16 tests réussis. Les sockets locaux ont nécessité une exécution autorisée hors du sandbox. | 1 s | Rejouer dans le runner CI sans services externes. |
| Contrat de la gate | `unittest`, rapports synthétiques | 8 cas réussis, avec échec ou absence d’un contrôle, risque critique, seuil élevé informatif et incohérences. La gate réelle a bloqué uniquement sur les deux rapports SCA manquants. | 1 s | Valider les seuils et le contrat du statut commun. |
| SCA mobile | `npm audit` complet et filtré | Nouveau scan non exécuté, registre non validé. Lecture réussie des anciens JSON archivés, 22 entrées modérées pour le rapport complet B et 20 pour le rapport filtré A. Les instantanés proviennent de phases différentes. | Non mesurée | Lancer les deux audits sur le même lockfile et à la même date après accord. |
| Intégrité de l’APK d’audit | AAPT2, apksigner, zipalign, lecture Hermes et Gitleaks 8.30.1 | F3 accepté, SHA-256 identique à celui de F3, SDK 34/36. Empreinte de certificat attendue volontairement incorrecte refusée. APK F2 avec SDK minimal 24 refusé par le profil 34. | 1,1 s pour F3 | Exécuter dans le futur job protégé sur l’artefact de la révision. |
| Configuration GitHub | Lecture YAML et comparaison avec les références Git locales | Structure `workflow_call`, permission lecture seule et absence de secrets déclarés vérifiées localement. Aucun run GitHub. | Non mesurée | Faire approuver les SHA, l’appel et le transport LCOV. |

Le nouveau calcul de couverture décrit le code sélectionné par Jest et ne fixe pas de seuil F4.1. Les rapports d’exécution locaux et l’APK sont hors Git. La compilation d’un nouvel APK, MobSF, le Sonar distant, l’IA mobile et l’activation du brouillon restent hors périmètre de cette étape.

## F4.2 — Workflow indépendant

[SecureTech Mobile Security](../../.github/workflows/mobile-security.yml) possède un seul déclencheur automatique, `push` sur `feature/mobile`. Il utilise Ubuntu 24.04, Node 24.24.0, une permission `contents: read` et des actions épinglées par SHA complet. Le checkout conserve l’historique pour Gitleaks sans conserver les identifiants du checkout. Le workflow commun peut toujours se déclencher selon ses propres filtres. Aucun job Web, Backend ou déploiement ne dépend de la gate mobile.

| Contrôle | Outil et intégration | Critère mobile |
|---|---|---|
| Reproductibilité et tests | Scripts F4.1, `npm ci`, TypeScript, ESLint, Jest, LCOV et tests TLS sur boucle locale | Bloquer tout contrôle en échec ou absent. Valider les compteurs de Jest et du LCOV. |
| Recherche de secrets | Gitleaks 8.30.1 installé avec le vérificateur SHA-256 de l’équipe | Bloquer toute détection ou preuve invalide. Limiter l’historique à `mobile/` et au workflow mobile. |
| SAST | [Règles Semgrep](../scripts/ci/semgrep.yml) 1.190.0, image officielle par digest, exécution sans réseau | Bloquer les correspondances sur les trois règles et les rapports vides de fichiers sources, incomplets ou en erreur. |
| SCA npm | Deux audits JSON sur le même lockfile, graphe complet et graphe filtré avec `--omit=dev` | Bloquer toute alerte critique, et toute alerte élevée dans le graphe filtré. Les alertes élevées restantes sont visibles et doivent être qualifiées par un membre de l’équipe. |

**Choix SAST.** Semgrep CE exécute les mêmes règles versionnées sur TypeScript, TSX et les deux relais JavaScript, indépendamment de SonarQube. Les règles couvrent des usages précis et testables, dont l’exécution dynamique de code, la désactivation de la validation TLS et les appels `fetch` avec une URL HTTP littérale. La configuration n’utilise aucun catalogue distant. Les métriques et la vérification de version distante sont désactivées. Le runner doit télécharger l’image officielle avant le scan. Le code est monté en lecture seule et le conteneur du scan n’a aucun réseau. La couverture reste limitée aux motifs définis, sans analyse exhaustive des flux ou des autorisations. [Métriques Semgrep](https://docs.semgrep.dev/metrics)

**SCA et réseau.** Le registre npm officiel `https://registry.npmjs.org/` est approuvé pour les seules dépendances publiques. Le [contrôle préalable](../scripts/ci/verify-npm-audit.py) valide les URL de tarballs du lockfile puis vérifie leur accès anonyme sans suivre de redirection. Le script exécute l’audit depuis une copie réservée à `package.json` et `package-lock.json`, avec un environnement nettoyé, des configurations npm vides et TLS strict. Les deux appels observés avec npm 11.21.3 ont utilisé Bulk Advisory et ont reçu HTTP 200. Le corps de cette route contient les noms et versions des dépendances. Cette version de npm exclut le paquet racine et son implémentation s’arrête si Bulk Advisory échoue. Les lectures complémentaires de métadonnées publiques restent sur le registre officiel. L’installation par `npm ci --no-audit` reste distincte. Une origine non approuvée, un tarball non vérifié ou un rapport absent provoque un échec avant validation de la gate. [Contrat npm audit](https://docs.npmjs.com/cli/v11/commands/npm-audit/)

**Politique de suivi.** Une alerte élevée relevée uniquement dans le graphe complet doit recevoir un ticket, une qualification de l’exposition de l’outillage CI et un responsable. Une alerte élevée présente dans le graphe filtré bloque immédiatement, même si npm revient avec un code de succès au seuil critique. Le graphe filtré est un indicateur conservateur, et la présence du code dans le bundle sera vérifiée à l’étape APK. Les deux rapports courants confirment 22 entrées modérées dans le graphe complet et 20 dans le graphe filtré. Elles remontent à trois avis de `glob` et deux de `minimatch`, avec propagation transitive. Les propositions npm incluent des changements hors plage déclarée de Jest, Jest Expo ou Expo. Toute correction doit être compatible avec Expo et React Native et suivie de tests. Le lockfile conserve ses versions actuelles.

**Preuves.** Le script produit des résumés Markdown et JSON à partir de statuts et agrégats validés. L’artefact autorise explicitement ces deux fichiers pour sept jours. Il contient le verdict, les raisons génériques du blocage et des compteurs, sans résultats détaillés, chemins sources du scan, secrets, métadonnées de dépendances nominatives ni journaux bruts. Les valeurs des constats synthétiques ne sont pas reprises dans ces résumés. Aucun artefact GitHub n’a encore été publié.

### Résultats locaux F4.2 avant l’autorisation npm

| Contrôle | Résultat vérifié | Durée |
|---|---|---:|
| Installation npm | Réussie en checkout local dédié avec Node 24.24.0 et le cache npm hors ligne | 17 s |
| TypeScript et ESLint | Réussis | 4 s et 5 s |
| Jest et relais | 91 tests Jest en 12 suites, 66,92 % des lignes couvertes. 16 tests de relais réussis. | 15 s et 1 s |
| Gitleaks 8.30.1 | Aucune fuite signalée sur l’historique mobile sélectionné et sur les nouveaux fichiers contrôlés séparément | 1 s pour l’historique |
| Semgrep 1.190.0 | 49 fichiers, trois règles, zéro constat sur l’application. La fixture synthétique déclenche les trois règles. | 2 s pour l’application |
| Gate | 12 tests unitaires réussis. Le CLI passe avec les preuves locales et un SCA modéré synthétique. Il bloque sur une alerte élevée runtime, une critique et un rapport SAST malformé. Aucun détail synthétique n’est repris dans le résumé. | Moins d’une seconde pour les tests unitaires |
| YAML | `actionlint` 1.7.12 réussi sur le seul nouveau workflow | Moins d’une seconde |
| SCA courant | Non exécuté. Sans origine approuvée, l’exécution locale réelle bloque uniquement sur les deux rapports SCA absents. | Non mesurée |

Pour le SAST local, l’accès au socket Docker reste restreint. Le même Semgrep 1.190.0 a été exécuté dans un environnement Python isolé, avec les règles du workflow et les contrôles de télémétrie désactivés. Le conteneur épinglé et la publication des artefacts GitHub restent à vérifier sur le premier run autorisé. Les preuves synthétiques testent le comportement de la gate et ne mesurent pas les vulnérabilités du lockfile courant.

Le diff a confirmé que `ci-v2.yml`, `devops/security/security_gate.py`, `sonar-project.properties` et les workflows de déploiement sont inchangés. Ce premier contrôle local n’a déclenché ni accès Firebase, ni build APK, ni analyse MobSF, ni traitement IA. La finalisation ci-dessous consigne l’audit npm autorisé ensuite.

### Finalisation locale avec le registre npm officiel

| Contrôle | Preuve et résultat | Durée |
|---|---|---:|
| Confidentialité avant audit | Lockfile v3 avec intégrité pour les 1 416 entrées verrouillées, soit 1 014 tarballs distincts. Toutes les archives ont répondu anonymement sur le registre officiel. Cinq entrées synthétiques privées ou non conformes ont été rejetées localement. Gitleaks a contrôlé les deux manifestes sans signalement. | 8 s pour le contrôle réseau |
| SCA complet | Bulk Advisory HTTP 200. 22 modérées, zéro élevée ou critique. | 14 s |
| SCA avec `--omit=dev` | Bulk Advisory HTTP 200. 20 modérées, zéro élevée ou critique. | 1 s |
| Installation et analyses | `npm ci` réussi, TypeScript et ESLint réussis, zéro constat Gitleaks, zéro résultat Semgrep dans 49 fichiers. | 10 s pour npm, 6 s pour TypeScript, 4 s pour ESLint et 2 s pour Semgrep |
| Tests | 91 tests Jest, 16 tests de relais, 12 tests de gate. Couverture de 771 lignes sur 1 152. | 17 s pour Jest, 1 s pour les relais et 1 s pour la gate |
| Verdict | **PASS** de la Security Gate mobile avec les deux vrais rapports. `actionlint` 1.7.12 réussi. Artefacts locaux des rapports hors Git. | Moins d’une seconde pour actionlint |

La lecture directe d’`origin` a confirmé l’absence de `refs/heads/feature/mobile`. Le premier push créerait la branche. D’après le checkout à publier, il déclencherait **SecureTech Mobile Security** et la **CI V3 commune** par le filtre `feature/**`. La CI V3 pourrait lancer son staging Compose éphémère après ses propres contrôles. Son job de publication GHCR est limité à `refs/heads/develop`. Aucun job de déploiement n’est déclenché sur la branche mobile par les workflows versionnés de ce checkout. Une intégration externe hors dépôt reste en dehors de ce contrôle.

## F4.2 — Séparation des jobs et suivi SCA de fin décembre

La référence est le commit `8b82c04`, qui a réussi la première exécution distante. Le workflow réorganisé déclenche quatre producteurs indépendants sur `feature/mobile`. Chaque producteur dépose une preuve expurgée. La gate finale vérifie les statuts GitHub, les formats, les seuils et la concordance entre producteur, SHA, exécution et tentative. Un rapport manquant ou provenant d’une autre tentative bloque la gate. Pour rejouer une exécution, utiliser **Re-run all jobs** afin de produire les quatre preuves dans une même tentative. La CI commune et ses déclencheurs sont inchangés.

### Une alerte source et trois propagations

L’audit intégral recense **21 entrées modérées, 4 élevées et 0 critique**. Le graphe filtré par `--omit=dev` compte **21 modérées, 0 élevée et 0 critique**. Les quatre entrées élevées convergent vers un même avis sur `parse5`, **CVE-2026-133245**. Le risque est un déni de service dans le processus qui analyse du HTML. L’avis fixe la première version corrigée à **8.1.1**. La vérification du lockfile rattache les quatre paquets au seul graphe de développement mobile. [Advisory parse5](https://github.com/advisories/GHSA-wp8c-jm64-5g84)

| Paquet verrouillé | Origine et utilisation |
|---|---|
| `jest-environment-jsdom@30.5.2` | Transitive de la dépendance directe de développement `jest-expo@58.0.17`. Fournit l’environnement DOM des tests Web Expo. |
| `jsdom@26.1.0` | Transitive de l’environnement DOM, aussi référencée par `@jest/environment-jsdom-abstract`. Implémente le DOM simulé et utilise `parse5` pour analyser le HTML. |
| `@types/jsdom@21.1.7` | Transitive du même environnement Jest. Fournit les déclarations TypeScript et dépend aussi de `parse5`, ce qui propage l’alerte dans l’inventaire. |
| `parse5@7.3.0` | Version transitivement partagée par `jsdom` et `@types/jsdom`. Le constat source vise ce parseur. |

La configuration effective de Jest sélectionne `jest-expo/src/preset/nativeEnvironment.js`, fondé sur `jest-environment-node`. Aucun import de ces bibliothèques n’a été trouvé dans `app/`, `src/` ou `tests/`. Le risque résiduel concerne surtout un futur test Web qui chargerait JSDOM et analyserait du HTML non fiable. Ce scénario pourrait ralentir ou bloquer le job de test. Aucune entrée élevée n’atteint le graphe d’exécution mobile recensé.

### Compatibilité et décision

`jest-expo@58.0.18` entre dans la plage déclarée `~58.0.17`, mais son manifeste conserve `jest-environment-jsdom@^30.0.0`. La version publique résolue de cet environnement est `30.5.2`, qui fixe les plages `jsdom@^26.1.0` et `@types/jsdom@^21.1.7`. Ces deux versions réclament `parse5@^7` et ne peuvent donc pas recevoir `8.1.1` par une mise à jour compatible du lockfile. Les manifestes publics de `jsdom@27.1.0` et `@types/jsdom@30.0.0` montrent des chaînes capables d’accepter `parse5@8.1.1`. Ces versions sortent des plages déclarées par l’environnement Jest actuel. Attendre une chaîne compatible publiée par Jest/Expo, puis vérifier Node 24, le preset natif, Jest, la couverture et les deux audits. [Versions de Jest Expo](https://www.npmjs.com/package/jest-expo?activeTab=versions) · [Manifeste de l’environnement Jest](https://registry.npmjs.org/jest-environment-jsdom/30.5.2) · [Manifeste de jsdom](https://registry.npmjs.org/jsdom/27.1.0)

Le verdict reste **PASS** selon la politique existante. Les quatre entrées élevées du graphe complet restent visibles et à suivre par le responsable mobile, en particulier avant d’ajouter des tests DOM ou des fixtures HTML externes. Aucune mise à jour forcée, aucun changement de seuil et aucun changement des manifestes ou du lockfile n’accompagnent cette réorganisation.

Le traçage V8 du processus Jest n’a observé le chargement d’aucun des quatre paquets. Cette exécution instrumentée a toutefois rencontré deux délais d’attente dans la suite Compte. La gate a rendu **FAIL** et conservé les autres preuves valides. La recette standard sans ce traçage a ensuite rendu **PASS** avec **91 tests Jest**, **16 tests de relais**, **19 tests de gate**, zéro constat Gitleaks et Semgrep, et les résultats SCA ci-dessus. Aucun délai ni test n’a été modifié. La syntaxe du workflow a été vérifiée avec actionlint.

## F4.3 — Build Android, audit MobSF et verdict release

Les quatre contrôles initiaux démarrent en parallèle. La Mobile Security Gate collecte leurs preuves et décide si le build peut démarrer. Le job Android regroupe la compilation, la signature, la vérification et MobSF sur son runner. La Release Security Gate reçoit les deux résultats `needs` et les preuves correspondantes. Elle reste indépendante du workflow commun.

| Job GitHub Actions | Rôle pour la soutenance |
|---|---|
| Mobile — Qualité du code et tests | Installe les versions du lockfile, vérifie le code et teste l’application et les relais. |
| Gitleaks — Détection des secrets | Cherche dans l’historique du périmètre approuvé les valeurs qui ne devraient jamais apparaître dans Git. |
| Semgrep — SAST | Cherche les pratiques risquées dans les sources TypeScript, JavaScript et TSX. |
| npm audit — SCA | Compare séparément les dépendances complètes et le graphe filtré à la base d’avis npm. |
| Mobile Security Gate | Rassemble les quatre preuves et décide si les contrôles du code autorisent la compilation. |
| Android — Build, signature et audit MobSF | Compile, signe et vérifie l’APK d’audit, puis analyse exactement cet APK dans un conteneur isolé sur le même runner. Compare les résultats à F3 et publie les preuves expurgées. |
| Release Security Gate | Vérifie les deux résultats, la provenance et les empreintes. Recalcule la comparaison à F3 et rend le verdict. |

### Chaîne de compilation et d’analyse

- [Compilation](../scripts/ci/build-audit-apk.sh) sur Ubuntu 24.04, Node **24.24.0**, JDK **17** fourni par l’image, Expo **58.1.4**, React Native **0.88.2** et modèle Expo **58.0.40** vérifié par SHA-256. Réutilisation du wrapper **Gradle 9.4.1**, avec validation de l’empreinte de sa distribution. AGP **9.2.1**, plateforme de compilation **37.0**, Build-Tools **37.0.0**, NDK **27.1.12297006**, CMake **3.22.1**, SDK minimal **34** et cible **36**. Le runner journalise les versions de Java, de `sdkmanager` et de Docker. Les actions sont épinglées par SHA et le workflow dispose de `contents: read`. [Image Ubuntu 24.04](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md) · [Empreintes Gradle](https://gradle.org/release-checksums/)
- La préparation Expo part d’une archive Git de la révision et du lockfile du checkout. GitHub vérifie que le lockfile installé correspond à la révision. La préparation neutralise les variables `EXPO_PUBLIC_*` et le chargement des fichiers d’environnement. Le profil d’audit garde l’identifiant Android de F3 `com.securetech.audit.f3`, les architectures arm64 et x86_64 et une politique HTTPS qui fait confiance aux seules autorités du système. La vérification contrôle les permissions, les composants exportés, le bundle Hermes et les indices connus de laboratoire. Une chaîne de repli Expo Router vers `localhost:8081` peut rester dans le bundle. La politique Android interdit le HTTP en clair.
- La signature d’audit est créée pour chaque build. La clé PKCS#12 et son mot de passe sont privés au runner et supprimés après signature. La preuve contient uniquement l’empreinte du certificat public et celle de l’APK. Deux compilations peuvent produire des APK distincts. Le certificat temporaire implique qu’un APK CI ne pourra pas être installé comme mise à jour du profil d’audit portant un autre certificat. Cette signature vise l’analyse, avec un éventuel usage de distribution à décider séparément.
- [Lanceur MobSF](../scripts/ci/run-mobsf-audit.sh) avec l’image officielle **4.7.1** épinglée sur le même digest Linux amd64 que F3. Le lanceur réutilise l’image locale si elle correspond au digest épinglé et à Linux amd64. Un runner sans cette image la télécharge avant l’analyse. Si nécessaire, il installe aussi Poppler depuis les dépôts Ubuntu. Le conteneur fonctionne ensuite en `--network none`, sans port publié. L’APK et les rapports transitent par `docker exec` et l’API interne de MobSF. Les fonctions de recherche externe utilisées comme précaution F3 restent désactivées. Le PDF et le JSON proviennent de la même analyse. Chacun est vérifié contre le SHA-256 de l’APK. Le fichier APK et les rapports JSON/PDF bruts restent dans le répertoire privé jusqu’au nettoyage du runner.
- [Release Security Gate](../scripts/ci/release_gate.py) et [baseline F3 expurgée](../scripts/ci/mobsf-f3-baseline.json). La gate exige la réussite des jobs, les empreintes concordantes, les contrôles de l’APK effectués au build, les deux rapports analysés sur le runner Android, le SHA-256 du lockfile du checkout, la même révision, le même identifiant d’exécution et le même numéro de tentative. Les artefacts sont récupérés dans l’exécution courante par défaut. Le verdict de la gate mobile, dont le format historique inclut la révision, est téléchargé depuis ce run avec son nom spécifique à la tentative.

### Politique de publication et de revue

L’artefact Android ne contient que `build-evidence.json`, `scan-evidence.json` et `comparison.json`. Le verdict release est publié séparément en JSON et Markdown. Ces preuves sont conservées **sept jours**. L’APK, les clés et les rapports MobSF bruts restent sur le runner. Le mot de passe de la clé PKCS#12 est généré localement pour chaque signature et supprimé avec la clé dès la fin de cette étape. Le dernier nettoyage supprime aussi les fichiers intermédiaires, en cas d’échec comme de réussite. [Accès aux artefacts](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts) · [Rétention d’un artefact](https://docs.github.com/en/actions/tutorials/store-and-share-data)

La gate bloque les rapports absents ou incohérents, les échecs de build ou d’analyse, les alertes élevées du tableau de bord et les nouveaux constats ou aggravations. Cela inclut les alertes critiques ou élevées dans les sections détaillées, les hausses d’alertes moyennes, de traceurs ou de candidats secrets et une diminution de la couverture ELF mesurée en nombre de bibliothèques. Les risques résiduels inchangés de F3 sont visibles dans la comparaison, y compris les canaris natifs et les limites APKID/YARA. Les identifiants stables et les nombres d’occurrences permettent le tri, avec une revue des emplacements et du contexte lorsqu’un doute persiste. Une modification de la référence demande l’analyse humaine du constat, un motif de qualification ou d’acceptation, un responsable et une nouvelle preuve. Une meilleure note ou un meilleur score ne suffit pas à autoriser le passage.

### Runner GitHub et activation

Le job Android utilise `ubuntu-24.04` Linux x64. Pour le dépôt public, GitHub documente 4 vCPU, 16 Go de RAM et 14 Go de stockage SSD pour ce runner. Le plafond d’un job hébergé est de six heures. Le workflow donne 75 minutes au job Android et limite Gradle à deux workers. L’image fournit Java 17, les Android Command-line Tools et Docker. Le job installe les composants SDK et NDK épinglés et récupère Poppler si nécessaire. L’accès aux dépôts des dépendances et des outils est nécessaire pendant la préparation et la compilation. L’image MobSF épinglée est récupérée avant l’analyse et le conteneur d’analyse reste isolé du réseau. Aucun émulateur Android n’est nécessaire à cet audit statique. [Ressources des runners GitHub](https://docs.github.com/en/actions/reference/runners/github-hosted-runners#standard-github-hosted-runners-for-public-repositories) · [Limites GitHub Actions](https://docs.github.com/en/actions/reference/limits) · [Logiciels de l’image Ubuntu 24.04](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md)

Le projet natif et les dépendances occupent environ 3,7 Gio dans la recette locale. Avant MobSF, le workflow retire la copie du projet et les caches Gradle et npm dédiés à ce job. Il journalise l’espace disque avant la compilation et avant le scan. L’image MobSF amd64 de référence totalise environ 746 Mo de couches compressées. La marge disque et la durée sur un runner GitHub neuf restent à mesurer lors de la première exécution.

Le workflow est autosuffisant. Un push sur `feature/mobile` déclenche les contrôles, puis le job Android démarre si la Mobile Security Gate réussit. Cette condition remplace la variable `MOBILE_AUDIT_ENABLED`. Les paramètres GitHub Environments et le secret `MOBILE_AUDIT_TRANSFER_PASSPHRASE` sont inutiles avec cette architecture. Après autorisation du commit et du push, contrôler les sept jobs, le verdict, les empreintes et la liste des artefacts dans **Actions → SecureTech Mobile Security**. Utiliser **Re-run all jobs** pour produire toutes les preuves dans la même tentative.
