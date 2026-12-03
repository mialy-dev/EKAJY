// models/rendementModel.js
const pool = require('../config/database');

/** Charge les coefficients Excel, indexés par libellé normalisé côté contrôleur. */
async function getCoefficients() {
  const { rows } = await pool.query(
    `SELECT libelle, unite, coefficient, coefficient_equipe, hauteur_requise
     FROM rendement_coefficients
     WHERE actif = TRUE`
  );
  return rows.map(row => ({
    libelle: row.libelle,
    unite: row.unite,
    coefficient: Number(row.coefficient),
    coefficientEquipe: Number(row.coefficient_equipe),
    hauteurRequise: row.hauteur_requise,
  }));
}

/**
 * Récupère le nombre d'ouvriers configuré pour un projet.
 */
async function getNombreOuvriersProjet(projetId) {
  const { rows } = await pool.query(
    `SELECT nombre_ouvriers FROM projets WHERE id = $1`,
    [projetId]
  );
  return rows[0]?.nombre_ouvriers ?? null;
  return null
}

/**
 * Récupère les zones d'un projet (avec typologie + surface).
 * `zones` n'a pas de projet_id direct — on passe par `plans` (zones.plan_id → plans.id → plans.projet_id).
 */
async function getZonesParProjet(projetId) {
  const { rows } = await pool.query(
    `SELECT z.id, z.typologie, z.surface, z.perimetre, z.mesures, p.batiment
     FROM zones z
     JOIN plans p ON z.plan_id = p.id
     WHERE p.projet_id = $1`,
    [projetId]
  );
  return rows;
}

module.exports = {
  getCoefficients,
  getNombreOuvriersProjet,
  getZonesParProjet,
};