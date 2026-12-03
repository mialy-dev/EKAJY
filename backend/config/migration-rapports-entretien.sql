-- Migration : table rapports_entretien
CREATE TABLE IF NOT EXISTS rapports_entretien (
  id              SERIAL PRIMARY KEY,
  projet_id       INTEGER NOT NULL REFERENCES projets(id) ON DELETE CASCADE,
  entreprise_id   INTEGER REFERENCES entreprises(id) ON DELETE CASCADE,
  date_visite     DATE NOT NULL,
  heure           VARCHAR(10),
  objet           TEXT,
  avancement      TEXT,
  points_positifs TEXT,
  problemes       TEXT,
  prochaine_date  DATE,
  observations    TEXT,
  participants    JSONB DEFAULT '[]',
  decisions       JSONB DEFAULT '[]',
  afficher_suivi  BOOLEAN DEFAULT false,
  created_by      INTEGER REFERENCES utilisateurs(id) ON DELETE SET NULL,
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_rapports_projet ON rapports_entretien(projet_id);
CREATE INDEX IF NOT EXISTS idx_rapports_entreprise ON rapports_entretien(entreprise_id);
