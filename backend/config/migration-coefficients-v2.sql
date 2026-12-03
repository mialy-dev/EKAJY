-- Mise à jour des coefficients selon tableau Excel fourni
-- Surface courante = coefficient principal, accessoires gérés côté contrôleur

INSERT INTO rendement_coefficients (libelle, unite, coefficient, coefficient_equipe, hauteur_requise)
VALUES
  -- Terrasses (lignes 1-5) : surface courante × 10,50
  ('Terrasse inaccessible',                          'm2', 10.50, 1.5, FALSE),
  ('Terrasse accessible isolée sous dalle sur plot', 'm2', 10.50, 1.5, FALSE),
  ('Terrasse acc. non isolée RDC',                   'm2', 10.50, 1.5, FALSE),
  ('Terrasse multifonction non isolée RDC',          'm2', 10.50, 1.5, FALSE),
  ('Terrasse non isolée sous RVT',                   'm2', 10.50, 1.5, FALSE),
  -- Terrasse jardin (ligne 7) : surface courante × 8,00
  ('Terrasse jardin',                                'm2',  8.00, 1.5, FALSE),
  -- Drain, filtre, terre (ligne 8)
  ('Drain, filtre, terre',                           'ml', 10.00, 1.5, TRUE),
  -- SEL (lignes 9-13) : surface courante × 4,50
  ('SEL INT + PÉNÉ',                                 'm2',  4.50, 1.5, FALSE),
  ('SEL EXT',                                        'm2',  4.50, 1.5, FALSE),
  ('SEL CASQUETTE',                                  'm2',  4.50, 1.5, FALSE),
  ('Équerre',                                        'ml',  3.50, 1.5, FALSE),
  ('Local ECS & AEP',                                'm2',  4.50, 1.5, FALSE),
  -- Protection lourde (ligne 14)
  ('Protection lourde / Dalle béton sur plot',       'm2', 25.00, 1.5, FALSE),
  -- Couvertine (ligne 15)
  ('Couvertine',                                     'ml', 35.00, 1.5, FALSE)
ON CONFLICT (libelle) DO UPDATE SET
  unite             = EXCLUDED.unite,
  coefficient       = EXCLUDED.coefficient,
  coefficient_equipe= EXCLUDED.coefficient_equipe,
  hauteur_requise   = EXCLUDED.hauteur_requise,
  actif             = TRUE,
  updated_at        = CURRENT_TIMESTAMP;
