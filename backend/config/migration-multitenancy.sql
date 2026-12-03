-- ══════════════════════════════════════════════════════════════
-- MIGRATION MULTI-TENANCY — Architecture SaaS mono-base
-- ══════════════════════════════════════════════════════════════

-- 1. Table entreprises
CREATE TABLE IF NOT EXISTS entreprises (
    id         SERIAL PRIMARY KEY,
    nom        VARCHAR(255) NOT NULL,
    slug       VARCHAR(100) UNIQUE NOT NULL,
    email      VARCHAR(255),
    telephone  VARCHAR(30),
    actif      BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW()
);

-- 2. Entreprise par défaut pour les données existantes
INSERT INTO entreprises (nom, slug, email)
VALUES ('Entreprise par défaut', 'default', 'admin@ekajy.fr')
ON CONFLICT (slug) DO NOTHING;

-- 3. utilisateurs.entreprise_id
ALTER TABLE utilisateurs ADD COLUMN IF NOT EXISTS entreprise_id INTEGER REFERENCES entreprises(id) ON DELETE SET NULL;
UPDATE utilisateurs SET entreprise_id = (SELECT id FROM entreprises WHERE slug = 'default') WHERE entreprise_id IS NULL;

-- 4. projets.entreprise_id
ALTER TABLE projets ADD COLUMN IF NOT EXISTS entreprise_id INTEGER REFERENCES entreprises(id) ON DELETE CASCADE;
UPDATE projets SET entreprise_id = (SELECT id FROM entreprises WHERE slug = 'default') WHERE entreprise_id IS NULL;
ALTER TABLE projets ALTER COLUMN entreprise_id SET NOT NULL;

-- 5. notifications.entreprise_id
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS entreprise_id INTEGER REFERENCES entreprises(id) ON DELETE CASCADE;
UPDATE notifications SET entreprise_id = (SELECT id FROM entreprises WHERE slug = 'default') WHERE entreprise_id IS NULL;

-- 6. Index performances
CREATE INDEX IF NOT EXISTS idx_entreprises_slug         ON entreprises(slug);
CREATE INDEX IF NOT EXISTS idx_utilisateurs_entreprise  ON utilisateurs(entreprise_id);
CREATE INDEX IF NOT EXISTS idx_projets_entreprise       ON projets(entreprise_id);
CREATE INDEX IF NOT EXISTS idx_notifications_entreprise ON notifications(entreprise_id);

DO $$
BEGIN
    RAISE NOTICE 'Migration multi-tenancy terminée avec succès.';
END $$;
