# Documentation des APIs — Application EKAJY

---

## Informations générales

- **Base URL** : `http://localhost:5000/api`
- **Authentification** : Token JWT à envoyer dans le header `Authorization: Bearer <token>`
- **Format** : JSON
- **Accès public** : uniquement les routes d'authentification (login, activation, reset)
- **Accès protégé** : toutes les autres routes nécessitent un token JWT valide

---

## 1. Authentification — `/api/auth`

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| POST | `/api/auth/login` | Public | Connexion avec email + mot de passe. Retourne un token JWT et les infos utilisateur |
| POST | `/api/auth/activer-compte` | Public | Activation du compte via le token reçu par email. Définit le mot de passe et active l'accès |
| POST | `/api/auth/mot-de-passe-oublie` | Public | Envoie un email de réinitialisation si l'adresse existe |
| POST | `/api/auth/reset-password` | Public | Réinitialise le mot de passe via le token reçu par email (valable 1h) |
| GET | `/api/auth/me` | Authentifié | Retourne les informations de l'utilisateur connecté |

---

## 2. Projets — `/api/projets`

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| GET | `/api/projets` | Authentifié | Liste tous les projets de l'entreprise connectée |
| GET | `/api/projets/:id` | Authentifié | Détail d'un projet par son identifiant |
| POST | `/api/projets` | Éditeur | Crée un nouveau projet |
| PUT | `/api/projets/:id` | Éditeur | Met à jour les informations d'un projet |
| PATCH | `/api/projets/:id/statut` | Éditeur | Change le statut d'un projet (ex : en_cours, archive) |
| DELETE | `/api/projets/:id` | Éditeur | Supprime un projet et toutes ses données associées |
| POST | `/api/projets/:id/plans` | Éditeur | Ajoute un plan PDF à un projet |

---

## 3. Constats — `/api/constats`

### Gestion des constats

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| GET | `/api/constats` | Authentifié | Liste tous les constats de l'entreprise |
| GET | `/api/constats/projet/:projetId` | Authentifié | Liste les constats d'un projet spécifique |
| GET | `/api/constats/:id` | Authentifié | Détail d'un constat avec ses plans |
| POST | `/api/constats` | Authentifié | Crée un nouveau constat |
| PUT | `/api/constats/:id` | Authentifié | Met à jour un constat |
| PATCH | `/api/constats/:id/statut` | Authentifié | Change le statut d'un constat |
| POST | `/api/constats/:id/finaliser` | Authentifié | Finalise un constat (statut final après génération PDF) |
| DELETE | `/api/constats/:id` | Authentifié | Supprime un constat |
| POST | `/api/constats/:id/plans` | Authentifié | Associe un plan existant à un constat |

### Annotations

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| GET | `/api/constats/:id/plans/:planId/annotations` | Authentifié | Liste les annotations d'un plan dans un constat |
| POST | `/api/constats/:id/plans/:planId/annotations` | Authentifié | Ajoute une annotation sur un plan (position x/y, statut, lot) |
| PUT | `/api/constats/:id/annotations/:annoId` | Authentifié | Modifie une annotation (position, remarque, statut, lot) |
| DELETE | `/api/constats/:id/annotations/:annoId` | Authentifié | Supprime une annotation |

### Export PDF

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| GET | `/api/constats/:id/pv-pdf` | Authentifié | Génère et retourne le PV en PDF côté serveur |
| POST | `/api/constats/:id/envoyer-pv` | Authentifié | Envoie le PV par email aux destinataires |
| GET | `/api/constats/:id/plans-avec-annotations` | Authentifié | Retourne tous les plans avec leurs annotations et photos (utilisé pour la génération PDF côté client) |

### Zones (logements à tester)

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| GET | `/api/constats/:id/zones` | Authentifié | Liste toutes les zones du chantier (tous bâtiments/plans confondus) |
| GET | `/api/constats/:id/plans/:planId/zones` | Authentifié | Liste les zones d'un plan spécifique |
| POST | `/api/constats/:id/plans/:planId/zones` | Authentifié | Crée une zone sur un plan (avec vérification du plafond par bâtiment) |
| PUT | `/api/constats/:id/plans/:planId/zones/:zoneId` | Authentifié | Modifie la typologie d'une zone |
| DELETE | `/api/constats/:id/plans/:planId/zones/:zoneId` | Authentifié | Supprime une zone et son annotation liée |

### Configuration des bâtiments

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| GET | `/api/constats/:id/batiments` | Authentifié | Récupère le nombre de logements configuré par bâtiment pour ce constat |
| POST | `/api/constats/:id/batiments` | Authentifié | Définit ou met à jour le nombre total de logements d'un bâtiment pour ce constat |

---

## 4. Réserves — `/api/reserves`

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| GET | `/api/reserves` | Authentifié | Liste les réserves actives. L'éditeur voit tout, l'intervenant voit uniquement ses projets |
| PATCH | `/api/reserves/:annoId/statut` | Authentifié | Change le statut d'une réserve (À corriger / En cours / Levée) et notifie tous les utilisateurs |
| PATCH | `/api/reserves/:annoId/date-limite` | Authentifié | Définit ou modifie la date limite de levée d'une réserve |

---

## 5. Remarques et Photos — `/api`

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| GET | `/api/remarques` | Authentifié | Liste toutes les remarques |
| GET | `/api/annotations/:annotationId/remarques` | Authentifié | Liste les remarques d'une annotation spécifique |
| GET | `/api/remarques/suggestions` | Authentifié | Retourne des suggestions de texte pour les remarques |
| POST | `/api/annotations/:annotationId/remarques` | Authentifié | Ajoute une remarque à une annotation |
| PUT | `/api/remarques/:id` | Authentifié | Modifie une remarque |
| DELETE | `/api/remarques/:id` | Authentifié | Supprime une remarque |
| POST | `/api/remarques/:remarqueId/photos` | Authentifié | Ajoute une photo à une remarque |
| GET | `/api/photos/:id` | Authentifié | Récupère une photo par son identifiant |
| DELETE | `/api/photos/:id` | Authentifié | Supprime une photo |

---

## 6. Documents — `/api`

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| GET | `/api/constats/:id/documents` | Authentifié | Liste les documents PDF attachés à un constat |
| POST | `/api/constats/:id/documents` | Authentifié | Upload un fichier PDF sur un constat (max 50 Mo) |
| GET | `/api/documents/:id/fichier` | Authentifié | Télécharge ou affiche un document PDF |
| DELETE | `/api/documents/:id` | Authentifié | Supprime un document |

---

## 7. Notifications — `/api/notifications`

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| GET | `/api/notifications/non-lues-count` | Authentifié | Retourne le nombre de notifications non lues (utilisé pour le badge dans l'interface) |
| GET | `/api/notifications` | Authentifié | Liste toutes les notifications de l'utilisateur connecté |
| PATCH | `/api/notifications/lire-tout` | Authentifié | Marque toutes les notifications comme lues |
| PATCH | `/api/notifications/:id/lu` | Authentifié | Marque une notification spécifique comme lue |
| DELETE | `/api/notifications/tout` | Authentifié | Supprime toutes les notifications |
| DELETE | `/api/notifications/selection` | Authentifié | Supprime une sélection de notifications |
| DELETE | `/api/notifications/:id` | Authentifié | Supprime une notification spécifique |

---

## 8. Statistiques — `/api/stats`

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| GET | `/api/stats` | Authentifié | Tableau de bord global : nombre de projets, constats, réserves, réserves en retard, utilisateurs actifs |
| GET | `/api/stats/avancements` | Authentifié | Avancement par projet avec comptage des réserves par statut |
| GET | `/api/stats/projet/:id/reserves` | Authentifié | Détail des réserves d'un projet avec statistiques par mois et par intervenant |

---

## 9. Utilisateurs — `/api/utilisateurs`

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| GET | `/api/utilisateurs/suggestions` | Authentifié | Retourne des suggestions d'utilisateurs (pour l'autocomplétion) |
| GET | `/api/utilisateurs` | Authentifié | Liste tous les utilisateurs de l'entreprise |
| POST | `/api/utilisateurs` | Éditeur | Crée un utilisateur et envoie un email d'invitation |
| POST | `/api/utilisateurs/masse` | Éditeur | Crée plusieurs utilisateurs en une seule requête |
| PATCH | `/api/utilisateurs/:id` | Éditeur | Modifie les informations d'un utilisateur (nom, rôle, statut actif) |
| DELETE | `/api/utilisateurs/:id` | Éditeur | Supprime un utilisateur |

---

## 10. Entreprise — `/api/entreprise`

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| GET | `/api/entreprise` | Authentifié | Récupère le profil de l'entreprise de l'utilisateur connecté |
| PUT | `/api/entreprise` | Éditeur | Met à jour le profil de l'entreprise (nom, email, téléphone, adresse, logo) |

---

## 11. Administration EKAJY — `/api/admin/entreprises`

> Ces routes sont réservées au **super-administrateur EKAJY** uniquement.

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| GET | `/api/admin/entreprises` | Super Admin | Liste toutes les entreprises avec leur nombre d'utilisateurs et de projets |
| GET | `/api/admin/entreprises/:id` | Super Admin | Détail d'une entreprise |
| POST | `/api/admin/entreprises` | Super Admin | Crée une nouvelle entreprise + son premier compte éditeur et envoie l'email d'invitation |
| PUT | `/api/admin/entreprises/:id` | Super Admin | Modifie les informations d'une entreprise (nom, email, statut actif) |
| DELETE | `/api/admin/entreprises/:id` | Super Admin | Supprime une entreprise et tous ses utilisateurs |

---

## 12. Demandes d'affectation — `/api/demandes`

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| POST | `/api/demandes` | Authentifié | Soumet une demande d'affectation à un projet |
| GET | `/api/demandes/miennes` | Authentifié | Liste les demandes soumises par l'utilisateur connecté |
| GET | `/api/demandes/projets-disponibles` | Authentifié | Liste les projets disponibles pour une demande d'affectation |
| GET | `/api/demandes` | Éditeur | Liste toutes les demandes en attente de traitement |
| PATCH | `/api/demandes/:id` | Éditeur | Accepte ou refuse une demande d'affectation |

---

## 13. Rapports d'entretien — `/api/rapports-entretien`

| Méthode | Route | Accès | Description |
|---------|-------|-------|-------------|
| GET | `/api/rapports-entretien` | Authentifié | Liste tous les rapports d'entretien de l'entreprise |
| GET | `/api/rapports-entretien/suivi` | Authentifié | Liste les rapports avec suivi activé |
| POST | `/api/rapports-entretien` | Authentifié | Crée un nouveau rapport d'entretien |
| PUT | `/api/rapports-entretien/:id` | Authentifié | Modifie un rapport d'entretien |
| PATCH | `/api/rapports-entretien/:id/suivi` | Authentifié | Active ou désactive le suivi d'un rapport |
| DELETE | `/api/rapports-entretien/:id` | Authentifié | Supprime un rapport d'entretien |

---

## Niveaux d'accès

| Rôle | Description |
|------|-------------|
| **Public** | Aucune authentification requise |
| **Authentifié** | Token JWT valide requis (tous les utilisateurs connectés) |
| **Éditeur** | Rôle `editeur` requis — gestion complète des données |
| **Super Admin** | Rôle `superadmin` requis — administration globale de la plateforme EKAJY |

---

## Codes de réponse HTTP

| Code | Signification |
|------|---------------|
| 200 | Succès |
| 201 | Ressource créée avec succès |
| 400 | Données invalides ou manquantes |
| 401 | Non authentifié (token manquant ou invalide) |
| 403 | Accès refusé (rôle insuffisant) |
| 404 | Ressource non trouvée |
| 500 | Erreur serveur interne |
