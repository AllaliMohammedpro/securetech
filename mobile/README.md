# SecureTech mobile

Phase A. Application native iOS et Android. Le premier écran présente SecureTech et vérifie l’état du backend. Il utilise un seul endpoint, `GET /api/status`.

## Installer et vérifier

Depuis la racine de SecureTech, dans le terminal intégré de VS Code.

```bash
cd mobile
nvm install
nvm use
npm ci
npm run typecheck
npm run lint
npm test
npm run test:relay
npx expo install --check
```

`.nvmrc` fixe Node 24. `package-lock.json` fixe les versions installées. Expo SDK 58, React Native et Expo Router proviennent de la famille de versions du modèle Expo SDK 58. Le client utilise Fetch et les composants sont rendus nativement. ESLint et TypeScript contrôlent les sources. Jest Expo et React Native Testing Library vérifient les états de l’écran. Les tests du relais emploient le module `node:test` et des ports temporaires de boucle locale.

## Lancer sur iPhone dans Expo Go

1. Démarrer le backend de test sur la boucle locale et vérifier `http://127.0.0.1:8080/api/status`. Démarrer le [relais de développement](docs/relais-local.md) dans un terminal séparé.
2. Copier `.env.example` en `.env.local` si nécessaire. Donner à `EXPO_PUBLIC_API_URL` l’origine du relais, par exemple `http://192.168.1.10:18080`. Le client ajoute le chemin `/api/status`. Garder seulement une URL publique dans cette variable compilée dans le bundle.
3. Connecter l’iPhone et Ubuntu au même réseau de test autorisé. Dans Safari sur l’iPhone, ouvrir `http://<IPv4-Ubuntu>:18080/api/status` et vérifier les champs `application` et `status`.
4. Dans VS Code, depuis `mobile/` avec Node 24, lancer `npx expo start --lan`. Garder ce terminal ouvert. Si Expo Go demande une connexion sur iOS, utiliser `npx expo login` dans ton terminal et le même compte dans Expo Go. Les identifiants restent saisis directement auprès d’Expo.
5. Scanner le QR code depuis l’appareil photo de l’iPhone et ouvrir dans Expo Go. Au besoin, autoriser Expo Go dans **Réglages → Confidentialité et sécurité → Réseau local**. Utiliser la version d’Expo Go compatible avec SDK 58.
6. Attendre **Connecté à SecureTech**. Tester le bouton **Vérifier la connexion**. Pour vérifier le traitement d’une panne, arrêter temporairement le relais avec `Ctrl+C`, réessayer dans l’application, relancer le relais, puis retester.

[Guide Expo Go](https://docs.expo.dev/get-started/start-developing/) · [Compatibilité du SDK](https://docs.expo.dev/troubleshooting/expo-go-version-mismatch/)

Si un partage de connexion ou un Wi-Fi invité bloque la communication entre appareils, les reconnecter à un réseau privé où ils peuvent communiquer, puis mettre à jour les deux IP du relais et `.env.local`. Si Safari fonctionne mais Expo Go indique une erreur réseau, vérifier l’autorisation iOS et la politique de transport du client. Un endpoint HTTPS de test avec un certificat reconnu permet de garder les vérifications TLS actives si le HTTP est bloqué.

## Périmètre actuel

- `app/` accueille les routes Expo Router. `src/features/status/` orchestre le premier écran, `src/components/` et `src/theme/` portent la présentation. Le visuel vient de `frontend/src/assets/electronics-auth-bg.jpg`.
- `src/config/` valide l’origine et `src/services/` valide la réponse. Le mode développement prend en charge HTTP vers une IPv4 privée. Le mode release exige HTTPS. Le client ne journalise pas les corps de réponses ni les détails d’erreur bruts.
- Catalogue, session, Firestore direct et fonctions métier restent hors du périmètre Phase A. L’accès appareil dépend du réseau et le test sur iPhone doit être confirmé avec le téléphone.
- Les résultats et limites seront consignés dans [la fiche Phase A](docs/phase-a.md).
