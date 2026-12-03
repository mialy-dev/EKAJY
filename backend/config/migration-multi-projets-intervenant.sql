-- Permettre à un intervenant d'être assigné à plusieurs projets
DROP INDEX IF EXISTS uniq_intervenant_utilisateur;

-- Empêcher uniquement le doublon (même utilisateur sur le même projet)
CREATE UNIQUE INDEX IF NOT EXISTS uniq_intervenant_par_projet
  ON intervenants(utilisateur_id, projet_id)
  WHERE utilisateur_id IS NOT NULL;
