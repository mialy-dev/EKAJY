-- Coefficients issus du fichier Excel Temps de tache
CREATE TABLE IF NOT EXISTS rendement_coefficients (
    id SERIAL PRIMARY KEY,
    libelle VARCHAR(255) NOT NULL UNIQUE,
    unite VARCHAR(10) NOT NULL CHECK (unite IN ('m2', 'ml')),
    coefficient NUMERIC(10,4) NOT NULL,
    coefficient_equipe NUMERIC(10,4) NOT NULL DEFAULT 1.5,
    actif BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE rendement_coefficients
  ADD COLUMN IF NOT EXISTS coefficient_equipe NUMERIC(10,4) NOT NULL DEFAULT 1.5;
ALTER TABLE rendement_coefficients
  ADD COLUMN IF NOT EXISTS hauteur_requise BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE zones ADD COLUMN IF NOT EXISTS mesures JSONB;

INSERT INTO rendement_coefficients (libelle, unite, coefficient, coefficient_equipe, hauteur_requise)
VALUES
  ('Terrasse inaccessible', 'm2', 10.50, 1.5, FALSE),
  ('Terrasse accessible isolée', 'm2', 10.50, 1.5, FALSE),
  ('Terrasse accessible isolée sous dalle sur plot', 'm2', 10.50, 1.5, FALSE),
  ('Terrasse accessible non isolée', 'm2', 10.50, 1.5, FALSE),
  ('Terrasse acc. non isolée RDC', 'm2', 10.50, 1.5, FALSE),
  ('Terrasse multifonction non isolée', 'm2', 10.50, 1.5, FALSE),
  ('Terrasse multifonction non isolée RDC', 'm2', 10.50, 1.5, FALSE),
  ('Terrasse non isolée sous RVT', 'm2', 10.50, 1.5, FALSE),
  ('Terrasse jardin', 'm2', 8.00, 1.5, FALSE),
  ('Terrasses et jardin', 'm2', 8.00, 1.5, FALSE),
  ('Drain, filtre, terre', 'ml', 10.00, 1.5, TRUE),
  ('SEL SDB', 'm2', 4.50, 1.5, FALSE),
  ('SEL coursives', 'm2', 4.50, 1.5, FALSE),
  ('SEL varangues', 'm2', 4.50, 1.5, FALSE),
  ('SEL INT + PÉNÉ', 'm2', 4.50, 1.5, FALSE),
  ('SEL EXT', 'm2', 4.50, 1.5, FALSE),
  ('SEL CASQUETTE', 'm2', 4.50, 1.5, FALSE),
  ('Local ECS & AEP', 'm2', 4.50, 1.5, FALSE),
  ('Pénétration', 'ml', 3.50, 1.5, FALSE),
  ('Étanchéité non circulable', 'm2', 10.50, 1.5, FALSE),
  ('Étanchéité circulable', 'm2', 10.50, 1.5, FALSE),
  ('Couvertine', 'ml', 35.00, 1.5, FALSE)
ON CONFLICT (libelle) DO UPDATE SET
  unite = EXCLUDED.unite,
  coefficient = EXCLUDED.coefficient,
  coefficient_equipe = EXCLUDED.coefficient_equipe,
  hauteur_requise = EXCLUDED.hauteur_requise,
  actif = TRUE,
  updated_at = CURRENT_TIMESTAMP;
