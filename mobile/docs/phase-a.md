# Phase A · Périmètre et contrôles

Référence backend `origin/develop-final` à `22f6159`. Surface mobile effective : une origine configurée, un GET de statut et trois états d’interface.

| Pratique | Outil / intégration proposée | Détection et preuve à conserver |
|---|---|---|
| Installation reproductible (M2) | Node 24, `npm ci`, vérification SDK Expo | Lockfile, sortie npm et résultat de la vérification des versions. Les rapports npm et Gradle seront traités dans la CI mobile avec ALLALI. |
| Validation et autorisation (M3, M4) | Tests du Fetch et du relais | Vérifier le contrat du JSON, les erreurs réseau, la liste des méthodes, les routes et l’adresse cliente. Les autorisations métier resteront côté Spring Boot. |
| Transport et configuration (M5, M8) | Tests de la validation d’origine, écoute du relais sur une seule IPv4 | HTTP privé en développement, HTTPS exigé en release. Le statut local ne nécessite ni envoi de token ni accès à Firestore. |
| Credentials, données et journaux (M1, M6, M9, M10) | Inspection du bundle et du code, Gitleaks dans la CI commune | La phase utilise uniquement une URL publique et aucun stockage de données de session. Détails d’erreur et données serveur filtrés. |
| Binaire (M7) | Future build Android signée, rapport de compilation et analyse statique MobSF | Planifié avec ALLALI. Expo Go et l’export Metro valident le bundle JavaScript. La preuve APK viendra du build natif. |

[OWASP Mobile Top 10](https://owasp.org/www-project-mobile-top-10/) · [MASVS](https://mas.owasp.org/MASVS/) · [MASTG](https://mas.owasp.org/MASTG/)

## Contrat à valider avant l’authentification

Spring émet un JWT d’accès et transmet le refresh par cookie HttpOnly. Le fallback `X-Refresh-Token` sert à lire le refresh sur `/api/auth/refresh`. Le logout utilise le cookie, comme l’émission du nouveau refresh. La compatibilité de la rotation et du logout doit être vérifiée sur iOS et Android avant l’implémentation. L’écart `emailVerified` entre login, refresh et profil et l’erreur 500 de `/v3/api-docs` restent des points de coordination backend. Les phases métier feront l’objet de contrôles dédiés.

## Intégration avec la CI commune

À convenir avec ALLALI. Proposer un job mobile pour `npm ci`, `npm run typecheck`, `npm run lint` et `npm test`, puis un contrôle SAST ciblant les sources TypeScript. Gitleaks couvre l’historique Git, alors que le périmètre Sonar du dépôt couvre actuellement backend et web. Gradle, la compilation APK, les analyses SCA et MobSF et les rapports de la Security Gate feront l’objet d’une intégration dédiée. Conserver les sorties de tests, la date, les versions et le commit comme preuves. Aucun workflow n’est modifié dans cette phase.


## Vérifications du 18 décembre 2026

| Contrôle | Résultat |
|---|---|
| Installation depuis le lockfile | `npm ci` réussi dans un répertoire propre avec Node 24.24.0, en utilisant le cache npm. |
| Alignement Expo | `npx expo install --check` réussi. Expo 58.1.4, React Native 0.88.2 et React 19.3.0. |
| TypeScript et ESLint | `npm run typecheck` et `npm run lint` réussis. |
| Tests Expo | 22 tests Jest passent dans 3 suites, incluant l’origine, les erreurs HTTP/réseau, le délai maximal et la relance depuis l’écran. |
| Tests réseau du relais | 7 tests passent. En complément, le relais temporaire de boucle locale a interrogé le vrai backend et rendu `200`, refusé les routes et paramètres testés avec `404`, et les autres méthodes avec `405`. Le relais Wi-Fi a refusé une requête provenant d’Ubuntu avec `403`. |
| Export natif | Bundles JavaScript iOS et Android générés. Metro sert un manifeste iOS Expo SDK 58. |
| SCA npm | Une alerte critique initiale a disparu après retrait de la dépendance facultative React Server Components. Le nouvel audit signale 22 entrées modérées, rattachées à `glob` et `minimatch`, 0 élevée et 0 critique. L’audit reste non nul et les entrées modérées sont à suivre avec les versions compatibles du SDK. |
| iPhone physique | Validé dans Expo Go. Après la mise à jour de l’adresse d’Ubuntu dans le bundle et de l’adresse de l’iPhone dans la liste d’accès du relais, l’utilisateur a confirmé l’affichage de « Connecté à SecureTech ». |

Expo SDK 58 utilise ici la configuration ESLint recommandée par Expo avec ESLint 9, que npm signale comme obsolète. La migration se fera avec des plugins dont les plages de compatibilité couvrent le nouvel ESLint. Le build APK et les preuves MobSF restent planifiés.

## Contrôle avant la phase B

Le 18 décembre 2026, sur `feature/mobile` à partir de `22f6159`, TypeScript et ESLint ont de nouveau terminé avec succès. Les 22 tests Jest et les 7 tests du relais passent. Spring Boot répond avec HTTP 200 à `GET /api/status` et les exports Metro iOS et Android ont été régénérés.

| Preuve SCA | Résultat |
|---|---|
| [Audit initial](preuves/phase-a/audit-avant.json) | 26 entrées modérées et une critique dans `react-server-dom-webpack`, un paquet facultatif de React Server Components. [Avis GitHub](https://github.com/advisories/GHSA-xqc2-xf4c-x3h3) |
| [Audit après correction](preuves/phase-a/audit-apres.json) | Le paquet facultatif a été retiré. Le nouvel audit compte 22 entrées modérées et zéro entrée élevée ou critique. Le contrôle complet rejoué avant la phase B donne les mêmes comptes. |
| [Audit avec `--omit=dev`](preuves/phase-a/audit-omit-dev.json) | 20 entrées modérées et zéro élevée ou critique. Ce périmètre npm inclut des outils apportés par des dépendances comme Expo. |

Les alertes restantes remontent à `glob` et `minimatch`, utilisés par les outils Node de recherche de fichiers. Les risques concernent la disponibilité et la précision du parcours de fichiers côté outillage, selon les appels et leurs entrées. Exemples de chaînes constatées avec `npm explain` : `jest-runtime → glob` et `expo → @expo/fingerprint → minimatch`. La consultation native de SecureTech ne transmet aucun motif de recherche produit à ces outils. [Avis glob](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) · [Avis minimatch](https://github.com/advisories/GHSA-g3hv-75wg-m249)

Pour vérifier la présence éventuelle dans le bundle, j’ai régénéré les deux exports avec `--source-maps external` et inspecté leurs listes de sources. Parmi les 1 117 sources Android et les 1 125 sources iOS, aucune entrée ne correspond à `glob`, `minimatch`, `@expo/fingerprint`, `jest-runtime`, `jest-expo` ou `react-server-dom-webpack`. Ce contrôle porte sur les bundles exportés de cette phase. Les outils de build et de test restent dans le périmètre SCA et doivent rester suivis avec les versions compatibles d’Expo et de Jest. Le lockfile est conservé, et l’audit reste visible.
