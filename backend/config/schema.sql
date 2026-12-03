-- Table des projets
CREATE TABLE IF NOT EXISTS projets (
    id SERIAL PRIMARY KEY,
    societe1 VARCHAR(255) DEFAULT 'ETC',
    nom VARCHAR(255) NOT NULL,
    reference VARCHAR(100) NOT NULL UNIQUE,
    adresse TEXT NOT NULL,
    ville VARCHAR(100),
    code_postal VARCHAR(10) NOT NULL,
    telephone VARCHAR(20) NOT NULL,
    email VARCHAR(255) NOT NULL,
    nature VARCHAR(100) NOT NULL DEFAULT 'Construction',
    phase VARCHAR(100) NOT NULL DEFAULT 'Réception de supports',
    nb_zones_travaux INTEGER,
    nb_zones_totales INTEGER NOT NULL,
    surface VARCHAR(50),
    date_debut DATE,
    date_fin DATE,
    maitre_doeuvre VARCHAR(255),
    maitre_douvrage VARCHAR(255),
    logo_maitre_douvrage TEXT,
    entreprise VARCHAR(255),
    description TEXT,
    statut VARCHAR(50) DEFAULT 'en_cours',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table des intervenants
CREATE TABLE IF NOT EXISTS intervenants (
    id SERIAL PRIMARY KEY,
    projet_id INTEGER NOT NULL REFERENCES projets(id) ON DELETE CASCADE,
    nom VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    numero VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table des plans
CREATE TABLE IF NOT EXISTS plans (
    id SERIAL PRIMARY KEY,
    projet_id INTEGER NOT NULL REFERENCES projets(id) ON DELETE CASCADE,
    page_number INTEGER NOT NULL,
    batiment VARCHAR(100),
    niveau VARCHAR(100),
    type VARCHAR(50),
    designation VARCHAR(255),
    plan_situation VARCHAR(255),
    crop_data TEXT,
    cropped_image TEXT,
    fichier_pdf TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table des annotations sur les plans
CREATE TABLE IF NOT EXISTS annotations_plan (
    id SERIAL PRIMARY KEY,
    plan_id INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
    numero INTEGER,
    x FLOAT,
    y FLOAT,
    remarque TEXT,
    couleur VARCHAR(20) DEFAULT 'red',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table des constats
CREATE TABLE IF NOT EXISTS constats (
    id SERIAL PRIMARY KEY,
    projet_id INTEGER NOT NULL REFERENCES projets(id) ON DELETE CASCADE,
    reference_doc VARCHAR(100),
    titre_constat VARCHAR(100) NOT NULL,
    date_constat DATE NOT NULL,
    derniere_mise_a_jour DATE,
    date_butoir DATE,
    phase_controle VARCHAR(100),
    nature VARCHAR(50) DEFAULT 'Réserve',
    lot_par_defaut VARCHAR(100),
    statut VARCHAR(50) DEFAULT 'Prêt',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table de liaison entre constats et plans (plans sélectionnés pour un constat)
CREATE TABLE IF NOT EXISTS constat_plans (
    id SERIAL PRIMARY KEY,
    constat_id INTEGER NOT NULL REFERENCES constats(id) ON DELETE CASCADE,
    plan_id INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
    niveau VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(constat_id, plan_id)
);

-- Table des annotations sur les constats
CREATE TABLE IF NOT EXISTS annotations_constat (
    id SERIAL PRIMARY KEY,
    constat_plan_id INTEGER NOT NULL REFERENCES constat_plans(id) ON DELETE CASCADE,
    numero INTEGER,
    x FLOAT,
    y FLOAT,
    remarque TEXT,
    couleur VARCHAR(20) DEFAULT 'red',
    statut VARCHAR(50) DEFAULT 'À corriger',
    lot VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table des zones (logements/locaux à tester)
CREATE TABLE IF NOT EXISTS zones (
    id SERIAL PRIMARY KEY,
    plan_id INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
    numero VARCHAR(20) NOT NULL,
    numero_lot VARCHAR(50),
    typologie VARCHAR(50) NOT NULL,
    x FLOAT,
    y FLOAT,
    width FLOAT,
    height FLOAT,
    mesures JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_intervenants_projet ON intervenants(projet_id);
CREATE INDEX IF NOT EXISTS idx_plans_projet ON plans(projet_id);
CREATE INDEX IF NOT EXISTS idx_constats_projet ON constats(projet_id);
CREATE INDEX IF NOT EXISTS idx_constat_plans_constat ON constat_plans(constat_id);
CREATE INDEX IF NOT EXISTS idx_constat_plans_plan ON constat_plans(plan_id);

-- Coefficients du calcul des temps de tâche issus du fichier Excel
CREATE TABLE IF NOT EXISTS rendement_coefficients (
    id SERIAL PRIMARY KEY,
    libelle VARCHAR(255) NOT NULL UNIQUE,
    unite VARCHAR(10) NOT NULL CHECK (unite IN ('m2', 'ml')),
    coefficient NUMERIC(10,4) NOT NULL,
    coefficient_equipe NUMERIC(10,4) NOT NULL DEFAULT 1.5,
    hauteur_requise BOOLEAN NOT NULL DEFAULT FALSE,
    actif BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
