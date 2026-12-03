-- Corrige les annotations avec l'ancien statut 'ouvert' → 'À corriger'
UPDATE annotations_constat
SET statut = 'À corriger'
WHERE statut = 'ouvert';

-- Met à jour la valeur par défaut de la colonne
ALTER TABLE annotations_constat
  ALTER COLUMN statut SET DEFAULT 'À corriger';
