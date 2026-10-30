# SecureTech — Architecture et Structure du Dépôt

Le dépôt contient l'architecture partagée, le socle applicatif AppSec, ainsi que la pipeline CI/CD DevSecOps V2.

## 1. Arborescence du Projet

```text
securetech/
├── .github/
│   └── workflows/
│       └── ci-v2.yml                  # Pipeline GitHub Actions V2 (Build, Tests, Gitleaks, SonarQube, Dependency-Check)
├── backend/
│   ├── mvnw / mvnw.cmd                # Maven Wrapper
│   ├── pom.xml                        # Descripteur Maven (Spring Boot 4.1.2, Security, JaCoCo, OWASP Dependency-Check)
│   └── src/
│       ├── main/
│       │   ├── java/com/securetech/
│       │   │   ├── SecureTechApplication.java # Point d'entrée principal Spring Boot
│       │   │   ├── StatusController.java      # Endpoint health /api/status pour la CI
│       │   │   ├── auth/              # [Personne 1] Authentification, JWT, Refresh, Login
│       │   │   ├── users/             # [Personne 1] Gestion des profils et utilisateurs
│       │   │   ├── products/          # [Personne 2] Gestion du catalogue produits
│       │   │   ├── categories/        # [Personne 2] Catégories de produits
│       │   │   ├── cart/              # [Personne 3] Panier d'achat
│       │   │   ├── orders/            # [Personne 3] Commandes
│       │   │   ├── payments/          # [Personne 3] Simulation de paiement sécurisé
│       │   │   ├── reviews/           # [Personne 3] Avis clients vérifiés
│       │   │   ├── security/          # [Socle Commun P1] Filtres, JWT, Rate Limiting, Audit
│       │   │   ├── config/            # [Socle Commun P1] Firestore, Security, CORS, OpenAPI
│       │   │   └── exception/         # [Socle Commun P1] GlobalExceptionHandler, DTOs erreurs
│       │   └── resources/
│       │       ├── application.yml
│       │       ├── application-dev.yml
│       │       ├── application-test.yml
│       │       ├── application-prod.yml
│       │       └── logback-spring.xml
│       └── test/                      # Tests unitaires, sécurité et intégration
├── frontend/
│   ├── .nvmrc                         # Version Node.js recommandée (Node 24)
│   ├── package.json                   # Dépendances React, Vite, Vitest, Tailwind/Lucide
│   ├── vite.config.js
│   ├── index.html
│   ├── public/
│   └── src/
│       ├── features/
│       │   ├── auth/                  # [Personne 1] Login, Register, Refresh, VerifyEmail
│       │   ├── users/                 # [Personne 1] Profil, Admin Users
│       │   ├── products/              # [Personne 2] Fiches produits, liste
│       │   ├── categories/            # [Personne 2] Filtres catégories
│       │   ├── cart/                  # [Personne 3] Gestion du panier
│       │   ├── orders/                # [Personne 3] Suivi de commandes
│       │   ├── payments/              # [Personne 3] Écran de paiement simulé
│       │   └── reviews/               # [Personne 3] Notation et avis
│       ├── components/                # Composants UI partagés et Layout (Navbar, Footer)
│       ├── pages/                     # Pages racines (Home, NotFound, Forbidden)
│       ├── services/                  # Instance Axios avec intercepteurs et refresh silencieux
│       ├── routes/                    # Configuration des routes et ProtectedRoute
│       ├── hooks/                     # Hooks personnalisés
│       ├── context/                   # Contexte d'authentification (AuthContext)
│       ├── assets/                    # Ressources statiques
│       └── utils/                     # Fonctions d'assainissement et helpers
├── firebase/
│   ├── firebase.json                  # Configuration des émulateurs locaux
│   ├── firestore.rules                # Règles de sécurité Deny-by-Default (100% refus client)
│   └── firestore.indexes.json         # Déclaration des index composites Firestore
├── docs/
│   ├── architecture/                  # Modèle de données NoSQL et architecture
│   ├── threat-model/                  # Modélisation des menaces STRIDE et DFD
│   ├── api/                           # Spécification OpenAPI et documentation REST
│   ├── security/                      # Matrice de traçabilité et checklist Secure Coding
│   ├── reports/                       # Rapports d'analyse et métriques de couverture
│   ├── pipeline-v1.md                 # Documentation pipeline CI/CD V1
│   └── pipeline-v2.md                 # Documentation pipeline CI/CD V2
├── devops/
│   ├── security/                      # Scripts SAST, Gitleaks, SonarQube et Security Gate
│   └── scripts/                       # Scripts d'installation des hooks et utilitaires
├── sonar-project.properties           # Configuration SonarQube Scanner
├── .env.example                       # Gabarit de configuration d'environnement
├── .gitignore                         # Règles strictes d'exclusion de secrets et builds
└── STRUCTURE.md                       # Ce document
```

## 2. Règles de Coopération et Frontières d'Équipe

- **Personne 1 (Auth + Users + Socle Commun)** :
  Fournit l'infrastructure de sécurité partagée (`security/`, `config/`, `exception/`, connexion Firestore, OpenAPI, DTOs d'erreurs, contextes React, intercepteurs Axios, `ProtectedRoute`).
  Prend en charge l'intégralité de `auth/` et `users/`.
- **Personne 2 (Catalogue)** :
  Intervient exclusivement dans `products/` et `categories/`.
- **Personne 3 (Achats & Paiements)** :
  Intervient exclusivement dans `cart/`, `orders/`, `payments/`, `reviews/`.

> **Règle absolue** : Les dossiers des autres membres ne doivent jamais être modifiés directement. Tout besoin transversal doit passer par les points d'extension propres fournis dans le socle commun.
