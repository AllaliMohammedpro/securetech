# SecureTech — Structure du dépôt

Le dépôt contient la structure partagée et le socle minimal nécessaire à la CI V1.

## Répartition recommandée
- Personne 1 : Authentification / utilisateurs
- Personne 2 : Produits / catégories
- Personne 3 : Panier / commandes / paiement / avis
- Personne 4 : Mobile
- Personne 5 : DevSecOps

## Socle V1

- `backend/pom.xml`, Maven Wrapper et sources Spring Boot : API minimale et test.
- `frontend/package.json`, `package-lock.json` et sources React : page et test.
- `.github/workflows/ci-v1.yml` : compilation et tests backend, puis frontend.
- `docs/pipeline-v1.md` : utilisation et validation de la CI.

Le numéro du membre responsable peut être adapté à l'organisation réelle de
l'équipe ; les dossiers restent répartis par responsabilité technique.

Les fichiers `pubspec.yaml`, `Dockerfile` et `docker-compose.yml` ne sont pas
créés à cette étape. La pipeline ne réalise ni analyse de sécurité ni déploiement.

Les `.gitkeep` permettent à Git de conserver les dossiers encore vides.
