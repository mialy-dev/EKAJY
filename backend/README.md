# EKAJY - Backend Setup avec PostgreSQL

## Installation

1. Installer les dépendances :
```bash
cd backend
npm install
```

2. Configurer PostgreSQL :
   - Ouvrir pgAdmin4
   - Utiliser la base de données existante "ekajy"
   - Exécuter le script SQL dans `config/schema.sql` pour créer les tables

3. Configurer le fichier .env :
```env
PORT=5000
DB_HOST=localhost
DB_PORT=5432
DB_NAME=ekajy
DB_USER=postgres
DB_PASSWORD=votre_mot_de_passe
NODE_ENV=development
```

4. Démarrer le serveur :
```bash
npm run dev
```

Le serveur démarre sur http://localhost:5000

Pour appliquer une migration à une base existante :
```bash
node apply-migration.js migration-maitre-ouvrage-statut.sql
```

## Création des tables

Exécutez le fichier `config/schema.sql` dans pgAdmin pour créer :
- **projets** : Informations sur les projets
- **plans** : Plans associés aux projets
- **annotations_plan** : Annotations sur les plans
- **constats** : Constats pour les projets
- **constat_plans** : Plans sélectionnés pour un constat
- **annotations_constat** : Annotations sur les constats

## Routes API disponibles

### Projets
- `POST /api/projets` - Créer un projet
- `GET /api/projets` - Obtenir tous les projets
- `GET /api/projets/:id` - Obtenir un projet avec ses plans
- `PUT /api/projets/:id` - Mettre à jour un projet
- `DELETE /api/projets/:id` - Supprimer un projet
- `POST /api/projets/:id/plans` - Ajouter un plan

### Constats
- `POST /api/constats` - Créer un constat (nécessite un projet existant)
- `GET /api/constats` - Obtenir tous les constats
- `GET /api/constats/projet/:projetId` - Obtenir les constats d'un projet
- `GET /api/constats/:id` - Obtenir un constat avec ses plans
- `PUT /api/constats/:id` - Mettre à jour un constat
- `DELETE /api/constats/:id` - Supprimer un constat
- `POST /api/constats/:id/plans` - Ajouter un plan sélectionné au constat
- `POST /api/constats/:id/plans/:constatPlanId/annotations` - Ajouter une annotation

## Titres de constat disponibles
- Levée des réserves
- Livraison
- OPL
- OPR
- Pré OPL
- Pré OPR
- Réception
- Réception de supports
- PV d'essai
- Visite contrôle qualité
