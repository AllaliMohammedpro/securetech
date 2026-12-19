# SecureTech Mobile · Rapport de phase B

Contrôles réalisés le 18 décembre 2026 sur `feature/mobile`. Le commit local de référence pour la phase A est `540a1d7`. Gitleaks 8.30.1 a analysé l’index avant ce commit et a trouvé zéro fuite. La revue de l’index a confirmé la présence du seul gabarit d’environnement mobile et l’exclusion des fichiers `.env` locaux.

## Fonctionnalités

L’application propose trois onglets natifs, **Accueil**, **Catalogue** et **Catégories**. L’accueil reprend le logo typographique, l’identité noir, blanc, gris et rouge et le visuel d’électronique du projet. La grille affiche images, marque, prix en MAD, note et rupture de stock selon les données de l’API. Le catalogue gère la recherche par préfixe, les filtres par catégorie, marque et prix, le rafraîchissement et le chargement par curseur. La fiche affiche description, stock et avis publics avec leurs propres états de chargement et d’erreur. La route de diagnostic `/diagnostic` est réservée au développement.

| Endpoint Spring Boot | Contrat utilisé |
|---|---|
| `GET /api/status` | Vérification de la phase A. |
| `GET /api/products` | `q`, `category`, `brand`, `minPrice`, `maxPrice`, `limit`, `cursor`. Résultat `products`, `nextCursor`, `hasMore`, `count`. |
| `GET /api/categories` | Tableau d’objets `id`, `name`. |
| `GET /api/products/brands` | Tableau de marques. |
| `GET /api/products/{id}` | Fiche produit publique identifiée par UUID. |
| `GET /api/reviews/{id}` | Statistiques et jusqu’à 100 avis publics pour l’UUID du produit. |

Le client garde l’ordre renvoyé par Spring, dont le contrat de recherche ne prévoit pas de paramètre `sort`. Il accepte une page vide si un curseur annonce une suite. Il déduplique les produits, interrompt les requêtes obsolètes et bloque tout curseur déjà vu dans la même recherche. Le bouton **Charger plus** déclenche une page à la fois. Un changement de filtres repart à la première page.

## Architecture et contrôles de sécurité

Expo Router gère les onglets et la fiche. Les écrans utilisent le client REST typé dans `src/features/catalog/` et le transport Fetch commun avec la phase A. Les requêtes vont au relais local côté développement et nécessitent une origine HTTPS en release. L’authentification et les opérations d’achat restent pour les phases suivantes.

Sur le réseau de développement, le relais écoute sur une IPv4 privée d’Ubuntu. Il accepte une seule IPv4 cliente configurée et reconstruit les chemins et paramètres validés vers `127.0.0.1:8080`, son unique origine amont. Spring et Firestore restent en boucle locale. Pour chaque requête, le relais vérifie la méthode GET, le chemin exact ou l’UUID, les clés de query sans doublon, les bornes et l’absence de corps. La réponse amont est limitée à 1 Mio et le délai à 3,5 secondes. Le relais génère ses propres en-têtes et masque les erreurs amont. [Procédure et filtrage du relais](relais-local.md)

Les images passent par un Fetch direct vers `https://images.unsplash.com`. La validation compare l’origine et refuse identifiants, fragments, caractères de contrôle et port non standard. Le chargeur demande des formats raster, bloque les redirections, vérifie l’URL de la réponse et borne la taille reçue à 1 Mio. Il remet des octets locaux au composant Image, avec un cache en mémoire borné et un visuel de remplacement en cas d’échec. Ce traitement évite un second chargement réseau depuis le composant natif. Les URL approuvées ne reçoivent aucun en-tête d’authentification.

| Pratique et risque | Outil et intégration | Détection, résultat et action corrective |
|---|---|---|
| Limiter les accès et valider les données, M3 et M4 | `node:test` pour le relais, Jest pour le client et les écrans, contrôles à proposer à la CI mobile | Les tests rejettent les routes privées, méthodes d’écriture, corps et paramètres incorrects. Les tests du client rejettent les formes JSON invalides et les curseurs répétés. Conserver la liste explicite avant toute extension. |
| Communications et configuration, M5 et M8 | Tests de l’origine, du relais et des images | HTTPS obligatoire en release. Les tests d’image refusent une autre origine, les redirections, le SVG et les réponses trop grandes. Le HTTP reste associé au réseau privé de test et aux lectures du catalogue. |
| Confidentialité et identifiants, M1, M6 et M9 | Gitleaks et vérification du bundle | Zéro fuite détectée dans le périmètre analysé. L’origine API de développement est ignorée dans Git et les messages d’erreur sont prédéfinis. Les réponses d’avis utilisées sont celles du DTO public. |
| Chaîne d’approvisionnement, M2 | `npm audit`, lockfile, `npx expo install --check` | 22 entrées modérées, zéro élevée et zéro critique. Les alertes `glob` et `minimatch` restent liées à l’outillage analysé en phase A. Le lockfile a été conservé et les mises à jour compatibles restent à suivre avec ALLALI. |
| Distribution et intégrité, M7 et M10 | Export Metro iOS et Android, futurs contrôles natifs | Les deux bundles sont générés. La compilation native de l’APK et les preuves MobSF restent à intégrer. Les communications utilisent TLS en release via les mécanismes de la plateforme. |

[OWASP Mobile Top 10](https://owasp.org/www-project-mobile-top-10/) · [MASVS](https://mas.owasp.org/MASVS/) · [MASTG](https://mas.owasp.org/MASTG/)

## Résultats reproductibles

| Contrôle | Résultat effectif |
|---|---|
| `npm run typecheck`, `npm run lint` | Réussis. |
| `npm test` | 51 tests passent dans 6 suites, dont les 22 de la phase A. Les nouvelles suites couvrent les écrans, les erreurs, les filtres, les images et la pagination. |
| `npm run test:relay` | 10 tests passent, y compris les cas de non-régression du statut. |
| Client TypeScript et Spring réel via un relais temporaire local | 65 produits distincts en 6 pages, 12 catégories, 9 marques, 2 résultats sur une recherche filtrée, 2 avis sur la fiche testée. Les 65 URL d’image satisfont la validation locale d’origine. |
| Protections sur le relais relié au vrai backend | Les lectures nécessaires répondent `200`. Les routes privées testées répondent `404`, un paramètre hors bornes `400` et une méthode POST `405`. |
| `npx expo install --check` | Dépendances alignées sur le SDK. |
| `npm audit --json` | 22 modérées, zéro élevée ou critique. Exit npm `1`, cohérent avec les alertes modérées restantes. [Audit brut](preuves/phase-b/audit-npm.json) · [Analyse de phase A et historique de correction](phase-a.md) |
| Secret scanning des sources mobiles et de l’index de phase A | Gitleaks 8.30.1, zéro fuite détectée. La sélection de fichiers respecte les exclusions Git. |
| Export Metro et serveur Expo | Bundles iOS et Android exportés. Metro sur le Wi-Fi a servi le bundle iOS phase B avec HTTP `200` et l’origine du relais attendue. |

[Preuves du client REST et des tests](preuves/phase-b/controles-locaux.txt)

## Validation sur iPhone

Dans Expo Go, vérifier l’accueil, puis **Catalogue** et **Charger plus**. Sélectionner une catégorie, chercher un produit par le début de son nom, appliquer un filtre de marque et tester la réinitialisation. Ouvrir une fiche et contrôler le prix, l’image et les avis. Essayer enfin le rafraîchissement du catalogue et le lien **Diagnostic de connexion** en bas de l’accueil.

Le 19 décembre 2026, l’utilisateur a confirmé la validation fonctionnelle et visuelle sur son iPhone avec Expo Go. Le parcours vérifié couvre l’accueil, le catalogue, les catégories, les images, la recherche, les filtres, la pagination, les fiches produit, les avis et la navigation.

Avant clôture, TypeScript, ESLint et les 10 tests du relais ont repassé. Un test d’accueil Jest a dépassé le délai de cinq secondes au premier essai. Le second passage, sans modification du code ni des délais, a réussi les 51 tests. Gitleaks 8.30.1 a contrôlé les fichiers mobiles candidats et signalé zéro fuite. Les fichiers `.env` locaux sont ignorés par Git.
