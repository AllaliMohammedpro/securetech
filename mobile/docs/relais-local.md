# Relais temporaire de développement

Le relais est un processus Node.js local indépendant. Spring Boot écoute sur `127.0.0.1:8080` et Firestore Emulator sur `127.0.0.1:8085`. Le relais ne connaît qu’une cible fixe, `http://127.0.0.1:8080/api/status`, et expose uniquement `GET /api/status`.

## Démarrer

Relever l’adresse Wi-Fi de l’ordinateur avec `ip -br -4 address show up` et celle de l’iPhone dans **Réglages → Wi-Fi → ⓘ → Adresse IP**. Utiliser un réseau de développement autorisé. Depuis `mobile/`, lancer le relais avec Node 24 dans un terminal dédié.

```bash
RELAY_BIND_IP=172.20.10.4 RELAY_ALLOWED_IP=172.20.10.1 npm run relay
```

Les adresses ci-dessus illustrent le réseau de la session Phase A. Remplacer les deux IP si le réseau change. `RELAY_BIND_IP` est une IPv4 privée de l’ordinateur. `RELAY_ALLOWED_IP` correspond à une seule IPv4 de l’iPhone. `RELAY_PORT` vaut `18080` par défaut. Le relais refuse les adresses publiques et l’écoute générique `0.0.0.0`. Laisser la configuration du pare-feu en place et vérifier que le réseau utilisé permet la communication entre les deux appareils.

## Vérifier

| Test | Réponse attendue |
|---|---|
| `GET /api/status` depuis l’iPhone autorisé | 200 et `{"application":"SecureTech","status":"UP"}` |
| Requête provenant d’une autre adresse | 403 |
| Autre route ou paramètres de requête sur `/api/status`, depuis une adresse autorisée | 404 |
| Autre méthode sur `/api/status`, depuis une adresse autorisée | 405 et `Allow: GET` |
| `GET /api/status` avec un corps | 400 |
| Backend arrêté ou réponse inattendue | 502 avec un message générique |

L’adresse du client vient de la socket, pas d’un en-tête fourni par le client. Aucun en-tête entrant, cookie, corps de requête ni paramètre d’URL n’est transmis à Spring. La réponse ne contient que les deux champs du statut. Le relais n’enregistre pas les requêtes. Le HTTP est réservé à la lecture de ce statut sans identifiants sur ce réseau de test.

`npm run test:relay` vérifie le filtrage sur une instance de boucle locale. Pour une preuve depuis l’iPhone, ouvrir `/api/status` dans Safari. Une adresse changée après reconnexion nécessite de relancer explicitement le relais avec la nouvelle valeur.

Si Expo Go ouvre l’application alors que le statut reste indisponible, comparer l’adresse IP actuelle de l’iPhone à `RELAY_ALLOWED_IP`. Quand seule l’adresse de l’iPhone a changé, relancer le relais avec la nouvelle valeur puis appuyer sur **Réessayer** dans l’app. Le QR code et l’adresse de l’API restent utilisables tant que l’adresse d’Ubuntu reste la même.

## Arrêter

Appuyer sur `Ctrl+C` dans le terminal qui exécute `npm run relay`. Si le relais a été lancé dans une session séparée, identifier le PID avec `ss -ltnp 'sport = :18080'`, vérifier qu’il correspond au processus `node scripts/status-relay.mjs`, puis lui envoyer `kill -TERM <PID>`. Vérifier qu’aucun processus n’écoute plus sur `18080`. Spring et Firestore restent disponibles sur leurs ports de boucle locale. Arrêter séparément Metro avec `Ctrl+C` dans son terminal.
