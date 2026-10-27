# SecureTech — Structure du dépôt

Le dépôt contient la structure partagée, le socle applicatif et la pipeline V2.

## Répartition recommandée
- Personne 1 : Authentification / utilisateurs
- Personne 2 : Produits / catégories
- Personne 3 : Panier / commandes / paiement / avis
- Personne 4 : Mobile
- Personne 5 : DevSecOps

## Socle V1

- `backend/pom.xml`, Maven Wrapper et sources Spring Boot : API minimale et test.
- `frontend/package.json`, `package-lock.json` et sources React : page et test.
- `.github/workflows/ci-v2.yml` : compilation, tests et contrôles de sécurité.
- `devops/security/` : versions des outils, SonarQube temporaire et Security Gate.
- `sonar-project.properties` : périmètre de l'analyse Java et React.
- `docs/pipeline-v1.md` et `docs/pipeline-v2.md` : documentation des deux étapes.

Le numéro du membre responsable peut être adapté à l'organisation réelle de
l'équipe ; les dossiers restent répartis par responsabilité technique.

Les fichiers `pubspec.yaml`, `Dockerfile` et `docker-compose.yml` ne sont pas
créés à cette étape. Les analyses de sécurité du code sont intégrées en V2 ;
la conteneurisation et le déploiement restent réservés aux étapes suivantes.

Les `.gitkeep` permettent à Git de conserver les dossiers encore vides.
