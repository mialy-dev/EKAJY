-- Migration: Ajouter le champ numero_lot aux zones
-- Description: on garde un seul identifiant de zone (numero = numero_lot), pour éviter les doublons et les NULL.

ALTER TABLE zones ADD COLUMN IF NOT EXISTS numero_lot VARCHAR(50);

UPDATE zones
SET numero_lot = numero
WHERE numero_lot IS NULL;

ALTER TABLE zones ALTER COLUMN numero_lot DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_zones_numero_lot ON zones(numero_lot);
