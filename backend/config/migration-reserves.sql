-- Ajoute updated_at à annotations_constat si absent
ALTER TABLE annotations_constat
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

-- Table notifications (si pas encore créée)
CREATE TABLE IF NOT EXISTS notifications (
  id             SERIAL PRIMARY KEY,
  utilisateur_id INTEGER NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  message        TEXT    NOT NULL,
  projet_id      INTEGER REFERENCES projets(id)  ON DELETE SET NULL,
  constat_id     INTEGER REFERENCES constats(id) ON DELETE SET NULL,
  lu             BOOLEAN NOT NULL DEFAULT false,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(utilisateur_id);
