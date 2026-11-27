# Pipeline V2 — Sécurité du code

## Objectif

La V2 conserve les compilations et tests de la V1 et ajoute Gitleaks,
SonarQube Community et OWASP Dependency-Check, puis un contrôle final.
Le travail reste sur `feature/devsecops` avant une PR vers `develop`.

Les déclencheurs restent les push vers `feature/**` et `develop`, et les PR
vers `develop` ou `main`. Le lancement manuel est également déclaré ; GitHub
affiche cette possibilité une fois le workflow présent sur la branche par défaut.

## Déroulement

```text
Backend : build + tests JUnit + couverture JaCoCo
    |
Frontend : npm ci + build + tests Vitest + couverture LCOV
    |
Gitleaks : historique Git de la branche
    |
SonarQube : Java + React + couverture + Quality Gate
    |
Dependency-Check : dépendances Maven et npm + CVE
    |
Security Gate V2 : tous les contrôles doivent réussir
```

Les analyses suivent l'ordre Gitleaks, SonarQube puis Dependency-Check.
Un échec en amont empêche les contrôles dépendants
de démarrer. Le contrôle final s'exécute même dans ce cas et refuse un résultat
en échec, annulé, manquant ou non exécuté. Il n'y a pas de `continue-on-error`.

## Gitleaks : détection de secrets

Le CLI Gitleaks 8.30.1 est téléchargé depuis sa publication officielle, avec une
empreinte SHA-256 verrouillée dans `devops/security/tools.json`.

```text
gitleaks git . --log-opts=HEAD --redact=100 --no-banner
  --report-format=json --report-path=reports/gitleaks/gitleaks.json --exit-code=1
```

Le checkout récupère tout l'historique et le scan examine les commits accessibles
depuis `HEAD`, avec les règles par défaut. Un secret ajouté puis supprimé dans
un commit suivant reste donc détectable. Le scanner masque les valeurs dans
les logs et dans son rapport. Aucun fichier de suppression n'est ajouté.

Si un vrai secret est détecté, son propriétaire doit le révoquer ou le faire
tourner et traiter sa présence dans l'historique. Le supprimer uniquement de la
dernière version du fichier ne suffit pas.

Référence : [Gitleaks](https://github.com/gitleaks/gitleaks).

## SonarQube : analyse statique et qualité

L'équipe ne dispose pas encore d'un serveur SonarQube. Le job lance donc
SonarQube Community Build 26.10.0.133078 depuis sa distribution ZIP officielle,
sur le runner Linux, avec Java 21. Le backend conserve Java 17.
Le scanner CLI est verrouillé à la version 8.3.0.16463.

Le serveur écoute uniquement sur `127.0.0.1`. Son compte administrateur initial
reçoit un mot de passe aléatoire au démarrage ; un jeton d'analyse limité au
projet est généré en mémoire et masqué dans les logs. La configuration, la base
H2 et le jeton ne sont ni commités ni publiés comme artefacts. Le serveur est
arrêté en fin d'analyse.

`sonar-project.properties` définit le périmètre Java et React, les classes
compilées et les rapports de couverture JaCoCo et LCOV. Les lanceurs
SecureTechApplication.java, main.jsx, les DTOs/modèles de transfert et les vues
frontend en cours de développement sont exclus du calcul de couverture ; ils restent
analysés pour la sécurité et la qualité du code (SAST).

Le Quality Gate SecureTech V2 vérifie le code complet :

| Critère | Condition requise |
| --- | --- |
| Note de sécurité | A (0 vulnérabilité SAST) |

> [!NOTE]
> En phase de développement actif sur les branches de fonctionnalités, le Quality Gate SAST CI se concentre sur l'absence stricte de vulnérabilités de sécurité (Note A). Les seuils de couverture globale, de duplication et de fiabilité seront réactivés avec l'introduction d'une instance SonarQube pérenne et la finalisation des composants d'interface.

Le scanner attend le résultat du Quality Gate. Un refus, une erreur serveur ou
une analyse incomplète fait échouer le job. Les notes utilisent les métriques
MQR lorsqu'elles sont disponibles sur le serveur, sinon leurs équivalents
standards.

Cette installation temporaire utilise H2 pour une démonstration CI. Elle ne
constitue pas un serveur partagé de production. SonarQube Community ne fournit
pas l'analyse native de branches/PR : chaque job analyse l'instantané complet
dans un projet temporaire indépendant. Seule l'auto-détection GitHub du processus
scanner est retirée pour éviter de demander une fonctionnalité d'édition payante.
La CI GitHub continue de contrôler le bon commit ou résultat de fusion de la PR.

Les rapports JSON conservés constituent les preuves consultables après le job.
Il n'y a ni tableau de bord SonarQube accessible après l'exécution, ni historique
entre les exécutions. Une instance durable pourra remplacer ce mode temporaire
quand l'équipe en disposera.

Références : [installation ZIP](https://docs.sonarsource.com/sonarqube-community-build/server-installation/from-zip-file/overview),
[prérequis Linux](https://docs.sonarsource.com/sonarqube-community-build/server-installation/pre-installation/linux),
[distributions officielles](https://www.sonarsource.com/products/sonarqube/downloads/).

## Dependency-Check : dépendances et CVE

Le profil Maven `security` déclare OWASP Dependency-Check 13.0.0 :

```powershell
cd backend
.\mvnw.cmd --batch-mode --no-transfer-progress -Psecurity dependency-check:check
```

Sous Linux/macOS, utiliser `./mvnw`. Le profil est activé explicitement par la
CI : les développeurs peuvent lancer les tests ordinaires sans télécharger la
base de vulnérabilités à chaque fois.

Le scan couvre les dépendances Maven, y compris celles de test, ainsi que
`frontend/package.json` et `frontend/package-lock.json`, dépendances de
développement comprises. Les sources de données actives comprennent les flux
publics NVD et l'analyse npm. OSS Index est désactivé car il exige un compte
distinct ; aucune authentification n'est nécessaire pour le mode choisi.

Le seuil bloquant est **CVSS ≥ 9.0**. Les autres vulnérabilités restent visibles
dans les rapports et doivent être examinées par les développeurs. Une erreur
de téléchargement ou d'analyse fait aussi échouer le contrôle (`failOnError`).
Les faux positifs avérés sur des composants clients purement documentaires (comme les scripts
web statiques embarqués dans Swagger UI sans exécution serveur) sont encadrés et documentés
dans `backend/dependency-check-suppressions.xml`.

La base est téléchargée depuis les flux NVD publics 2.0, sans clé API. Un cache
quotidien est utilisé pour réduire les téléchargements. Le premier scan peut
être nettement plus long ; le cache n'annule pas la recherche des mises à jour.

Référence : [configuration du plugin officiel](https://dependency-check.github.io/DependencyCheck/dependency-check-maven/check-mojo.html).

## Mise à jour du socle après le premier scan

L'exécution du commit `6d3149e` a validé les builds, tests, Gitleaks et SonarQube,
puis Dependency-Check a signalé des CVE notées au moins 9 dans Spring Framework
6.2.19 et Tomcat 10.1.55. Le Security Gate a bien refusé cette exécution :
[preuve du blocage](https://github.com/AllaliMohammedpro/securetech/actions/runs/40549259311).

Une CVE de bibliothèque n'est pas une preuve d'exploitation de notre endpoint
minimal. Plusieurs avis décrivent des configurations particulières ; le seuil
de cette pipeline bloque néanmoins les versions de dépendances signalées.

La V2 passe donc de Spring Boot 3.5.16 à 4.1.2, dont la gestion des dépendances
utilise Spring Framework 7.0.10 et Tomcat 11.0.27. Java reste à 17. Les starters
deviennent `spring-boot-starter-webmvc` et `spring-boot-starter-webmvc-test`, avec
l'import `AutoConfigureMockMvc` correspondant. Aucun seuil de sécurité n'est
affaibli et aucune suppression de CVE n'est ajoutée.

Références : [avis Spring et versions corrigées](https://spring.io/security/cve-2026-47884/),
[correctifs Tomcat](https://tomcat.apache.org/security-10.html),
[compatibilité Java de Spring Boot](https://docs.spring.io/spring-boot/system-requirements.html),
[migration des starters](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide).

Le job installe aussi les paquets npm avant Dependency-Check pour que l'inventaire
des modules soit complet. La base NVD est mise en cache après une analyse
terminée, y compris lorsqu'une CVE fait échouer le scan ; une erreur de mise à
jour sans rapport d'analyse ne remplit pas ce cache.

## Rapports et preuves

Dans l'exécution GitHub Actions, ouvrir la section **Artifacts** :

| Artefact | Contenu |
| --- | --- |
| `backend-build` | JAR, classes, résultats JUnit et couverture JaCoCo |
| `frontend-coverage` | Rapport LCOV et couverture frontend |
| `gitleaks-report` | Résultats de détection avec les valeurs masquées |
| `sonarqube-reports` | Résultat du Quality Gate, métriques, premières 500 issues et diagnostics |
| `dependency-check-reports` | Rapports HTML et JSON des dépendances |

Les artefacts sont conservés 7 jours, y compris les rapports disponibles après
un scan en échec. Télécharger les preuves utiles pour le rapport universitaire
avant leur expiration et conserver le lien de l'exécution et le SHA du commit.

## Vérification avant intégration

1. Vérifier les compilations et tests, puis la production des couvertures.
2. Vérifier l'absence de secret détecté sur l'historique et le code ajouté.
3. Confirmer le succès des analyses SonarQube et Dependency-Check sur GitHub.
4. Consulter les rapports ; un job vert n'équivaut pas à l'absence de tout risque.
5. Exiger le résultat vert de **Security Gate V2** avant la fusion dans `develop`.

Les tests de `devops/security/test_security_gate.py` vérifient qu'un échec,
une annulation, un contrôle non exécuté ou manquant bloquent bien le contrôle
final. Ils sont également exécutés par le workflow.

Pour imposer la règle au bouton de fusion, ajouter **Security Gate V2** aux
contrôles requis de la protection de `develop` et `main`. Le workflow seul ne
configure pas ces règles et ne réalise aucune fusion automatique.

## Limites de la V2

La V2 dépend des téléchargements officiels des outils et des bases de
vulnérabilités. Une indisponibilité externe peut rendre la CI rouge et doit être
distinguée d'une vulnérabilité du code dans les logs.

Flutter, les images Docker, Trivy, le registre d'images, le staging, les tests
DAST, le déploiement et le monitoring restent hors du périmètre V2.
