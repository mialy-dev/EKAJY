-- Ajoute la colonne 'lot' manquante dans annotations_constat
ALTER TABLE annotations_constat
  ADD COLUMN IF NOT EXISTS lot VARCHAR(100);

-- Corrige aussi le statut par défaut
ALTER TABLE annotations_constat
  ALTER COLUMN statut SET DEFAULT 'À corriger';

-- Migre les anciens statuts 'ouvert' → 'À corriger'
UPDATE annotations_constat
SET statut = 'À corriger'
WHERE statut = 'ouvert';
