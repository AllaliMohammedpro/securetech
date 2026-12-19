# Phase D · Panier et commandes

Plan validé et implémentation locale sur `feature/mobile`. Le commit de clôture de la Phase C est `50b8d4e`. La Phase D est validée sur iPhone avec Expo Go, selon la confirmation de Mohammed BELEFQIH. [Validation manuelle](preuves/phase-d/validation-iphone.txt)

## Contrat REST observé

Pour le panier et les commandes, **Bearer** désigne le JWT de la Phase C. Spring déduit l’identité du principal. Un appel dépourvu de session valide reçoit `401`. Un document de commande appartenant à un autre compte client est traité comme introuvable. Les codes ci-dessous combinent les contrôles du contrôleur, du service, du repository et de Spring Security.

| Méthode | Route | Auth. | Données attendues | Réponse JSON | Règles métier et erreurs observées dans le code |
|---|---|---|---|---|---|
| GET | `/api/cart` | Bearer | Aucune | `200 Cart` | Panier du principal, vide si aucune ligne. `429`, `503` sur indisponibilité, `500` si lecture interrompue. |
| PUT | `/api/cart/items` | Bearer | `{productId, quantity}` | `200 Cart` | Ajoute ou **fixe la quantité totale**, entre 1 et 99. `productId` non vide, max. 128 caractères, sans barre oblique selon le DTO. Existence et stock ne sont pas vérifiés à cette étape. `400`, `429`, `503`, `500` si interruption. |
| DELETE | `/api/cart/items?productId=…` | Bearer | Paramètre unique `productId`, sans corps | `200 Cart` | Supprime la ligne du panier courant. Paramètre requis, sans validation DTO dédiée. `429`, `503`, `500` si interruption. Le relais rejettera un paramètre absent ou invalide avec `400`. |
| DELETE | `/api/cart` | Bearer | Aucune | `200 Cart` | Vide le panier. Route disponible. Pour l’interface, la suppression ligne par ligne suffit. `429`, `503`, `500` si interruption. |
| POST | `/api/orders` | Bearer | `{shippingAddress:{recipient,line1,line2?,city,postalCode,countryCode}}` et en-tête `Idempotency-Key` facultatif côté serveur | `201 Order` | Le serveur lit le panier du compte, calcule les prix, retire le stock, crée la commande `AWAITING_PAYMENT` et vide le panier. `400` validation ou clé dépassant 128 caractères, `422` panier vide, `409` produit introuvable, indisponible, stock insuffisant ou devises incompatibles, `429`, `503` stockage ou prix indisponible, `500` si opération interrompue ou exception inattendue. |
| GET | `/api/orders` | Bearer | Aucune | `200 Order[]` | Liste filtrée par le propriétaire. Le code ne définit ni tri ni pagination. `503`, `500` si interruption. |
| GET | `/api/orders/{id}` | Bearer | ID de commande dans le chemin | `200 Order` | Propriétaire ou administrateur côté serveur. `404` pour un client tiers ou une commande absente, `503`, `500` si interruption. |
| DELETE | `/api/orders/{id}` | Bearer | ID de commande, sans corps | `200 Order` | Annulation par le propriétaire uniquement, au statut `AWAITING_PAYMENT`. Passe à `CANCELLED` et remet normalement le stock. `404`, `409` si statut incompatible ou concurrent, `503`, `500` si interruption. |
| GET | `/api/products/{id}` | Public | UUID du produit | `200 ProductDto` | Enrichit les lignes avec nom, prix actuel, stock et image. Le DTO contient aussi description, catégorie, marque, prix d’origine et notes. `404` pour UUID invalide ou inconnu, `429` selon le quota catalogue. |
| GET | `/api/users/profile` | Bearer | Aucune | `200 UserDto` | Réutilise le profil du compte pour proposer le nom du destinataire. Le profil ne fournit pas d’adresse de livraison. `403` pour compte inactif au niveau du service, `404` si profil absent, en plus de `401` à la couche d’authentification. |

- `Cart` vaut `{items:[{productId,quantity,updatedAt}],updatedAt}`. Aucun prix ou total n’est renvoyé. Un panier vide peut avoir `updatedAt:null`.
- `Order` contient `id,status,currency,totalMinor,items,shippingAddress,createdAt,updatedAt`. Chaque ligne enregistrée par le service contient `productId,name,quantity,unitPriceMinor,lineTotalMinor`. Les montants sont entiers en unités mineures, avec le prix courant du catalogue et une devise issue du produit, `MAD` par défaut. Le calcul ne comporte pas de ligne distincte pour une promotion ou des frais de livraison.
- Adresse. `recipient` et `city` maximum 100 caractères, `line1` et `line2` maximum 180, `postalCode` maximum 24, `countryCode` maximum 2. Tous les champs sauf `line2` sont requis. Le serveur normalise la casse du pays. Le mobile proposera une valeur pays de deux lettres et enverra seulement les champs autorisés. Aucune route d’adresse enregistrée n’apparaît dans le contrat étudié.

Sources locales. [Panier](../../backend/src/main/java/com/securetech/cart/CartController.java) · [Stockage du panier](../../backend/src/main/java/com/securetech/cart/CartRepository.java) · [Commandes](../../backend/src/main/java/com/securetech/orders/OrderController.java) · [Règles de commande](../../backend/src/main/java/com/securetech/orders/OrderService.java) · [Stockage des commandes](../../backend/src/main/java/com/securetech/orders/OrderRepository.java) · [Stock](../../backend/src/main/java/com/securetech/orders/StockService.java) · [Produits](../../backend/src/main/java/com/securetech/products/controller/ProductController.java) · [Profil](../../backend/src/main/java/com/securetech/users/controller/UserController.java)

## Parcours et écrans mobiles

1. **Fiche produit et onglet Panier.** Le catalogue reste public. L’ajout oriente vers **Compte** si nécessaire et conserve au plus l’intention d’ajout en mémoire. Une fois connecté, l’utilisateur peut ajouter l’article et le compteur affiche la somme des quantités du panier serveur. L’ajout utilise la quantité actuelle plus la quantité demandée.
2. **Panier.** Afficher les lignes enrichies depuis le catalogue, les boutons quantité, la suppression et un total estimé. Après écriture, prendre la réponse du serveur. Une ligne introuvable ou en rupture reste supprimable et bloque le passage en caisse tant qu’elle figure dans le panier. Regrouper les interactions rapides pour respecter les quotas. L’interface couvre chargement, panier vide, rupture et échec réseau.
3. **Adresse de livraison et récapitulatif.** Garder l’adresse en mémoire pour l’opération. Envoyer l’adresse seule et laisser Spring lire le panier. Comparer le montant confirmé avec l’estimation, notamment après changement de prix ou de stock.
4. **Confirmation, Mes commandes et détail.** Afficher le montant et le statut reçus du serveur. Trier l’historique côté mobile par date lorsqu’elle est disponible. Proposer l’annulation pour `AWAITING_PAYMENT`, requérir une confirmation utilisateur et rafraîchir le détail après le résultat.

Le frontend web conserve un panier visiteur local, fusionne ses quantités au login et enrichit les lignes avec `GET /api/products/{id}`. Le checkout web enchaîne la création de la commande puis celle du paiement simulé. La dépendance réelle va du paiement vers la commande. **La Phase D peut créer et consulter une commande en attente de paiement.** Le paiement simulé et la publication des avis restent prévus pour la Phase E. [Checkout web](../../frontend/src/features/orders/CheckoutPage.jsx) · [Panier web](../../frontend/src/context/CartContext.jsx) · [Service de paiement](../../backend/src/main/java/com/securetech/payments/PaymentService.java)

## Stock, idempotence et gestion d’un résultat incertain

- Le stock est retiré lors de la création et vérifié à nouveau dans une transaction Firestore. La création de la commande et le vidage du panier sont des opérations distinctes. Si le retour est perdu ou si le vidage échoue, la commande peut déjà exister. L’annulation change le statut puis libère le stock dans une autre opération. Les résultats dégradés et la compensation restent à vérifier sur émulateur avant toute affirmation d’atomicité de bout en bout.
- Rendre `Idempotency-Key` obligatoire pour l’écran et le relais local de création. Générer une clé aléatoire par passage en caisse avec Expo Crypto, sérialiser les soumissions, garder la clé et l’adresse figée en mémoire pour cette tentative. Le serveur associe la clé au compte et renvoie la commande déjà créée lorsqu’elle existe. La clé ne lie pas le contenu de l’adresse dans l’implémentation actuelle. Une reprise volontaire utilise exactement la même adresse et la même clé. Après fermeture complète ou changement de compte, vérifier **Mes commandes** avant toute nouvelle création. [Expo Crypto SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/crypto/)
- En cas de timeout ou `5xx`, afficher « résultat à vérifier » et reprendre par consultation ou par reprise explicite de la même création idempotente. Pour une modification de panier ou une annulation au résultat incertain, relire l’état avant une action explicite. Étendre la couche de session de la Phase C de façon à distinguer requêtes en lecture et mutations sensitives. `400` corrige le formulaire, `401` gère la session, `403` indique un refus, `404` actualise la vue et `409` demande une relecture du stock ou du statut. `422` renvoie au panier. Respecter `Retry-After` sur `429` lorsque présent.
- Le code limite par défaut le panier à 60 actions par minute et la création à 10 tentatives par dix minutes, par utilisateur. La liste des commandes utilise une requête sans limite explicite. Prévoir une réponse relais bornée et une remontée à l’équipe si l’historique réel dépasse cette capacité. [Quotas d’achat](../../backend/src/main/java/com/securetech/orders/PurchaseRateLimiter.java)

## Laboratoire et relais HTTPS

Constat sur la pile actuelle. Le catalogue Spring sur `127.0.0.1:8080` utilise l’émulateur `demo-securetech` sur `8085`. Le Spring de l’onglet Compte sur `127.0.0.1:18448` utilise `demo-securetech-session` sur `8086`. Un `GET /api/products?limit=20` a renvoyé **20** produits côté catalogue, **0** côté compte. Les IDs ne peuvent donc servir à un checkout cohérent avec cette configuration.

Proposition. Démarrer **un seul projet Firestore Emulator de Phase D** en boucle locale. Charger les produits et catégories fictifs avec le chargeur existant, en vérifiant les UUID et le stock. Créer deux comptes fictifs confirmés, avec paniers et commandes distincts. Servir le catalogue public et les routes Compte, panier et commandes depuis **la même instance Spring** ou le même projet explicitement partagé. Vérifier qu’un UUID de la fiche publique se retrouve dans le panier et la commande du même laboratoire. Mailpit demeure local. Les règles Firestore refusent les clients directs. [Règles Firestore](../../firebase/firestore.rules)

- Relais public HTTP réservé à la lecture catalogue, sans cookies, identifiants ou données privées. Le client d’achat utilise uniquement le relais HTTPS.
- Relais HTTPS. Ajouter `GET /api/cart`, `PUT /api/cart/items`, `DELETE /api/cart/items?productId=…`, `GET/POST /api/orders` et `GET/DELETE /api/orders/{id}`. Conserver les routes Compte existantes. Autoriser le Bearer uniquement pour les routes privées, `Idempotency-Key` uniquement pour la création, `Retry-After` sur les refus de quota. Le cookie de refresh reste cantonné aux routes de session.
- Valider le couple méthode et chemin, les UUID de produit, les formats Firestore auto-ID et hexadécimal de commande, le paramètre unique de suppression et les schémas JSON exacts. Rejeter les routes administratives, de paiement et de changement d’état, les champs inconnus et les corps hors limite. Maintenir l’IP du téléphone, le TLS, les délais, `Cache-Control: no-store` et les deux services en boucle locale.

## Contrôles de sécurité

| Pratique de sécurité | Outil | Contrôle prévu | Critère attendu |
|---|---|---|---|
| API1 et MASVS-AUTH | Spring et Firestore Emulator, deux comptes client fictifs | Panier distinct, liste propre, détail et annulation d’une commande d’un autre compte | Aucune donnée croisée. `404` pour la commande étrangère. |
| API2 et MASVS-NETWORK | Jest, relais et iPhone | Sans JWT, session révoquée, changement de compte et réponse tardive | `401` sans session, données privées effacées localement et réponse tardive ignorée. |
| API3 et MASVS-CODE | Tests de contrat locaux | Contrôler les champs prix, total, propriétaire et statut à l’entrée | Le relais rejette les champs étrangers. Les prix et propriétés enregistrées sont calculés par Spring. |
| API4 et Mobile Top 10 | Tests du relais, Jest et Spring | Quantités hors limites, corps volumineux, quotas, double appui et liste | `400/413/429` selon le cas. Une seule opération par action. |
| MASVS-STORAGE et confidentialité | Inspection des données et Gitleaks | Adresse, jetons, journaux et données persistées | Adresse de saisie en mémoire pendant l’opération. Aucun identifiant, adresse ou secret dans les traces ou dans Git. |

Ajouter les tests d’ajout, modification, suppression, indisponibilité, création simple et concurrente avec la même clé, timeout simulé, annulation autorisée et refus hors état. Vérifier le nombre final de commandes, le stock et la séparation des comptes dans l’émulateur. Rejouer les suites A, B et C puis réaliser un parcours iPhone. Conserver uniquement les statuts, comptes de résultats et extraits expurgés. [OWASP API Security Top 10](https://api-security.owasp.org/editions/2023/en/0x11-t10/) · [OWASP MASVS](https://mas.owasp.org/MASVS/) · [OWASP Mobile Top 10](https://owasp.org/projects/mobile-top-10/)


## Implémentation et résultats

L’ajout depuis la fiche, l’onglet **Panier**, le compteur, les quantités, la suppression, l’adresse et le récapitulatif utilisent les vraies API. L’écran de confirmation présente le montant et le statut retournés par Spring. **Mes commandes** permet d’ouvrir le détail et de confirmer l’annulation d’une commande en attente. Le mobile réutilise la session de la Phase C. Les vues et opérations privées sont liées à une révision de session. Un appel préparé dans une autre session est refusé côté application et les vues privées repartent sans cache.

| Contrôle | Résultat réel |
|---|---|
| Jest, TypeScript, ESLint | 80 tests Jest réussis, dont les régressions catalogue, compte et session. TypeScript et ESLint passent. |
| Spring et Firestore Emulator | 197 tests Maven réussis, dont les échecs de réservation, de création et de vidage. Les pannes sont injectées aux limites du service, tandis que le parcours nominal et le conflit de stock sont vérifiés avec l’émulateur réel. |
| Relais | 15 tests HTTP et HTTPS réussis. Le port réservé à l’iPhone répond `403` depuis Ubuntu. L’adresse publique du catalogue conserve les lectures seules. |
| Données | Catalogue Phase D préchargé avec 65 produits, 12 catégories et 111 avis fictifs. Le même UUID a été lu côté catalogue et utilisé dans le panier puis la commande. Les environnements de la Phase C n’ont pas été repointés. |
| Prix et stock | Le relais refuse un total fourni par le client. Spring a calculé la commande à partir du prix actualisé. La quantité supérieure au stock a produit `409` sans commande ni retrait. |
| Rejeu normal | Deux requêtes concurrentes ont renvoyé `201` et le même identifiant, avec une commande et un retrait uniques. |
| Rejeu avec adresse différente | Écart confirmé. Le code retourne la première commande avec `201` et conserve le stock. Le mobile bloque cette divergence avant envoi et ne présente une confirmation que pour une réponse cohérente avec la tentative en mémoire. |
| Autorisations et données sensibles | Sans JWT, panier et commandes refusés. Historique filtré, détail et annulation tiers à `404`. Annulation du propriétaire et remise en stock unique. Les valeurs de jetons, clés et données de livraison du scénario ne figurent pas dans le journal Spring contrôlé. |

[Preuve du parcours HTTP et des tests](preuves/phase-d/controle-local.txt)

### Écarts backend à soumettre à l’équipe

- **Clé et données différentes.** Le backend associe la clé au compte et à l’identifiant de commande, mais retourne le premier document avant de comparer les données. Proposition minimale. Enregistrer la représentation canonique de l’adresse avec la demande, comparer à chaque chemin de rejeu, y compris la concurrence, et retourner `409` en cas de divergence. Si une future version accepte un panier explicitement identifié, lier aussi cette version à la tentative. Le mobile garde une copie des lignes, l’adresse normalisée, la clé et le total estimé en mémoire. Il refuse une adresse modifiée et garde la tentative s’il constate un panier non vide différent au rejeu. L’utilisateur peut relancer la même tentative si le panier est vide ou identique. Aucune commande de l’historique n’est rattachée automatiquement.
- **Pannes partielles.** Si la réservation échoue, le test démontre l’absence de création et de vidage. Si la création échoue avant écriture, le service demande la restitution du stock et garde le panier. Si le vidage échoue après création, le rejeu produit la commande déjà enregistrée sans refaire le retrait et sans retenter le vidage. Le panier peut donc encore contenir des lignes. La restitution du stock et le vidage restent des opérations séparées susceptibles d’échouer. Un accusé de création perdu peut aussi laisser un résultat ambigu. Proposition à faire valider. Regrouper les écritures possibles en une transaction Firestore bornée, y compris une vérification de la version du panier, ou enregistrer un état de finalisation et rendre les étapes de compensation rejouables. Le lot modifie seulement les tests backend.
- **Limite de reprise.** Après expiration ou changement de session et après fermeture complète, la copie locale de la tentative est effacée avec les données privées. La création n’est pas relancée automatiquement. Une continuité de reprise après redémarrage demanderait un mécanisme serveur de consultation de la tentative, ou une politique de persistance à faire valider. Une lecture de panier avant confirmation ne verrouille pas le panier contre une modification simultanée depuis un autre client.

### Test iPhone du laboratoire

Lancer, si nécessaire, depuis la racine du dépôt. Ce lanceur démarre un Spring sur `18460`, un Firestore Emulator sur `18087`, le catalogue public sur `18081`, le relais HTTPS iPhone sur `18461`, son miroir local sur `18462` et Metro sur `8084`. Toutes les données d’achat sont fictives et isolées du laboratoire précédent.

```bash
bash securetech-runtime.local/start-phase-d.sh 192.168.1.183 192.168.1.198
```

Ouvrir le QR `securetech-runtime.local/ouvrir-securetech-phase-d.png`. Pendant cette séance, le QR pointe vers le Metro actualisé `exp://192.168.1.183:8087`. Lors d’un redémarrage complet, le lanceur régénère le QR pour le port `8084`. Expo Go utilise le même compte que la CLI. Dans Safari, vérifier le statut sur `https://192.168.1.183:18461/api/status` avec le certificat public déjà vérifié. Les comptes de test se trouvent dans `comptes-iphone.txt` dans le dossier d’exécution affiché par le lanceur, avec des permissions privées et hors Git. Le compte A peut déjà avoir une commande annulée issue de la preuve locale. Utiliser le compte B pour vérifier que son panier et son historique restent séparés.

Depuis un produit en stock, ajouter, changer la quantité, retirer, puis ajouter à nouveau. Saisir une adresse fictive, créer la commande après le récapitulatif, consulter le détail et annuler. Vérifier le statut en attente avant annulation, puis la séparation entre comptes après déconnexion.

## Validation manuelle iPhone

Mohammed BELEFQIH a confirmé le fonctionnement du catalogue, du panier et des quantités, de l’adresse, de la création de commande, de l’historique, du détail, de l’annulation et de l’isolation des comptes dans Expo Go. [Compte rendu du test manuel](preuves/phase-d/validation-iphone.txt)
