CREATE TABLE IF NOT EXISTS demandes_affectation (
  id           SERIAL PRIMARY KEY,
  projet_id    INTEGER NOT NULL REFERENCES projets(id) ON DELETE CASCADE,
  demandeur_id INTEGER NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  statut       VARCHAR(20) NOT NULL DEFAULT 'en_attente' CHECK (statut IN ('en_attente','acceptee','refusee')),
  message      TEXT,
  traite_par   INTEGER REFERENCES utilisateurs(id),
  traite_le    TIMESTAMP,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(projet_id, demandeur_id)
);
