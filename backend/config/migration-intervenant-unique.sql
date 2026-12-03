-- 1 intervenant (utilisateur) = 1 seul projet
ALTER TABLE intervenants
  ADD COLUMN IF NOT EXISTS utilisateur_id INTEGER REFERENCES utilisateurs(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_intervenants_utilisateur ON intervenants(utilisateur_id);

-- Nettoyer les doublons : garder uniquement la ligne la plus récente par utilisateur_id
DELETE FROM intervenants
WHERE id NOT IN (
  SELECT DISTINCT ON (utilisateur_id) id
  FROM intervenants
  WHERE utilisateur_id IS NOT NULL
  ORDER BY utilisateur_id, created_at DESC
);

-- Garantir qu'un utilisateur ne peut être intervenant que sur un seul projet
CREATE UNIQUE INDEX IF NOT EXISTS uniq_intervenant_utilisateur
  ON intervenants(utilisateur_id)
  WHERE utilisateur_id IS NOT NULL;
