-- Lier une annotation à sa zone (optionnel : NULL si annotation manuelle)
ALTER TABLE annotations_constat ADD COLUMN IF NOT EXISTS zone_id INTEGER REFERENCES zones(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_annotations_zone ON annotations_constat(zone_id);
\echo 'Colonne zone_id ajoutée à annotations_constat'
