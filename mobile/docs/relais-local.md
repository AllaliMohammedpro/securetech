# Relais temporaire de développement

Le relais est un processus Node.js local indépendant. Spring Boot écoute sur `127.0.0.1:8080` et Firestore Emulator sur `127.0.0.1:8085`. Le relais transmet à l’origine fixe `http://127.0.0.1:8080` les six chemins publics autorisés en lecture.

| Chemin GET | Paramètres |
|---|---|
| `/api/status`, `/api/categories`, `/api/products/brands` | Aucun |
| `/api/products` | `q`, `category`, `brand`, `minPrice`, `maxPrice`, `limit` et `cursor` |
| `/api/products/{id}`, `/api/reviews/{id}` | UUID produit dans le chemin, aucune query |

## Démarrer

Relever l’adresse Wi-Fi de l’ordinateur avec `ip -br -4 address show up` et celle de l’iPhone dans **Réglages → Wi-Fi → ⓘ → Adresse IP**. Utiliser un réseau de développement autorisé. Depuis `mobile/`, lancer le relais avec Node 24 dans un terminal dédié.

```bash
RELAY_BIND_IP=192.168.1.10 RELAY_ALLOWED_IP=192.168.1.20 npm run relay
```

Remplacer les deux exemples par les adresses actuelles. `RELAY_BIND_IP` est une IPv4 privée de l’ordinateur. `RELAY_ALLOWED_IP` correspond à une seule IPv4 de l’iPhone. `RELAY_PORT` vaut `18080` par défaut. Le relais refuse les adresses publiques et l’écoute générique `0.0.0.0`. Laisser la configuration du pare-feu en place et vérifier que le réseau utilisé permet la communication entre les deux appareils.

## Vérifier

| Test | Réponse attendue |
|---|---|
| `GET /api/status` depuis l’iPhone autorisé | 200 et `{"application":"SecureTech","status":"UP"}` |
| `GET /api/products?limit=2` depuis l’iPhone autorisé | 200 et une page du catalogue |
| Requête provenant d’une autre adresse | 403 |
| Route protégée, UUID invalide ou query sur un chemin qui n’en accepte pas | 404 |
| Autre méthode sur un chemin public | 405 et `Allow: GET` |
| Requête avec un corps ou filtre inconnu, répété ou hors bornes | 400 |
| Limitation de débit Spring | 429 avec un message générique |
| Backend arrêté ou réponse inattendue | 502 avec un message générique |

L’adresse du client est lue sur la socket. Le relais reconstruit la query du catalogue à partir des paramètres contrôlés et génère son propre en-tête `Accept`. Les cookies, les en-têtes entrants et les corps de requête restent côté client. Le relais limite le temps et la taille d’une réponse amont, refuse les redirections et renvoie des messages propres pour les erreurs. Le statut conserve ses deux champs publics. Le HTTP est réservé à ces lectures publiques sur le réseau de test. Les images sont chargées séparément sur l’iPhone en HTTPS.

`npm run test:relay` vérifie le filtrage sur une instance de boucle locale. Pour une preuve depuis l’iPhone, ouvrir `/api/status` dans Safari. Une adresse changée après reconnexion nécessite de relancer explicitement le relais avec la nouvelle valeur.

Si Expo Go ouvre l’application alors que le statut reste indisponible, comparer l’adresse IP actuelle de l’iPhone à `RELAY_ALLOWED_IP`. Quand seule l’adresse de l’iPhone a changé, relancer le relais avec la nouvelle valeur puis appuyer sur **Réessayer** dans l’app. Le QR code et l’adresse de l’API restent utilisables tant que l’adresse d’Ubuntu reste la même.

## Arrêter

Appuyer sur `Ctrl+C` dans le terminal qui exécute `npm run relay`. Si le relais a été lancé dans une session séparée, identifier le PID avec `ss -ltnp 'sport = :18080'`, vérifier qu’il correspond au processus `node scripts/status-relay.mjs`, puis lui envoyer `kill -TERM <PID>`. Vérifier qu’aucun processus n’écoute plus sur `18080`. Spring et Firestore restent disponibles sur leurs ports de boucle locale. Arrêter séparément Metro avec `Ctrl+C` dans son terminal.
