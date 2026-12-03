-- Historique des changements de statut des réserves
CREATE TABLE IF NOT EXISTS reserve_historique (
  id           SERIAL PRIMARY KEY,
  reserve_id   INTEGER NOT NULL REFERENCES annotations_constat(id) ON DELETE CASCADE,
  ancien_statut VARCHAR(50),
  nouveau_statut VARCHAR(50) NOT NULL,
  commentaire  TEXT,
  utilisateur_id INTEGER REFERENCES utilisateurs(id) ON DELETE SET NULL,
  utilisateur_nom VARCHAR(255),
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_reserve_historique_reserve ON reserve_historique(reserve_id);
