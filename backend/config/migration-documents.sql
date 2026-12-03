CREATE TABLE IF NOT EXISTS documents_constat (
  id          SERIAL PRIMARY KEY,
  constat_id  INTEGER NOT NULL REFERENCES constats(id) ON DELETE CASCADE,
  nom         TEXT    NOT NULL,
  mime_type   TEXT    NOT NULL DEFAULT 'application/pdf',
  taille      INTEGER,
  donnees     BYTEA   NOT NULL,
  created_at  TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_documents_constat_id ON documents_constat(constat_id);
