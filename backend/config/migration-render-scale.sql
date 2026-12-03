-- Ajout de la colonne render_scale dans la table plans
-- Nécessaire pour corriger le calcul de surface des zones de situation.
ALTER TABLE plans ADD COLUMN IF NOT EXISTS render_scale NUMERIC(10,4) DEFAULT NULL;
