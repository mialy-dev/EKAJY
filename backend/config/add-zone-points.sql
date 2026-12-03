ALTER TABLE zones ADD COLUMN IF NOT EXISTS points JSONB;
\echo 'Colonne points ajoutée à la table zones'
