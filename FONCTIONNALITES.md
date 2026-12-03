# EKAJY — Documentation des fonctionnalités

Application web de rédaction, gestion et archivage des procès-verbaux de réunion et de projet (PV SHLMR).

---

## 🔐 Authentification

- Connexion par email / mot de passe
- Deux rôles : **éditeur** (accès complet) et **lecteur** (consultation uniquement)
- Session persistée dans le localStorage
- Déconnexion depuis le header
- Les boutons de création/modification sont masqués pour les lecteurs

---

## 🏗️ Projets

### Créer / Modifier un projet
Formulaire en onglets :

**Onglet Général**
- Société, nom du projet, adresse, code postal
- Téléphone, email
- Nature des travaux (Construction / Rénovation)
- Phase de contrôle en cours
- Nombre de zones totales et zones travaux
- Surface travaux
- Intervenants : saisie du nombre → génération automatique des fiches (nom, email, numéro)

**Onglet Locaux et plans**
- Import d'un fichier PDF multi-pages
- Génération automatique d'une image pour chaque page
- Tableau de configuration des plans : Type, Désignation, Bâtiment, Niveau
- Prévisualisation d'un plan avec zoom (molette) et pan (glisser)
- Recadrage manuel d'un plan (dessin d'un rectangle → extraction de l'image recadrée)
- Suppression du recadrage

### Importation des projets
- Réservée aux **administrateurs** uniquement
- Lors de l'importation, les informations suivantes sont enregistrées :
  - Nom du projet
  - Référence du chantier
  - Adresse
  - Plans du bâtiment

### Réattribution
- Un projet peut être transféré à un autre utilisateur
- Toutes les réattributions sont **historiées** afin de conserver une traçabilité complète

### Historique
- L'application conserve l'ensemble des actions effectuées sur chaque projet :
  - Création
  - Modification
  - Changement de responsable
  - Ajout de documents

### Liste des projets
- Tableau avec filtres : nom, nature, phase, archivé
- Sélection d'un projet → actions dans la toolbar
- **Créer** un nouveau projet
- **Modifier** un projet existant (double-clic ou bouton Modifier)
- **Copier** un projet (duplique avec "(copie)" dans le nom)
- **Archiver / Désarchiver** un projet
- **Supprimer** un projet
- Accès rapide à la liste des constats et des remarques

---

## 📋 Constats

### Créer un constat
Formulaire en onglets :

**Onglet Général**
- Sélection du projet lié
- Référence document
- Titre du constat (PV de mise en eau, PV d'autocontrôle, OPR, etc.)
- Date du constat et dernière mise à jour
- Phase de contrôle, nature (Réserve / Observation / Non-conformité)
- Lot par défaut (Carrelage, Étanchéité, Plomberie, etc.)
- Archivage du constat

**Onglet Locaux des constats**
- Sélection des plans du projet à inclure dans le constat (tableau avec cases à cocher)
- Tri automatique des plans par type (1.0, 1.1, 2.0…)

### Liste des constats
- Tableau avec filtres
- Ouverture d'un constat → vue de travail
- Modification d'un constat existant
- Suppression d'un constat

---

## 🗺️ Vue de travail (constat ouvert)

Interface à 3 colonnes redimensionnables :

### Sidebar gauche (panneaux)
- **Navigation** : miniature du plan actif avec les annotations
- **Plans Niveau** : liste des plans du constat, clic pour changer de plan actif
- **Config. bâtiments** : saisie du nombre total de logements par bâtiment (plafond par bâtiment, validé contre le nb_zones_travaux du projet)
- **Zones** : liste des zones marquées sur le plan actif (N° + typologie + bouton supprimer)
- **Zones par bâtiment** : récapitulatif du nombre de zones créées vs configurées, par bâtiment

### Centre — PlanViewer
- Affichage de l'image du plan actif
- **Zoom** : molette souris ou boutons +/− (×1 à ×4), zoom centré sur le curseur
- **Pan** : glisser le plan avec la souris
- **Réinitialiser** le zoom et le pan
- Barre de statut : projet / titre du constat
- Bouton **EXPORTER PDF**

### Sidebar droite (panneaux)
- **Annotations** : outils de travail sur le plan
  - **Annoter** : clic sur le plan → place un pin numéroté rouge
  - **Déplacer** : glisser un pin vers une nouvelle position
  - **Supprimer** : clic sur un pin → suppression avec confirmation
  - **Marquer zone** : dessiner un rectangle sur le plan → popup de saisie N° + typologie
- **Remarques** : formulaire de saisie pour l'annotation sélectionnée (remarque, statut, lot, photos)

---

## 📍 Marquage des zones

Fonctionnalité dédiée aux PV SHLMR (mise en eau, étanchéité) :

1. Activer le mode **"Marquer zone"** dans les outils (sidebar droite)
2. Dessiner un rectangle sur le plan (curseur croix)
3. Un popup apparaît → saisir le **numéro de zone** (ex: 7) et la **typologie** :
   - Douche italienne
   - Terrasse inaccessible
   - Terrasse accessible
4. La zone s'affiche en bleu sur le plan avec son numéro
5. Les zones sont sauvegardées en base liées au plan

**Validations :**
- Le bâtiment doit être configuré (nb logements) avant de pouvoir marquer des zones
- Numéro unique par bâtiment (tous niveaux confondus)
- Plafond par bâtiment (nb_logements_total configuré)
- Plafond global du chantier (nb_zones_travaux du projet)

---

## 📄 Génération PDF — PV de mise en eau

Cliquer sur **EXPORTER PDF** ouvre une modale de saisie complémentaire :

**Par bâtiment** (un onglet par bâtiment détecté) :
- Personnes présentes lors de la mise en eau (liste dynamique)
- Personnes présentes lors de la fin de l'essai (liste dynamique)
- Essai réalisé par (nom)
- Date et heure de mise en eau
- Date et heure de fin de l'essai
- Constat : Pas d'infiltrations / Infiltrations et/ou fuites (avec localisation)
- **Dupliquer vers tous** : copie les intervenants et le constat vers les autres bâtiments du même type

**Le PDF généré contient :**
- En-tête SHLMR (logo, titre, version, date)
- Page de garde : nom de l'opération, lot, personnes présentes
- Page ESSAI : zones groupées par typologie (ex: `Douche italienne : 1 - 3 - 7 - 11`), protocole, dates, constat
- Pages plans : image du plan avec annotations (pins numérotés), tableau des annotations (statut, lot, remarque, photos)

**Un PDF est généré par bâtiment** si le constat couvre plusieurs bâtiments.

---

## 💬 Remarques et photos

- Saisie d'une remarque texte sur une annotation
- Statut : À corriger / En cours / Levée
- Lot associé
- Ajout de photos (upload, stockées en base en binaire)
- Affichage des photos dans le PDF

---

## 📊 Liste des remarques

- Vue globale de toutes les remarques du projet
- Filtres par statut, lot, plan

---

## 🔔 Historique / Notifications

- Panneau latéral droit (icône cloche dans le header)
- Badge avec le nombre de notifications non lues
- Historique des actions récentes

---

## 👥 Gestion des utilisateurs

- Accessible depuis la toolbar (rôle éditeur uniquement)
- Création, modification, suppression d'utilisateurs
- Attribution des rôles (éditeur / lecteur)

---

## 🛠️ Scripts de base de données

| Script | Description |
|--------|-------------|
| `1-installer-base.bat` | Installation complète (nouvelle base) |
| `2-migrer-base-existante.bat` | Migration (base existante) |
| `3-verifier-base.bat` | Vérification de la configuration |
| `4-reinitialiser-donnees.bat` | Vider la base (garder structure) |
| `5-sauvegarder-base.bat` | Créer une sauvegarde |
| `6-restaurer-sauvegarde.bat` | Restaurer une sauvegarde |
| `7-ouvrir-psql.bat` | Console SQL |
| `8-inserer-donnees-test.bat` | Ajouter 3 projets de test |
| `9-ajouter-table-zones.bat` | Créer la table zones (coordonnées) |
| `11-creer-utilisateurs.bat` | Créer les utilisateurs initiaux |

---

## 🏗️ Architecture technique

### Backend — Node.js + Express + PostgreSQL
- Port : **5000**
- API REST
- Authentification JWT
- Transactions SQL pour l'intégrité des données
- Cascade DELETE sur toutes les relations

### Frontend — React + Vite
- Port : **5173**
- React 19
- Tailwind CSS + CSS custom
- Design rétro (Windows 95/2000)
- Génération PDF côté client (html2pdf.js)
- Import et recadrage de PDF (pdfjs-dist)

### Base de données PostgreSQL

| Table | Description |
|-------|-------------|
| `projets` | Projets avec toutes leurs métadonnées |
| `intervenants` | Contacts liés à un projet |
| `plans` | Plans PDF (image, bâtiment, niveau, recadrage) |
| `constats` | PV liés à un projet |
| `constat_plans` | Plans sélectionnés pour un constat |
| `annotations_constat` | Pins placés sur un plan de constat |
| `remarques` | Texte + statut + lot d'une annotation |
| `photos` | Photos binaires liées à une remarque |
| `zones` | Zones marquées sur un plan (N°, typologie, coordonnées) |
| `batiments_config` | Nb logements total par bâtiment et par constat |
| `utilisateurs` | Comptes utilisateurs avec rôles |

---

## ⚙️ Prérequis

- Node.js 18+
- PostgreSQL 12+
- npm

## 🚀 Démarrage

```bash
# 1. Créer la base
Double-cliquez sur : 1-installer-base.bat

# 2. Configurer
cp backend/.env.example backend/.env
# Modifier DB_PASSWORD dans backend/.env

# 3. Lancer
npm run dev
```

- Frontend : http://localhost:5173
- Backend : http://localhost:5000
