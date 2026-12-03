BEGIN;

CREATE TABLE IF NOT EXISTS entreprises (
    id         SERIAL PRIMARY KEY,
    nom        VARCHAR(255) NOT NULL,
    slug       VARCHAR(100) UNIQUE NOT NULL,
    email      VARCHAR(255),
    telephone  VARCHAR(30),
    adresse    TEXT,
    ville      VARCHAR(100),
    logo       TEXT,
    actif      BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_entreprises_slug ON entreprises(slug);

INSERT INTO entreprises (nom, slug, email)
VALUES ('Entreprise par défaut', 'default', 'admin@ekajy.fr')
ON CONFLICT (slug) DO NOTHING;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'entreprises_email_unique'
    ) THEN
        ALTER TABLE entreprises ADD CONSTRAINT entreprises_email_unique UNIQUE (email);
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS utilisateurs (
    id               SERIAL PRIMARY KEY,
    nom              VARCHAR(100) NOT NULL,
    email            VARCHAR(150) UNIQUE NOT NULL,
    mot_de_passe     TEXT NOT NULL,
    role             VARCHAR(50) NOT NULL DEFAULT 'intervenant',
    actif            BOOLEAN DEFAULT true,
    entreprise_id    INTEGER REFERENCES entreprises(id) ON DELETE SET NULL,
    invitation_token TEXT,
    compte_actif     BOOLEAN NOT NULL DEFAULT TRUE,
    reset_token      TEXT,
    reset_expires_at TIMESTAMPTZ,
    telephone        VARCHAR(30),
    created_at       TIMESTAMP DEFAULT NOW(),
    updated_at       TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_utilisateurs_entreprise       ON utilisateurs(entreprise_id);
CREATE INDEX IF NOT EXISTS idx_utilisateurs_invitation_token ON utilisateurs(invitation_token);
CREATE INDEX IF NOT EXISTS idx_utilisateurs_reset_token      ON utilisateurs(reset_token);

INSERT INTO utilisateurs (nom, email, mot_de_passe, role, actif, compte_actif)
VALUES (
    'Super Admin',
    'superadmin@ekajy.fr',
    '$2b$10$PLWxLjV/NOJWvXKLgTEA5OQ9NnPirIvdrWdUPRzM0UhqKn2BjFEqS',
    'superadmin', true, true
) ON CONFLICT (email) DO NOTHING;

INSERT INTO utilisateurs (nom, email, mot_de_passe, role, actif, compte_actif, entreprise_id)
VALUES (
    'Administrateur',
    'admin@ekajy.fr',
    '$2b$10$PLWxLjV/NOJWvXKLgTEA5OQ9NnPirIvdrWdUPRzM0UhqKn2BjFEqS',
    'editeur', true, true,
    (SELECT id FROM entreprises WHERE slug = 'default')
) ON CONFLICT (email) DO NOTHING;

INSERT INTO utilisateurs (nom, email, mot_de_passe, role, actif, compte_actif, entreprise_id)
VALUES (
    'Démo',
    'demo@ekajy.fr',
    '$2b$10$5sxNWAr4L4XtVm5D/TXQ7upaOgH28ZwV0uNOoveS3OhDmU8VqEG3u',
    'testeur', true, true,
    (SELECT id FROM entreprises WHERE slug = 'default')
) ON CONFLICT (email) DO NOTHING;

CREATE TABLE IF NOT EXISTS projets (
    id               SERIAL PRIMARY KEY,
    societe1         VARCHAR(255) DEFAULT 'ETC',
    nom              VARCHAR(255) NOT NULL,
    reference        VARCHAR(100) NOT NULL UNIQUE,
    adresse          TEXT NOT NULL,
    ville            VARCHAR(100),
    code_postal      VARCHAR(10) NOT NULL,
    telephone        VARCHAR(20) NOT NULL,
    email            VARCHAR(255) NOT NULL,
    nature           VARCHAR(100) NOT NULL DEFAULT 'Construction',
    phase            VARCHAR(100) NOT NULL DEFAULT 'Réception de supports',
    nb_zones_travaux INTEGER,
    nb_zones_totales INTEGER NOT NULL DEFAULT 0,
    surface          VARCHAR(50),
    date_debut       DATE,
    date_fin         DATE,
    maitre_doeuvre   VARCHAR(255),
    maitre_douvrage  VARCHAR(255),
    entreprise       VARCHAR(255),
    description      TEXT,
    statut           VARCHAR(50) DEFAULT 'en_cours',
    lots             JSONB DEFAULT '[]',
    entreprise_id    INTEGER NOT NULL REFERENCES entreprises(id) ON DELETE CASCADE,
    responsable_id   INTEGER REFERENCES utilisateurs(id) ON DELETE SET NULL,
    created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_projets_entreprise  ON projets(entreprise_id);
CREATE INDEX IF NOT EXISTS idx_projets_responsable ON projets(responsable_id);

CREATE TABLE IF NOT EXISTS intervenants (
    id             SERIAL PRIMARY KEY,
    projet_id      INTEGER NOT NULL REFERENCES projets(id) ON DELETE CASCADE,
    nom            VARCHAR(255) NOT NULL,
    email          VARCHAR(255),
    numero         VARCHAR(50),
    utilisateur_id INTEGER REFERENCES utilisateurs(id) ON DELETE SET NULL,
    created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_intervenants_projet      ON intervenants(projet_id);
CREATE INDEX IF NOT EXISTS idx_intervenants_utilisateur ON intervenants(utilisateur_id);

CREATE TABLE IF NOT EXISTS plans (
    id             SERIAL PRIMARY KEY,
    projet_id      INTEGER NOT NULL REFERENCES projets(id) ON DELETE CASCADE,
    page_number    INTEGER NOT NULL,
    batiment       VARCHAR(100),
    niveau         VARCHAR(100),
    type           VARCHAR(50),
    designation    VARCHAR(255),
    plan_situation VARCHAR(255),
    crop_data      TEXT,
    cropped_image  TEXT,
    fichier_pdf    TEXT NOT NULL,
    created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_plans_projet ON plans(projet_id);

CREATE TABLE IF NOT EXISTS zones (
    id         SERIAL PRIMARY KEY,
    plan_id    INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
    numero     VARCHAR(20) NOT NULL,
    typologie  VARCHAR(50) NOT NULL,
    x          FLOAT,
    y          FLOAT,
    width      FLOAT,
    height     FLOAT,
    points     JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_zones_plan ON zones(plan_id);

CREATE TABLE IF NOT EXISTS constats (
    id                   SERIAL PRIMARY KEY,
    projet_id            INTEGER NOT NULL REFERENCES projets(id) ON DELETE CASCADE,
    reference_doc        VARCHAR(100),
    titre_constat        VARCHAR(100) NOT NULL,
    date_constat         DATE NOT NULL,
    derniere_mise_a_jour DATE,
    date_butoir          DATE,
    phase_controle       VARCHAR(100),
    nature               VARCHAR(50) DEFAULT 'Réserve',
    lot_par_defaut       VARCHAR(100),
    statut               VARCHAR(50) DEFAULT 'Prêt',
    created_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_constats_projet ON constats(projet_id);

CREATE TABLE IF NOT EXISTS constat_plans (
    id         SERIAL PRIMARY KEY,
    constat_id INTEGER NOT NULL REFERENCES constats(id) ON DELETE CASCADE,
    plan_id    INTEGER NOT NULL REFERENCES plans(id)    ON DELETE CASCADE,
    niveau     VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(constat_id, plan_id)
);

CREATE INDEX IF NOT EXISTS idx_constat_plans_constat ON constat_plans(constat_id);
CREATE INDEX IF NOT EXISTS idx_constat_plans_plan    ON constat_plans(plan_id);

CREATE TABLE IF NOT EXISTS annotations_constat (
    id                SERIAL PRIMARY KEY,
    constat_plan_id   INTEGER NOT NULL REFERENCES constat_plans(id) ON DELETE CASCADE,
    numero            INTEGER,
    x                 FLOAT,
    y                 FLOAT,
    remarque          TEXT,
    couleur           VARCHAR(20) DEFAULT 'red',
    statut            VARCHAR(50) DEFAULT 'À corriger',
    lot               VARCHAR(100),
    zone_id           INTEGER REFERENCES zones(id) ON DELETE SET NULL,
    date_limite_levee DATE,
    created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_annotations_zone ON annotations_constat(zone_id);

CREATE TABLE IF NOT EXISTS constat_batiments (
    id                 SERIAL PRIMARY KEY,
    constat_id         INTEGER NOT NULL REFERENCES constats(id) ON DELETE CASCADE,
    batiment           VARCHAR(100) NOT NULL,
    nb_logements_total INTEGER NOT NULL,
    created_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(constat_id, batiment)
);

CREATE TABLE IF NOT EXISTS remarques (
    id            SERIAL PRIMARY KEY,
    annotation_id INTEGER NOT NULL REFERENCES annotations_constat(id) ON DELETE CASCADE,
    texte         TEXT NOT NULL,
    statut        VARCHAR(50) DEFAULT 'À corriger',
    lot           VARCHAR(100),
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS photos (
    id          SERIAL PRIMARY KEY,
    remarque_id INTEGER NOT NULL REFERENCES remarques(id) ON DELETE CASCADE,
    mime_type   VARCHAR(50) DEFAULT 'image/jpeg',
    donnees     BYTEA NOT NULL,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notifications (
    id             SERIAL PRIMARY KEY,
    utilisateur_id INTEGER NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    type           VARCHAR(50) DEFAULT 'constat_modifie',
    message        TEXT NOT NULL,
    projet_id      INTEGER REFERENCES projets(id)     ON DELETE SET NULL,
    constat_id     INTEGER REFERENCES constats(id)    ON DELETE SET NULL,
    entreprise_id  INTEGER REFERENCES entreprises(id) ON DELETE CASCADE,
    lu             BOOLEAN NOT NULL DEFAULT false,
    created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notif_user               ON notifications(utilisateur_id);
CREATE INDEX IF NOT EXISTS idx_notifications_entreprise ON notifications(entreprise_id);

CREATE TABLE IF NOT EXISTS documents_constat (
    id         SERIAL PRIMARY KEY,
    constat_id INTEGER NOT NULL REFERENCES constats(id) ON DELETE CASCADE,
    nom        TEXT NOT NULL,
    mime_type  TEXT NOT NULL DEFAULT 'application/pdf',
    taille     INTEGER,
    donnees    BYTEA NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_documents_constat_id ON documents_constat(constat_id);

CREATE TABLE IF NOT EXISTS reserve_historique (
    id              SERIAL PRIMARY KEY,
    reserve_id      INTEGER NOT NULL REFERENCES annotations_constat(id) ON DELETE CASCADE,
    ancien_statut   VARCHAR(50),
    nouveau_statut  VARCHAR(50) NOT NULL,
    commentaire     TEXT,
    utilisateur_id  INTEGER REFERENCES utilisateurs(id) ON DELETE SET NULL,
    utilisateur_nom VARCHAR(255),
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_reserve_historique_reserve ON reserve_historique(reserve_id);

CREATE TABLE IF NOT EXISTS demandes_affectation (
    id           SERIAL PRIMARY KEY,
    projet_id    INTEGER NOT NULL REFERENCES projets(id)      ON DELETE CASCADE,
    demandeur_id INTEGER NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    statut       VARCHAR(20) NOT NULL DEFAULT 'en_attente'
                 CHECK (statut IN ('en_attente', 'acceptee', 'refusee')),
    message      TEXT,
    traite_par   INTEGER REFERENCES utilisateurs(id),
    traite_le    TIMESTAMP,
    created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(projet_id, demandeur_id)
);

CREATE TABLE IF NOT EXISTS rapports_entretien (
    id              SERIAL PRIMARY KEY,
    projet_id       INTEGER NOT NULL REFERENCES projets(id)     ON DELETE CASCADE,
    entreprise_id   INTEGER          REFERENCES entreprises(id) ON DELETE CASCADE,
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

CREATE INDEX IF NOT EXISTS idx_rapports_projet     ON rapports_entretien(projet_id);
CREATE INDEX IF NOT EXISTS idx_rapports_entreprise ON rapports_entretien(entreprise_id);

CREATE TABLE IF NOT EXISTS annotations_plan (
    id         SERIAL PRIMARY KEY,
    plan_id    INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
    numero     INTEGER,
    x          FLOAT,
    y          FLOAT,
    remarque   TEXT,
    couleur    VARCHAR(20) DEFAULT 'red',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

COMMIT;
