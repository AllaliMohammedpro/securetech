# Phase C · Rapport des corrections backend

Ce premier lot porte sur la rotation des jetons de renouvellement et figure dans le commit backend local `9ba6512` sur `feature/mobile`. Il s’appuie sur les commits mobiles A `540a1d7` et B `db19644`. Les vérifications utilisent des comptes fictifs sur un émulateur Firestore dédié en boucle locale. Le projet Firebase Cloud et la pipeline sont hors du périmètre d’exécution.

## Rotation et révocation

| Pratique de sécurité | Outil | Détection | Résultat avant correction | Action corrective | Vérification |
|---|---|---|---|---|---|
| Consommation unique du jeton de renouvellement | Spring MockMvc et Firestore Emulator | Test du renouvellement suivi d’un contrôle du jeton remplacé | Ancien jeton accepté avec `200` au lieu de `401`. Documents avec `revoked=false` et `isRevoked=true`. | Champ persistant `revoked` partagé pour le mapping et les écritures. Un ancien `isRevoked=true` reste pris en compte. | `rotationPersistsCanonicalRevocation`, `consumedRefreshIsRejected`, `legacyRevocationIsPreserved` |
| Rotation atomique et révocation de la famille | JUnit et Firestore Emulator | Deux demandes de renouvellement démarrées ensemble | Unicité du successeur non démontrée avant la correction. | Relire le parent dans la transaction, vérifier sa validité et créer le successeur dans la même opération. En cas de réutilisation, attendre la révocation en dehors du callback de rotation. | `concurrentRefreshCreatesOneSuccessor`, `expiredParentCannotRotateFromStaleRead`, `familyAndUserRevocationPersist` |
| Arrêt de l’émission en cas de panne | MockMvc, Mockito et Firestore Emulator | Injecter un échec de transaction et contrôler la réponse et la base | Le code comportait un repli mémoire après un échec Firestore. | Renvoyer `503` pour un échec Firestore, sans session de remplacement. Conserver le client pointé sur l’émulateur quand celui-ci est configuré, y compris s’il est momentanément inaccessible. | `technicalFailureDoesNotIssueSession` |
| Continuité du contrat HTTP | MockMvc et Vitest | Parcours d’inscription, connexion, renouvellement, profil et déconnexion | Cookie de logout expiré et refresh présenté refusé. | Écriture partielle de la révocation au logout afin de préserver le chaînage existant. Les routes et cookies conservent leur contrat. | `logoutStillRevokesPresentedRefresh`, `webRegistrationToLogoutContract`, suite frontend |

La suite backend totalise **194 tests réussis**, dont **9** dans `RefreshRotationEmulatorTest`. Le frontend web totalise **24 tests réussis** et la compilation Vite aboutit. [Preuves avant correction](preuves/phase-c/rotation-refresh-avant-correction.txt) · [Preuves après correction](preuves/phase-c/rotation-refresh-apres-correction.txt) · [Scénarios détaillés](phase-c-rotation-refresh.md)

### Fichiers du lot backend

- `RefreshTokenDocument.java` fixe le nom Firestore du champ `revoked`.
- `FirestoreRefreshTokenRepository.java` reconnaît les révocations historiques, applique les écritures canoniques et garantit l’atomicité de la rotation. Les erreurs de lecture ou d’écriture Firestore échouent côté session sans repli.
- `AuthService.java` applique la même politique de révocation de famille après une lecture initiale ou après un conflit concurrent. Le logout révoque le jeton présenté par mise à jour partielle.
- `FirestoreConfig.java` maintient Firestore comme source de vérité lorsqu’un émulateur est configuré. Le mode CI sans émulateur ni identifiants reste distinct.
- `AuthServiceSecurityTest.java` et `RefreshRotationEmulatorTest.java` couvrent le service, le stockage et le contrat HTTP du lot.

### Reproduction locale

L’émulateur dédié utilise le projet `demo-securetech-refresh-regression`. L’environnement standard du dépôt utilise `FIREBASE_PROJECT_ID=securitetech` et `FIRESTORE_EMULATOR_HOST=localhost:8085` dans le `.env` local et son exemple. `compose.staging.yml` utilise `127.0.0.1:8085`. L’écoute locale sur `8085` a été vérifiée. Le laboratoire HTTPS précédemment validé sur iPhone utilise séparément `127.0.0.1:8086` et le projet `demo-securetech-session`.

Depuis la racine, avec Java 21 et l’émulateur Firestore déjà installé, démarrer un émulateur réservé aux tests dans un terminal.

```bash
/usr/lib/jvm/java-21-openjdk-amd64/bin/java \
  -jar "$HOME/.cache/firebase/emulators/cloud-firestore-emulator-v1.19.8.jar" \
  --host=127.0.0.1 --port=18086 --project_id=demo-securetech-refresh-regression \
  --single_project_mode=true --single_project_mode_error=true \
  --rules="$PWD/firebase/firestore.rules"
```

Dans un autre terminal, exécuter la suite backend avec Java 17 et l’émulateur déjà démarré. Les tests de rotation sont activés explicitement et vérifient l’hôte et le projet de test. Les résultats publiés se limitent aux statuts, assertions et nombres de tests.

```bash
cd backend
env -i PATH=/usr/bin:/bin LANG=C.UTF-8 JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64 \
  FIREBASE_PROJECT_ID=demo-securetech-refresh-regression \
  FIRESTORE_EMULATOR_HOST=127.0.0.1:18086 SPRING_MAIL_HOST=127.0.0.1 SPRING_MAIL_PORT=2526 \
  mvn -o -Dmaven.repo.local="$HOME/.m2/repository" -Dsecuretech.refresh.emulator.tests=true test
```

Pour le frontend web, utiliser Node.js 24, `npm ci`, `npm test` et `npm run build` dans `frontend/`. Le parcours REST via MockMvc utilise un compte fictif marqué confirmé dans l’émulateur et simule le transport SMTP. Le clic sur le lien envoyé et la persistance du cookie sur iPhone restent à valider dans leurs étapes dédiées.

## Impact et points à traiter après revue

| Sujet | État et changement proposé |
|---|---|
| Web et mobile | Les routes et le format du cookie restent compatibles. Deux renouvellements du même jeton peuvent entraîner la révocation de la famille, conformément à la politique existante. L’intercepteur Axios peut lancer un renouvellement par réponse `401`, en plus du renouvellement au démarrage. Prévoir une seule demande partagée dans chaque client et traiter les onglets distincts dans la revue web. |
| Comptes non confirmés | `AuthService` refuse actuellement la connexion si la confirmation est requise, avec l’exception administrateur existante, mais l’inscription délivre une session. Le filtre JWT n’interroge pas l’état de confirmation. Aligner inscription, refresh et accès protégé sur une règle d’éligibilité commune. Adapter en même temps `AuthContext.jsx`, qui marque actuellement la session comme authentifiée après toute inscription réussie. Vérifier le renvoi et la confirmation dans la même revue. |
| `emailVerified` | Le login transmet la valeur réelle. Le refresh et le profil utilisent des constructeurs de `UserDto` qui substituent `false`. Faire transiter la valeur de `UserDocument` et vérifier les trois réponses pour un compte confirmé et un compte non confirmé lorsque la politique le permet. |
| Liens sensibles | `EmailService` journalise des liens de vérification et de réinitialisation. Retirer les URLs et les détails SMTP sensibles des traces. Brancher une boîte Mailpit liée à `127.0.0.1`, par exemple SMTP `1025` et interface `8025`, pour les futurs tests de liens. |
| JWT d’accès après logout | Le JWT peut rester valide jusqu’à son expiration, définie à 15 minutes par défaut à compter de l’émission. Ce comportement a été constaté lors du test initial. Si une invalidation immédiate devient une exigence métier, évaluer une révocation ciblée par identifiant de session, appliquée aux accès protégés. |
| OpenAPI | `/v3/api-docs` a renvoyé `500` pendant le test local initial. Examiner la cause avec le couple Spring Boot `4.1.2` et Springdoc `2.6.0`, puis traiter l’alignement des dépendances dans une correction distincte. |
| Firestore et secrets | La compatibilité en lecture préserve `isRevoked` sans migration Cloud. Avant un déploiement, coordonner la mise à jour des instances qui écrivent dans la collection. L’ancienne clé partagée n’a pas été utilisée. La révocation relève du responsable Firebase. |

Les recommandations OWASP pertinentes concernent la rotation des jetons, la clôture des sessions et l’exclusion des identifiants sensibles dans les logs. [OWASP OAuth2](https://cheatsheetseries.owasp.org/cheatsheets/OAuth2_Cheat_Sheet.html) · [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) · [OWASP Logging](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)
