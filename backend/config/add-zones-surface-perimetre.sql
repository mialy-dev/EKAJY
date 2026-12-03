ALTER TABLE zones ADD COLUMN IF NOT EXISTS points       JSONB;
ALTER TABLE zones ADD COLUMN IF NOT EXISTS surface      FLOAT;
ALTER TABLE zones ADD COLUMN IF NOT EXISTS perimetre    FLOAT;
ALTER TABLE zones ADD COLUMN IF NOT EXISTS accessoires  JSONB;
ALTER TABLE zones ADD COLUMN IF NOT EXISTS numero_lot   VARCHAR(50);
\echo 'Colonnes points/surface/perimetre/accessoires/numero_lot ajoutées à zones'
