# Backend achat : panier, commandes, paiements et avis

Ce contrat regroupe le périmètre de la Personne 3. Le code est isolé dans `com.securetech.cart`, `orders`, `payments` et `reviews`, avec les parcours correspondants dans `frontend/src/features/`. Il utilise le `Firestore` et `CurrentUser` déjà fournis par le socle commun ; il ne modifie pas Auth/Users, le catalogue ni la configuration de sécurité commune.

Toutes les routes ci-dessous sont authentifiées avec le JWT, sauf le callback de paiement sous `/api/public/**`. Les identifiants utilisateur viennent exclusivement du principal JWT ; aucun endpoint ne reçoit un `userId` fourni par le client.

## API

| Méthode | Route | Rôle |
|---|---|---|
| `GET` | `/api/cart` | Lire le panier de l’utilisateur connecté |
| `PUT` | `/api/cart/items` | Ajouter ou remplacer une quantité : `{ "productId": "…", "quantity": 2 }` |
| `DELETE` | `/api/cart/items?productId=…` | Retirer un article |
| `DELETE` | `/api/cart` | Vider le panier |
| `POST` | `/api/orders` | Créer une commande depuis le panier et recalculer les prix côté serveur |
| `GET` | `/api/orders` | Lister ses commandes |
| `GET` | `/api/orders/admin` | Lister jusqu’à 200 commandes pour l’administration (`ROLE_ADMIN`) |
| `GET` | `/api/orders/{id}` | Lire sa commande |
| `DELETE` | `/api/orders/{id}` | Annuler une commande en attente de paiement |
| `PATCH` | `/api/orders/{id}/status` | Changer le statut avec le rôle admin, en respectant les transitions |
| `POST` | `/api/payments` | Demander une session de paiement simulée : `{ "orderId": "…", "method": "SIMULATED" }`; fournir `Idempotency-Key` |
| `GET` | `/api/payments/{id}` | Lire l’état de son paiement |
| `POST` | `/api/payments/simulation/{id}/complete` | Terminer la simulation avec `{ "outcome": "SUCCEEDED" }` ou `{ "outcome": "FAILED" }` |
| `POST` | `/api/public/payments/webhook` | Callback fournisseur avec `X-Payment-Signature` |
| `GET` | `/api/reviews/{productId}` | Lire les avis et la moyenne (100 avis maximum par réponse) |
| `GET` | `/api/reviews/{productId}/mine` | Lire son propre avis ou recevoir `204` si aucun avis n’existe |
| `POST` | `/api/reviews/{productId}` | Publier une note/commentaire après livraison vérifiée |
| `DELETE` | `/api/reviews/{productId}` | Supprimer son avis |

Montants retournés par les commandes et paiements : entier en unité mineure (`totalMinor`, ex. centimes), accompagné d’une devise ISO 4217. Les requêtes client ne fournissent jamais le prix.

## Collections Firestore

- `carts/{userId}` : `userId`, `updatedAt`; sous-collection `items/{productId}` avec `quantity`, `updatedAt`.
- `orders/{orderId}` : `userId`, `status`, `currency`, `totalMinor`, `items[]` (copie figée des identifiants, noms, quantités et prix unitaires/ligne), `shippingAddress`, `createdAt`, `updatedAt`.
- `payments/{paymentId}` : `orderId`, `userId`, `status`, `method`, `provider`, `providerReference`, `checkoutUrl`, `currency`, `amountMinor`, `idempotencyKey`, `createdAt`, `updatedAt`. Aucune donnée de carte n’est persistée.
- `reviews/{sha256(userId + ':' + productId)}` : `productId`, `userId`, `rating`, `comment`, `verifiedPurchase`, `createdAt`, `updatedAt`. L’identifiant déterministe limite à un avis par utilisateur et produit.

Firestore ne crée une collection qu’à la première écriture. Après une mise en route vierge, les collections commande/paiement/avis peuvent donc être absentes jusqu’à leur première utilisation.

## Contrat d’intégration catalogue

Le module commandes lit `products/{productId}` directement afin de ne pas dépendre d’une classe interne du module de la Personne 2. Pour créer une commande, le document produit doit exposer :

- `name` : chaîne affichable ;
- `price` : nombre en unité majeure (ex. `129.90`) ;
- `currency` : code ISO 4217 (facultatif, `MAD` par défaut) ;
- `available` : booléen (facultatif ; `false` bloque la commande) ;
- `stock` : entier (facultatif ; contrôle de disponibilité si présent).

Si le modèle catalogue utilise d’autres noms/types, adapter uniquement le lecteur catalogue de `OrderService` ou convenir d’un adaptateur avant l’intégration. Les prix des lignes restent figés dans la commande. Le décrément/réservation du stock après paiement devra être relié au mécanisme d’inventaire du catalogue.

## Fournisseur de paiement

Le projet utilise un fournisseur de paiement simulé (`SIMULATED`) : aucun paiement réel ni donnée de carte n’est collecté. Après `POST /api/payments`, le propriétaire peut appeler `POST /api/payments/simulation/{id}/complete` pour choisir `SUCCEEDED` ou `FAILED`. Le backend signe et vérifie l’événement simulé avant son traitement ; un succès fait passer la commande en `PAID`. La clé de signature se configure avec `PAYMENT_SIMULATION_SECRET` (au moins 32 caractères) et doit être changée lors du déploiement. La route publique `/api/public/payments/webhook` n’est pas nécessaire au parcours de simulation.

## Statuts

- Commande : `AWAITING_PAYMENT → PAID → PROCESSING → SHIPPED → DELIVERED`; annulation autorisée depuis `AWAITING_PAYMENT`, `PAID` ou `PROCESSING` par un administrateur.
- Paiement : `PENDING → SUCCEEDED | FAILED`.
- Avis : uniquement après qu’une commande du même utilisateur contenant le produit soit `DELIVERED`.






cd "/home/freddy-ouedraogo/Téléchargements/securetech/firebase"
npx -y firebase-tools@13.11.0 emulators:start --only firestore --project securitetech

cd "/home/freddy-ouedraogo/Téléchargements/securetech/backend"
export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64
export PATH="$JAVA_HOME/bin:$PATH"
FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 ./mvnw spring-boot:run


cd "/home/freddy-ouedraogo/Téléchargements/securetech/frontend"
npm run dev
