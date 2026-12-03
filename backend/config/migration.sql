-- Script de migration pour EKAJY
-- Ce script ajoute les colonnes manquantes et la table intervenants

-- 1. Ajout des colonnes manquantes dans la table projets
ALTER TABLE projets ADD COLUMN IF NOT EXISTS societe1 VARCHAR(255) DEFAULT 'ETC';
ALTER TABLE projets ADD COLUMN IF NOT EXISTS telephone VARCHAR(20);
ALTER TABLE projets ADD COLUMN IF NOT EXISTS email VARCHAR(255);
ALTER TABLE projets ADD COLUMN IF NOT EXISTS nature VARCHAR(100) DEFAULT 'Construction';
ALTER TABLE projets ADD COLUMN IF NOT EXISTS phase VARCHAR(100) DEFAULT 'Réception de supports';
ALTER TABLE projets ADD COLUMN IF NOT EXISTS nb_zones_travaux INTEGER;
ALTER TABLE projets ADD COLUMN IF NOT EXISTS nb_zones_totales INTEGER;
ALTER TABLE projets ADD COLUMN IF NOT EXISTS surface VARCHAR(50);

-- Rendre certains champs obligatoires (si vous voulez vraiment les forcer)
-- ALTER TABLE projets ALTER COLUMN adresse SET NOT NULL;
-- ALTER TABLE projets ALTER COLUMN code_postal SET NOT NULL;
-- ALTER TABLE projets ALTER COLUMN telephone SET NOT NULL;
-- ALTER TABLE projets ALTER COLUMN email SET NOT NULL;
-- ALTER TABLE projets ALTER COLUMN nb_zones_totales SET NOT NULL;

-- 2. Créer la table intervenants si elle n'existe pas
CREATE TABLE IF NOT EXISTS intervenants (
    id SERIAL PRIMARY KEY,
    projet_id INTEGER NOT NULL REFERENCES projets(id) ON DELETE CASCADE,
    nom VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    numero VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Modifier la table plans pour ajouter les nouvelles colonnes
ALTER TABLE plans ADD COLUMN IF NOT EXISTS page_number INTEGER;
ALTER TABLE plans ADD COLUMN IF NOT EXISTS batiment VARCHAR(100);
ALTER TABLE plans ADD COLUMN IF NOT EXISTS type VARCHAR(50);
ALTER TABLE plans ADD COLUMN IF NOT EXISTS designation VARCHAR(255);
ALTER TABLE plans ADD COLUMN IF NOT EXISTS plan_situation VARCHAR(255);
ALTER TABLE plans ADD COLUMN IF NOT EXISTS crop_data TEXT;
ALTER TABLE plans ADD COLUMN IF NOT EXISTS cropped_image TEXT;
ALTER TABLE plans ADD COLUMN IF NOT EXISTS fichier_pdf TEXT;

-- Renommer l'ancienne colonne si elle existe
-- ALTER TABLE plans RENAME COLUMN nom TO designation;
-- ALTER TABLE plans RENAME COLUMN fichier TO fichier_pdf;

-- 4. Créer les index pour améliorer les performances
CREATE INDEX IF NOT EXISTS idx_intervenants_projet ON intervenants(projet_id);
CREATE INDEX IF NOT EXISTS idx_plans_projet ON plans(projet_id);

-- 6. Créer la table zones
CREATE TABLE IF NOT EXISTS zones (
    id SERIAL PRIMARY KEY,
    plan_id INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
    numero VARCHAR(20) NOT NULL,
    typologie VARCHAR(50) NOT NULL,
    x FLOAT,
    y FLOAT,
    width FLOAT,
    height FLOAT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_zones_plan ON zones(plan_id);
ALTER TABLE zones ADD COLUMN IF NOT EXISTS x FLOAT;
ALTER TABLE zones ADD COLUMN IF NOT EXISTS y FLOAT;
ALTER TABLE zones ADD COLUMN IF NOT EXISTS width FLOAT;
ALTER TABLE zones ADD COLUMN IF NOT EXISTS height FLOAT;

DO $$
BEGIN
    RAISE NOTICE 'Migration terminée avec succès !';
END $$;
