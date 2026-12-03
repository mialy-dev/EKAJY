-- Migration : table pv_mise_en_eau
-- Stocke les données saisies dans la modale PV de mise en eau,
-- une ligne par bâtiment (groupe) et par constat.

CREATE TABLE IF NOT EXISTS pv_mise_en_eau (
    id                  SERIAL PRIMARY KEY,
    constat_id          INTEGER NOT NULL REFERENCES constats(id) ON DELETE CASCADE,
    batiment            VARCHAR(100),                        -- clé du groupe (nom du bâtiment ou '' si unique)
    personnes_debut     JSONB    NOT NULL DEFAULT '[]',      -- [{ nom, visa }]
    personnes_fin       JSONB    NOT NULL DEFAULT '[]',      -- [{ nom, visa }]
    essai_par           VARCHAR(255),
    date_heure_debut    TIMESTAMP,
    date_heure_fin      TIMESTAMP,
    constat             VARCHAR(20) CHECK (constat IN ('ok', 'fuite')),  -- conforme / non conforme
    localisation_fuites TEXT,
    signatures          JSONB    NOT NULL DEFAULT '[]',      -- [{ id, label, dataURL }]
    created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (constat_id, batiment)
);

CREATE INDEX IF NOT EXISTS idx_pv_mise_en_eau_constat ON pv_mise_en_eau(constat_id);
