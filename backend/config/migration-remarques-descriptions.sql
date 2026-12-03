ALTER TABLE annotation_descriptions
ADD COLUMN IF NOT EXISTS remarque TEXT;

ALTER TABLE annotations_constat
ADD COLUMN IF NOT EXISTS descriptions_personnalisees BOOLEAN NOT NULL DEFAULT FALSE;