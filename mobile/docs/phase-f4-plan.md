# SecureTech Mobile — Plan F4 DevSecOps

**Proposition pour revue avec ALLALI Mohammed.** Les preuves locales des phases F1 à F3 sont disponibles. Les nouveaux jobs, seuils et traitements IA proposés ici restent à valider et à exécuter.

## État de la pipeline commune

Le [workflow CI V3](../../.github/workflows/ci-v2.yml) est défini pour les pushes sur `feature/**`, `develop`, `develop-final`, les PR vers `develop` ou `main` et les lancements manuels. Les constats ci-dessous proviennent du workflow versionné. Son historique d’exécution et les règles de protection GitHub restent à vérifier avec ALLALI.

| Contrôle configuré | Périmètre constaté | Besoin mobile |
|---|---|---|
| Maven et React | Build et tests Spring sur Java 17. React web sur Node 24 avec `npm ci`, build et couverture. Rapports de tests publiés. | Ajouter TypeScript, ESLint et Jest pour le lockfile mobile. |
| Gitleaks 8.30.1 | Historique du dépôt avec remasquage des valeurs. Inclut les fichiers mobiles suivis. | Réutiliser le job. Scanner séparément les chaînes et ressources de l’APK ainsi que les preuves avant publication. |
| SonarQube 26.10 | Serveur temporaire, scanner 8.3.0.16463 et Quality Gate. Sources Java backend et React web. | Étendre le périmètre aux sources mobiles et importer la couverture Jest au moyen du même service. |
| OWASP Dependency-Check 13.0.0 | Maven et dépendances npm du frontend, blocage CVSS à partir de 9, rapports dédiés. | Ajouter le graphe npm de `mobile/` et l’inventaire Gradle release. |
| Security Gate | Agrège les résultats de cinq jobs communs. | Ajouter le résultat mobile requis au contrat de la gate. |
| Docker, Trivy 0.76.2 et smoke test | Scan critique des images web et backend, staging Compose éphémère, publication GHCR sur `develop`. | Construire et vérifier l’APK Android, puis proposer une recette dynamique isolée. |

[Périmètre SonarQube](../../sonar-project.properties) · [Versions des outils communs](../../devops/security/tools.json) · [Security Gate](../../devops/security/security_gate.py) · [Smoke test staging](../../devops/scripts/check-staging.sh)

## Les onze pratiques Tier 1

Les catégories suivent Prates et Pereira. Le sujet du professeur, pages 3 et 5 à 7 du PDF local `Projet-module-Sécurité-des-Apps.pdf`, demande une démonstration des onze pratiques au niveau du projet, avec automatisation quand elle est possible. Chaque preuve suit **Pratique → Outil → Intégration dans la pipeline → Détection → Résultat → Action corrective**. Un outil configuré établit le périmètre prévu. Une exécution avec résultat et artefact établit le contrôle effectué sur une révision donnée. [Étude de Prates et Pereira](https://link.springer.com/article/10.1007/s10207-024-00914-z)

| Pratique | Outil et intégration observés | Détection, résultat et action corrective à démontrer |
|---|---|---|
| SAST | SonarQube analyse le backend et le web. MobSF a analysé les APK localement en F3. | Étendre SonarQube au TypeScript mobile. Conserver la règle, la localisation, le tri humain et le résultat de la contre-vérification. |
| DAST | Smoke test du staging commun. Recette Android F3 sur l’application en cours d’exécution. Aucun job DAST mobile observé. | Automatiser une recette HTTPS sur Spring Boot et Firestore Emulator isolés, avec deux comptes fictifs. Consigner réussite ou échec des invariants de session, TLS et isolation. |
| Tests de sécurité automatisés | Tests Maven et web dans la CI. Jest mobile exécuté localement. | Faire remonter les tests de révocation, stockage, TLS et contrôles d’accès. Produire le résultat des assertions et les tests ajoutés pour chaque régression. |
| Scan de vulnérabilités | Dependency-Check, Gitleaks et Trivy configurés. MobSF et audit npm mobiles déjà exécutés localement. | Couvrir les dépendances npm et Android, puis analyser l’APK. Relier chaque avis ou alerte à son exposition, sa correction et sa vérification. |
| Surveillance continue | Les répertoires Prometheus et Grafana suivis contiennent des marqueurs. Aucune preuve locale de suivi continu pour le mobile. | Nommer un responsable. Faire un rescan périodique des composants et, si le staging le permet, produire des alertes agrégées sur les échecs de disponibilité, sans données personnelles. Vérifier le déclenchement et le traitement. |
| Intégration continue | Workflow commun sur push et PR. Aucun contrôle mobile automatisé dans la configuration observée. | Exécuter la CI mobile sur PR, enregistrer le SHA de la révision et vérifier les statuts réellement exigés sur la branche protégée. |
| Modélisation des menaces | Diagramme de flux et analyse STRIDE authentification/utilisateurs versionnés. | Ajouter les flux cookie natif, marqueur local, distribution Android et preuves IA. Lier chaque risque à un responsable et à un test. |
| Sécurité en amont | Tests, analyses et gate avant le job conteneurs. Gitleaks couvre déjà le dépôt. | Faire remonter les tests, le SAST et le SCA mobiles dès la PR. Montrer un échec contrôlé puis un passage après correction. |
| Collaboration | Backlog commun et validations locales documentées. | Consigner les accords mobile, backend et CI sur les contrôles, leur propriétaire, et toute acceptation de risque. |
| Déploiement continu | Publication des images GHCR et staging temporaire configurés. Aucun déploiement mobile continu démontré. | Sur une filière de recette approuvée, automatiser la mise à disposition interne après la gate et enregistrer la version installée. Une publication d’APK seule prouve la livraison. |
| Revue de code | Enregistrement des validations de Phase C à F3. Configuration distante des règles de revue non vérifiée. | Vérifier avec ALLALI les revues obligatoires et les propriétaires de fichiers sensibles. Conserver la référence de la PR et des approbations. |

[Modèle STRIDE](../../docs/threat-model/auth-users-stride.md) · [Flux du projet](../../docs/threat-model/data-flow-diagram.md) · [Rapport Phase F](phase-f.md)

## Architecture proposée

```mermaid
flowchart TD
    PR[Pull request] --> Mobile[Tests et SCA mobile]
    PR --> Commun[Jobs communs et SAST étendu]
    Mobile --> GatePR[Security Gate PR]
    Commun --> GatePR
    GatePR --> Ref[Révision approuvée sur branche protégée]
    Ref --> APK[APK audit signé et vérifié]
    APK --> MobSF[MobSF local et rapports]
    APK --> Recette[Variante laboratoire distincte et recette HTTPS]
    MobSF --> GateAudit[Verdict audit déterministe]
    Recette --> GateAudit
    GateAudit --> Preuves[Preuves expurgées]
    Preuves --> IA[Note IA facultative]
    IA --> Revue[Validation humaine]
```

### Profil PR

- `npm ci` depuis `mobile/package-lock.json`. Épingler le correctif Node 24 à la valeur convenue avec ALLALI. La référence locale est 24.24.0. Mettre en cache les téléchargements npm avec une clé liée à l’OS, à Node et au lockfile.
- Exécuter `npm run typecheck`, `npm run lint` et Jest en mode CI. Remonter la couverture LCOV et les résultats de tests des relais. Raccorder à SonarQube `mobile/src`, `mobile/app`, les scripts mobiles couverts et les tests associés. Vérifier l’indexation de fichiers TSX et l’application des règles par une exécution de référence avant d’exiger le statut.
- Pour le SCA npm, produire les rapports JSON de l’audit complet et de `npm audit --omit=dev` si l’équipe autorise le partage de métadonnées de dépendances avec le registre npm. Sinon, évaluer le scanner Trivy existant avec une base d’avis approuvée, localisée et datée, sur le lockfile mobile. Examiner séparément le graphe Gradle `releaseRuntimeClasspath` et les composants natifs du build d’audit. Confronter les graphes à l’artefact pour qualifier l’exposition. Les 22 entrées npm modérées historiques restent traçables dans le suivi.
- Garder le job Gitleaks commun. Exécuter la PR sans clé de signature, comptes de laboratoire ni accès aux rapports bruts. Exiger un nom de statut stable. Au démarrage, la CI mobile est requise pour les PR ciblées, ce qui évite un contrôle indéterminé par filtrage des chemins.

### Profil audit protégé

- Lancer manuellement sur la révision d’une branche protégée, avec un environnement GitHub `mobile-audit` approuvé. Vérifier le succès des contrôles du profil PR pour cette même révision. Fixer la distribution Ubuntu, le modèle Expo Android et son digest, le JDK 17, Gradle 9.4.1, `compileSdk` 37, les Build-Tools 37.0.0 et le NDK 27.1.12297006. Valider le `minSdk` académique 34, la cible 36 et la reproductibilité du processus par un build propre. Expo et React Native proviennent du lockfile.
- Compiler la release sans variables, CA, comptes ni relais de laboratoire. Utiliser une clé d’audit dédiée sous la garde de l’équipe, accessible uniquement au traitement approuvé de signature. Vérifier le manifeste fusionné, les permissions et exports, les sauvegardes, le débogage, le blocage HTTP, les ancres TLS, la signature, le bundle et le SHA-256. Le pinning reste à décider après validation du domaine définitif.
- Exécuter MobSF 4.7.1 selon les conditions F3, même image épinglée par digest et conteneur sans réseau durant l’analyse. Vérifier la correspondance entre l’APK signé et le hash retourné, ainsi que la présence et la validité des rapports JSON et PDF. Pour la recette dynamique, générer une **variante laboratoire** attribuée à la même révision, avec une origine HTTPS isolée, Spring Boot, Firestore Emulator et une boîte SMTP locale. Rejouer les assertions de rotation et logout, d’arrêt complet après logout hors ligne, d’isolation A/B, de refus HTTP ou TLS invalide et d’absence de données sensibles dans les logs. Indiquer sur chaque preuve la variante réellement testée.
- Épingler les actions tierces à leurs SHA complets, fixer les versions et sommes de contrôle des binaires et l’image MobSF par digest. Garder `contents: read` par défaut et réserver d’éventuelles permissions supplémentaires à un job avec besoin démontré. Utiliser `pull_request` pour le code proposé. Réserver les runners d’audit et les environnements protégés aux révisions de confiance. [Utilisation sécurisée de GitHub Actions](https://docs.github.com/en/actions/reference/security/secure-use)

### Critères de la gate et publication

| Décision proposée | Critère |
|---|---|
| Bloquer une PR | Test requis en échec ou absent, secret détecté, Quality Gate en échec, vulnérabilité SCA haute ou critique sans décision humaine applicable. Tester aussi rapports invalides, annulations et statuts manquants. |
| Bloquer le profil audit | Échec d’un contrôle PR pour le même SHA, écart de signature ou de manifeste, trace de laboratoire, échec d’un test dynamique exigé, APK ou rapport absent/invalide, ou nouveau constat élevé non qualifié. Un échec d’outil reste visible et bloque son profil. |
| Suivre les alertes existantes | Comparer par règle et composant, avec sévérité et emplacement. Le score MobSF sert au suivi. Toute dérogation nécessite motif, périmètre, responsable, échéance et approbation d’un mainteneur. Une nouvelle alerte moyenne déclenche un tri avec preuve. |
| Publier la preuve | Joindre révision, version de l’outil, durée, détection, verdict, action et SHA-256 de l’artefact. Publier seulement le résumé expurgé et les rapports dont les champs ont été approuvés. Conserver les JSON/PDF bruts et les APK dans l’espace privé approuvé de l’équipe, avec droits limités et durée de rétention convenue. |

Avant d’activer les statuts obligatoires, vérifier les scénarios de gate sur des résultats synthétiques. Ensuite, mesurer la durée des jobs sur cache froid et chaud. Conserver un exemple d’échec et sa contre-vérification réussie. Les rapports de la CI doivent permettre d’associer le résultat à la version réellement exécutée.

## IA d’assistance à la revue

1. **Préparer les entrées.** Un traitement déterministe construit une liste validée à partir des résultats d’outils. Il autorise les identifiants de règles et d’avis, les composants, versions, niveaux, catégories et références internes de preuves. Exclure les commentaires, descriptions libres, extraits de code, HTML, logs, URL, données personnelles et chaînes candidates Gitleaks. Limiter longueur, type et valeurs des champs. Préférer un modèle local isolé, avec version identifiée et sans accès aux outils ni au réseau. Tout service externe exige l’accord de l’équipe sur les données et leur destination.
2. **Produire une note consultative.** Pour un identifiant connu, demander une explication, une estimation de l’exposition, une priorité suggérée, une correction et une preuve à vérifier. Par exemple, à partir de `android_md5` dans Expo Asset, distinguer une clé de cache d’un mécanisme d’authenticité. Le relecteur valide l’exposition sur le code réellement embarqué avant de retenir la recommandation. Le modèle ne peut appeler d’outil, modifier un fichier ou seuil, approuver une dérogation ni écrire le statut de gate.
3. **Vérifier les sorties.** Valider un schéma JSON fixe, rejeter les identifiants inventés et afficher le texte comme contenu inerte. En cas de délai dépassé, de résultat invalide ou d’incertitude, marquer la note indisponible et revenir à la revue humaine. Traiter les rapports comme des entrées non fiables. Tester sur données synthétiques l’injection de consignes dans les champs, une valeur sensible factice, un identifiant inconnu, une réponse malformée et une panne du modèle. Comparer le verdict de la gate avec et sans note IA.
4. **Tracer la décision humaine.** Conserver la version du modèle, l’empreinte de l’entrée expurgée, le résultat du validateur et la décision motivée du relecteur. Relier les corrections retenues aux tests et à la revue de PR. Le prototype et ses tests d’acceptation restent à exécuter avant toute déclaration d’intégration opérationnelle. [OWASP LLM01 — Prompt Injection](https://genai.owasp.org/llmrisk/llm01-prompt-injection/)

## Fichiers et décisions à revoir avec ALLALI

| Fichier ou périmètre proposé | Accord attendu |
|---|---|
| `.github/workflows/mobile-ci.yml` | Workflow mobile réutilisable appelé par la CI commune. Déclencheurs, nom du résultat requis et budget de durée. |
| `.github/workflows/ci-v2.yml`, `devops/security/security_gate.py` et `sonar-project.properties` | ALLALI valide l’appel du workflow, la liste des jobs requis et l’ajout du périmètre mobile Sonar. Rejouer les tests de la gate commune. |
| `.github/workflows/mobile-audit.yml` et `mobile/scripts/ci/` | Valider le runner de confiance, l’environnement protégé, l’identifiant Android, la clé d’audit, MobSF local, la filière SCA native et le stockage des preuves. |
| `docs/threat-model/` et `mobile/docs/` | Valider le périmètre STRIDE mobile, les priorités et les propriétaires des risques, la recette DAST et la stratégie de surveillance et de distribution interne. |
| Traitement IA et dépôt des rapports | Valider l’hébergement, les champs autorisés, le relecteur responsable et la durée de rétention. |

Ordre proposé après accord. D’abord les contrôles PR et le périmètre Sonar, puis le build protégé, MobSF et la validation dynamique. Introduire enfin la note IA après avoir montré le rejet et le passage attendus de la gate sans IA.
