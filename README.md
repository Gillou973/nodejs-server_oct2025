### Analyse du dossier claude_project2

  Voici une analyse complète du projet :

  Vue d'ensemble

  claude_project2 est un serveur backend Express.js utilisant Sequelize ORM et PostgreSQL pour gérer une application e-commerce. Il fait partie d'un
  écosystème plus large avec plusieurs itérations (actu1-18) dans le répertoire parent.

  ---
 # Structure du projet
```bash
  claude_project2/
  ├── app.js                 # Configuration principale Express + routes
  ├── server.js              # Point d'entrée du serveur (port 3000)
  ├── package.json           # Dépendances et scripts
  ├── .env                   # Variables d'environnement (DB, JWT, SMTP)
  ├── config/
  │   └── database.js        # Configuration Sequelize + connexion PostgreSQL
  ├── models/                # Modèles Sequelize
  │   ├── index.js           # Centralisation + associations
  │   ├── User.js            # Utilisateurs (auth, roles)
  │   ├── Product.js         # Produits
  │   ├── Category.js        # Catégories
  │   ├── Cart.js            # Paniers
  │   ├── CartItem.js        # Articles du panier
  │   ├── Order.js           # Commandes
  │   └── OrderItem.js       # Articles des commandes
  ├── routes/                # Routes API
  │   ├── authRoutes.js      # Authentification (login, register)
  │   ├── productRoutes.js   # CRUD produits
  │   ├── categoryRoutes.js  # CRUD catégories
  │   └── cartRoutes.js      # Gestion du panier
  ├── middleware/
  │   ├── authMiddleware.js  # Vérification JWT
  │   └── roleMiddleware.js  # Contrôle des rôles (admin, manager, user)
  ├── utils/
  │   └── jwt.js             # Génération/vérification tokens JWT
  └── scripts/
      └── syncDb.js          # Synchronisation DB (DESTRUCTIVE)

  ---
  Technologies utilisées

  | Technologie  | Version       | Usage                     |
  |--------------|---------------|---------------------------|
  | Node.js      | ESM (modules) | Runtime                   |
  | Express      | 5.1.0         | Framework web             |
  | Sequelize    | 6.37.7        | ORM PostgreSQL            |
  | PostgreSQL   | pg 8.16.3     | Base de données           |
  | bcrypt       | 6.0.0         | Hachage de mots de passe  |
  | jsonwebtoken | 9.0.2         | Authentification JWT      |
  | cors         | 2.8.5         | Gestion CORS              |
  | dotenv       | 17.2.3        | Variables d'environnement |
  | nodemon      | 3.1.10        | Dev hot-reload            |
```
  ---
 # Configuration de la base de données

  Base de données : ecommerce3_db sur PostgreSQLConnexion : localhost:5432Options Sequelize :
  - timestamps: true - CreatedAt/UpdatedAt automatiques
  - underscored: true - Noms de colonnes en snake_case
  - paranoid: true - Soft deletes (deleted_at)

  ---
  # Architecture des modèles
```bash
  Relations entre modèles

  User (1) ──┬── (N) Order
             └── (1) Cart

  Category (1) ── (N) Product

  Product (1) ──┬── (N) CartItem
                └── (N) OrderItem

  Cart (1) ── (N) CartItem

  Order (1) ── (N) OrderItem
```
  # Modèles principaux

  1. User (models/User.js)
    - Champs : name, email, password (bcrypt), role (user/manager/admin), isActive
    - Méthodes : comparePassword(), toSafeObject()
  2. Product (models/Product.js)
    - Champs : name, description, price, stock, categoryId, imageUrl
  3. Category (models/Category.js)
    - Champs : name, description, slug
  4. Cart/CartItem - Gestion du panier utilisateur
  5. Order/OrderItem - Gestion des commandes

  ---
  ### API Routes

  Authentification (/api/auth)

  - POST /register - Inscription
  - POST /login - Connexion (retourne JWT)

  Produits (/api/products)

  - CRUD complet avec recherche et filtrage

  Catégories (/api/categories)

  - Gestion des catégories de produits

  Panier (/api/cart)

  - Ajout/modification/suppression d'articles

  ### Routes protégées (requièrent JWT)

  - /api/users - Liste des utilisateurs (authentifié)
  - /api/profile - Profil utilisateur
  - /api/admin/* - Routes admin uniquement
  - /api/manager/* - Routes manager
  - /api/reports/* - Rapports (admin/manager)

  ---
  # Système d'authentification

  1. Inscription/Connexion → Génération JWT (expire en 3 jours)
  2. Token stocké côté client (localStorage frontend)
  3. Middleware authMiddleware vérifie le token sur routes protégées
  4. Middleware roleMiddleware contrôle les rôles :
    - requireAdmin - Admin uniquement
    - requireAdminOrManager - Admin ou Manager
    - requireRole('role') - Rôle spécifique

  ---
  # Scripts disponibles
```bash
  npm start          # Démarrage production (port 3000)
  npm run dev        # Mode développement avec nodemon
  npm run sync       # ⚠ DESTRUCTIF: Recrée toutes les tables
```
  ---
  Points importants

  # ✅ Points forts

  - Architecture modulaire et bien structurée
  - Utilisation d'ES modules (type: "module")
  - Système de rôles multi-niveaux (user/manager/admin)
  - Soft deletes activés (paranoid: true)
  - Middleware d'authentification JWT
  - CORS configuré pour toutes origines

  # ⚠ Points d'attention

  1. Sécurité .env : Contient des credentials en clair (à exclure de Git)
  2. CORS ouvert : origin: '*' accepte toutes les origines (à restreindre en prod)
  3. Script sync : force: true détruit toutes les données
  4. Port différent : .env spécifie port 3000, mais server.js utilise 3005 par défaut
  5. Pas de validation : Manque de validation des inputs (express-validator recommandé)
  6. Pas de seed : Pas de script de seeding pour données de test

  ---
  # Relation avec le projet global

  Ce projet semble être une version expérimentale/test parallèle aux autres itérations (sequelize_esm, frontend_sequelize_actu8_esm_reload) mentionnées
  dans le fichier CLAUDE.md du répertoire parent. Les principales différences :

  - Port différent (3000/3005 vs 3000 des autres versions)
  - Base de données différente (ecommerce3_db vs autres)
  - Structure simplifiée sans certains modules avancés (payment, shipment, reviews, inventory)

