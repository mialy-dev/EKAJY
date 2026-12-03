-- Identite visuelle et statut explicite des projets
ALTER TABLE projets ADD COLUMN IF NOT EXISTS logo_maitre_douvrage TEXT;
ALTER TABLE projets ADD COLUMN IF NOT EXISTS statut VARCHAR(50) DEFAULT 'remarques_localisation';
ALTER TABLE projets ALTER COLUMN statut SET DEFAULT 'remarques_localisation';
UPDATE projets SET statut = 'remarques_localisation' WHERE statut IS NULL OR statut IN ('nouveau', 'en_cours', 'termine');
UPDATE projets SET statut = 'remarques_localisation' WHERE statut = 'remarques_pastille';

-- Les zones projet utilisent désormais plans.plan_situation et zones.
DROP TABLE IF EXISTS zones_situation;
