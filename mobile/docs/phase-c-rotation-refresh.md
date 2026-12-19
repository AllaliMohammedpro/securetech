# Phase C · Correction de la rotation des jetons de renouvellement

Le **19 décembre 2026**, dans l’émulateur local avec des comptes fictifs, le renouvellement a émis un nouveau cookie et le serveur a ensuite répondu `200` pour le jeton remplacé. Le résultat attendu est `401`. Les [preuves de détection](preuves/phase-c/rotation-refresh-avant-correction.txt) conservent la sortie du test et l’état agrégé de Firestore, sans données de session. Les résultats du lot corrigé figurent à la fin de ce document.

## Emplacements concernés

| Classe | Champ ou traitement |
|---|---|
| [`RefreshTokenDocument.java`](../../backend/src/main/java/com/securetech/auth/model/RefreshTokenDocument.java#L13) | Le champ Java `isRevoked` est exposé via `isRevoked()` et `setRevoked(boolean)`. L’objet sérialisé utilise la propriété `revoked`. `replacedByTokenHash` désigne le successeur. `familyId` regroupe la chaîne de renouvellement et `userId` permet de révoquer les jetons d’un compte. |
| [`FirestoreRefreshTokenRepository.java`](../../backend/src/main/java/com/securetech/auth/repository/FirestoreRefreshTokenRepository.java#L40) | Collection `refresh_tokens`. `save()` sérialise l’objet et `findByTokenHash()` le désérialise. `rotateToken()`, `revokeFamily()` et `revokeAllUserTokens()` écrivent directement le champ distinct `isRevoked`. L’émulateur contient un document avec `revoked=false` et `isRevoked=true`. |
| [`AuthService.java`](../../backend/src/main/java/com/securetech/auth/service/AuthService.java#L257) | `refresh()` vérifie l’état désérialisé, révoque la famille en cas de réutilisation, puis renvoie une session après rotation. `logout()` modifie l’objet et appelle `save()`. Ce chemin a rejeté le jeton révoqué au test local. |
| [`AuthServiceSecurityTest.java`](../../backend/src/test/java/com/securetech/auth/AuthServiceSecurityTest.java#L176) | Le test existant reçoit un objet déjà révoqué depuis un mock du repository. Il couvre la décision du service, tandis que l’émulateur est nécessaire pour vérifier la sérialisation et la concurrence. |

## Correction retenue

1. **Unifier la persistance sur `revoked`.** Déclarer explicitement ce nom dans le mapping Firestore et partager le même nom dans les écritures partielles pour la rotation, la révocation de famille et la révocation de compte. Conserver `replacedByTokenHash`, la famille et le contrat HTTP actuels.
2. **Conserver les révocations existantes.** Pendant la transition, lire un document comme révoqué si l’un des deux champs vaut `true`. Appliquer la même lecture lors de la recherche et dans la transaction. Après validation par l’équipe, normaliser les documents existants dans une opération idempotente qui préserve les révocations déjà enregistrées et supprime l’ancien champ uniquement après vérification. Une rotation écrite par une version non corrigée peut continuer à utiliser `isRevoked`. Coordonner le basculement des instances qui écrivent dans la collection.
3. **Garantir un seul successeur.** Dans `rotateToken()`, relire le document dans la transaction Firestore et valider ensemble la révocation du parent, le chaînage et la création du successeur. Remonter un résultat métier distinct pour un parent déjà consommé, puis révoquer sa famille hors du callback, avec une écriture Firestore attendue. Si Firestore est configuré comme source de vérité et que la transaction échoue techniquement, refuser le renouvellement sans délivrer de session depuis le cache mémoire. La transaction peut être relancée par le SDK. [Transactions Firestore](https://firebase.google.com/docs/firestore/manage-data/transactions)

La politique existante de révocation de la famille est conservée. Dans le test concurrent, la seule réponse `200` délivre un successeur, puis la demande refusée entraîne la révocation de toute cette famille. Les clients doivent donc éviter des renouvellements simultanés pour une même session.

## Tests de non-régression intégrés

Utiliser JUnit pour les vérifications du repository et les contrôles HTTP contre Spring Boot avec Firestore Emulator. Préparer une famille fictive neuve par scénario. Pour la concurrence, synchroniser le départ des deux requêtes dans le test, puis attendre les deux résultats. Les assertions portent sur les statuts, le nombre de successeurs et les marqueurs de révocation. Garder les valeurs des jetons en mémoire et les exclure des rapports.

| Test | Niveau | Résultat attendu après correction |
|---|---|---|
| `rotationPersistsCanonicalRevocation` | Repository et émulateur | Le parent est relu avec `revoked=true`, un seul successeur est créé dans la même famille, `replacedByTokenHash` correspond au successeur. Une écriture neuve utilise uniquement `revoked`. |
| `consumedRefreshIsRejected` | HTTP et émulateur | Premier renouvellement `200`, demande suivante avec le jeton consommé `401`. La réponse refusée ne fournit ni JWT ni nouveau cookie. Si la politique de famille est confirmée, le successeur est également refusé après persistance de la révocation. |
| `concurrentRefreshCreatesOneSuccessor` | HTTP et émulateur | Deux demandes simultanées avec le même jeton donnent un `200` et un `401`, indépendamment de l’ordre des réponses. Un seul successeur est créé. Si la politique stricte est confirmée, la famille est révoquée après traitement des deux demandes. |
| `legacyRevocationIsPreserved` | Repository et émulateur | `revoked=false` avec `isRevoked=true`, `isRevoked=true` seul et `revoked=true` seul restent tous révoqués. Les écritures de révocation suivantes renseignent le champ canonique. |
| `familyAndUserRevocationPersist` | Repository et émulateur | Les deux méthodes écrivent `revoked=true` sur le périmètre attendu. Un autre compte et les autres familles lors d’une révocation de famille restent actifs. Une relecture indépendante confirme les valeurs. |
| `technicalFailureDoesNotIssueSession` | Repository avec panne injectée et contrat HTTP | En cas d’échec technique définitif de la transaction Firestore, erreur de service, aucun JWT ni cookie neuf, et aucun successeur issu d’un repli mémoire. |
| `logoutStillRevokesPresentedRefresh` | HTTP et émulateur | `204` avec expiration du cookie, puis `401` pour le refresh présenté au logout. |

Les sept scénarios ont réussi dans `RefreshRotationEmulatorTest`, avec deux contrôles supplémentaires sur l’expiration dans la transaction et le parcours REST web. Le test concurrent a confirmé un `200`, un `401` sans nouvelle session et un seul successeur, suivi d’une famille révoquée. Le test de panne a confirmé un `503` sans JWT, nouveau cookie ou successeur. [Preuves après correction](preuves/phase-c/rotation-refresh-apres-correction.txt) · [Rapport et procédure de reproduction](phase-c-corrections-backend.md)
