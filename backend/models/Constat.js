const pool = require('../config/database');
const { formatCroppedImage } = require('../helpers/imageHelper');

const ConstatModel = {
  async creer(client, { projet, referenceDoc, titreConstat, dateConstat, derniereMiseAJour, phaseControle, nature, lotParDefaut }, entreprise_id) {
    const result = await client.query(
      `INSERT INTO constats (projet_id, reference_doc, titre_constat, date_constat,
       derniere_mise_a_jour, phase_controle, nature, lot_par_defaut)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [projet, referenceDoc, titreConstat, dateConstat, derniereMiseAJour, phaseControle, nature, lotParDefaut]
    );
    return result.rows[0];
  },

  async ajouterPlans(client, constatId, plansIds) {
    for (const planId of plansIds) {
      await client.query(
        'INSERT INTO constat_plans (constat_id, plan_id) VALUES ($1, $2)',
        [constatId, planId]
      );
    }
  },

  async obtenirTous(entreprise_id) {
    const result = await pool.query(
      `SELECT c.*, p.nom as projet_nom, p.reference as projet_reference,
              p.maitre_douvrage, p.logo_maitre_douvrage, p.lots as projet_lots
       FROM constats c
       JOIN projets p ON c.projet_id = p.id
      WHERE p.entreprise_id = $1 AND p.statut <> 'archive'
       ORDER BY c.created_at DESC`,
      [entreprise_id]
    );
    return result.rows;
  },

  async obtenirParProjet(projetId) {
    const result = await pool.query(
      `SELECT c.*
       FROM constats c
       JOIN projets p ON p.id = c.projet_id
       WHERE c.projet_id = $1 AND p.statut <> 'archive'
       ORDER BY c.created_at DESC`,
      [projetId]
    );
    return result.rows;
  },

  async obtenirParId(id) {
    const result = await pool.query(
      `SELECT c.*, p.nom as projet_nom, p.reference as projet_reference,
              p.maitre_douvrage, p.logo_maitre_douvrage, p.lots as projet_lots
       FROM constats c
       JOIN projets p ON c.projet_id = p.id
      WHERE c.id = $1 AND p.statut <> 'archive'`,
      [id]
    );
    if (result.rows.length === 0) return null;

    const plansResult = await pool.query(
      `SELECT pl.id, pl.page_number, pl.type, pl.batiment, pl.niveau, pl.designation, pl.cropped_image, pl.fichier_pdf, pl.plan_situation, pl.render_scale, pl.pdf_width_pt, pl.pdf_height_pt
       FROM constat_plans cp
       JOIN plans pl ON cp.plan_id = pl.id
       WHERE cp.constat_id = $1
       ORDER BY pl.page_number`,
      [id]
    );

    return {
      ...result.rows[0],
      plans: plansResult.rows.map(plan => ({
        ...plan,
        cropped_image: formatCroppedImage(plan.cropped_image)
      }))
    };
  },

  async mettreAJour(client, id, { referenceDoc, titreConstat, dateConstat, derniereMiseAJour, phaseControle, nature, lotParDefaut, statut }) {
    const result = await client.query(
      `UPDATE constats SET
       reference_doc = $1, titre_constat = $2, date_constat = $3,
       derniere_mise_a_jour = $4, phase_controle = $5,
       nature = $6, lot_par_defaut = $7, statut = $8, updated_at = CURRENT_TIMESTAMP
       WHERE id = $9 RETURNING *`,
      [referenceDoc, titreConstat, dateConstat, derniereMiseAJour, phaseControle, nature, lotParDefaut, statut, id]
    );
    return result.rows[0] || null;
  },

  async supprimer(id) {
    const result = await pool.query(
      'DELETE FROM constats WHERE id = $1 RETURNING *',
      [id]
    );
    return result.rows[0] || null;
  },

  async ajouterPlanAuConstat(client, constatId, planId, niveau) {
    const result = await client.query(
      'INSERT INTO constat_plans (constat_id, plan_id, niveau) VALUES ($1, $2, $3) RETURNING *',
      [constatId, planId, niveau]
    );
    return result.rows[0];
  },

  async ajouterAnnotation(client, constatPlanId, { numero, x, y, remarque, couleur, statut, lot }) {
    const result = await client.query(
      `INSERT INTO annotations_constat (constat_plan_id, numero, x, y, remarque, couleur, statut, lot)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [constatPlanId, numero, x, y, remarque, couleur, statut || 'À corriger', lot || null]
    );
    return result.rows[0];
  }
};

module.exports = ConstatModel;
