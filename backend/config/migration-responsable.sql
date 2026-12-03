ALTER TABLE projets
  ADD COLUMN IF NOT EXISTS responsable_id INTEGER REFERENCES utilisateurs(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_projets_responsable ON projets(responsable_id);
