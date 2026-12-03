-- Migration : système invitation + reset password
ALTER TABLE utilisateurs
  ADD COLUMN IF NOT EXISTS invitation_token   TEXT,
  ADD COLUMN IF NOT EXISTS compte_actif       BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS reset_token        TEXT,
  ADD COLUMN IF NOT EXISTS reset_expires_at   TIMESTAMPTZ;

-- Index pour les lookups par token
CREATE INDEX IF NOT EXISTS idx_utilisateurs_invitation_token ON utilisateurs(invitation_token);
CREATE INDEX IF NOT EXISTS idx_utilisateurs_reset_token      ON utilisateurs(reset_token);
