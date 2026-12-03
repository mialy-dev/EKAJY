const express = require('express');
const router  = express.Router();
const auth    = require('../middleware/auth');
const pool    = require('../config/database');
const { envoyerEmailMultiple } = require('../helpers/emailService');

router.use(auth);

// Helper : envoie une notification à tous les utilisateurs sauf l'émetteur
async function notifierTous(client, { emetteurId, message, projetId, constatId }) {
  const { rows: users } = await client.query(
    'SELECT id FROM utilisateurs WHERE actif = true AND id <> $1',
    [emetteurId]
  );
  for (const u of users) {
    await client.query(
      `INSERT INTO notifications (utilisateur_id, type, message, projet_id, constat_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [u.id, 'constat_modifie', message, projetId || null, constatId || null]
    );
  }
}

// ── GET /api/reserves
// Admin : toutes les réserves "À corriger" ou "En cours"
// Intervenant : uniquement celles des projets auxquels il est rattaché
router.get('/', async (req, res) => {
  try {
    const { role, id: userId } = req.user;

    let query, params;

    if (role === 'editeur') {
      // Admin voit tout — filtré par son entreprise
      query = `
        SELECT
          ac.id,
          ac.numero,
          ac.remarque,
          ac.statut,
          ac.lot,
          ac.couleur,
          ac.updated_at,
          ac.created_at,
          ac.date_limite_levee,
          pl.designation  AS plan_designation,
          pl.batiment,
          pl.niveau,
          c.id            AS constat_id,
          c.titre_constat,
          c.date_constat,
          NULL::date      AS date_butoir,
          p.id            AS projet_id,
          p.nom           AS projet_nom,
          p.reference     AS projet_reference,
          p.logo_maitre_douvrage
        FROM annotations_constat ac
        JOIN constat_plans cp ON cp.id = ac.constat_plan_id
        JOIN constats c       ON c.id  = cp.constat_id
        JOIN projets p        ON p.id  = c.projet_id
        JOIN plans pl         ON pl.id = cp.plan_id
        WHERE ac.statut IN ($1, $2, $3)
          AND p.entreprise_id = $4
          AND p.statut <> 'archive'
        ORDER BY ac.statut, ac.created_at DESC
      `;
      params = ['À corriger', 'En cours', 'ouvert', req.user.entreprise_id];
    } else {
      // Intervenant : projets où son email correspond à un intervenant, dans son entreprise
      query = `
        SELECT
          ac.id,
          ac.numero,
          ac.remarque,
          ac.statut,
          ac.lot,
          ac.couleur,
          ac.updated_at,
          ac.created_at,
          ac.date_limite_levee,
          pl.designation  AS plan_designation,
          pl.batiment,
          pl.niveau,
          c.id            AS constat_id,
          c.titre_constat,
          c.date_constat,
          NULL::date      AS date_butoir,
          p.id            AS projet_id,
          p.nom           AS projet_nom,
          p.reference     AS projet_reference,
          p.logo_maitre_douvrage
        FROM annotations_constat ac
        JOIN constat_plans cp ON cp.id = ac.constat_plan_id
        JOIN constats c       ON c.id  = cp.constat_id
        JOIN projets p        ON p.id  = c.projet_id
        JOIN plans pl         ON pl.id = cp.plan_id
        WHERE ac.statut IN ($1, $2, $3)
          AND p.entreprise_id = $4
          AND p.statut <> 'archive'
          AND p.id IN (
            SELECT projet_id FROM intervenants
            WHERE email = (SELECT email FROM utilisateurs WHERE id = $5)
          )
        ORDER BY ac.statut, ac.created_at DESC
      `;
      params = ['À corriger', 'En cours', 'ouvert', req.user.entreprise_id, userId];
    }

    const { rows } = await pool.query(query, params);
    // Normalise 'ouvert' (ancienne valeur par défaut) → 'À corriger'
    const data = rows.map(r => ({
      ...r,
      statut: r.statut === 'ouvert' ? 'À corriger' : r.statut,
    }));
    res.json({ success: true, data });
  } catch (err) {
    console.error('Erreur GET /reserves:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── PATCH /api/reserves/:annoId/statut
// Modifie le statut d'une réserve + notification à tous
router.patch('/:annoId/statut', async (req, res) => {
  const client = await pool.connect();
  try {
    const { annoId } = req.params;
    const { statut }  = req.body;
    const STATUTS_VALIDES = ['À corriger', 'En cours', 'Levée'];

    if (!STATUTS_VALIDES.includes(statut)) {
      return res.status(400).json({ success: false, message: 'Statut invalide' });
    }

    await client.query('BEGIN');

    // Récupère l'annotation + contexte pour la notification
    const { rows } = await client.query(
      `SELECT ac.id, ac.numero, ac.statut AS ancien_statut,
              c.id AS constat_id, c.titre_constat,
              p.id AS projet_id, p.nom AS projet_nom
       FROM annotations_constat ac
       JOIN constat_plans cp ON cp.id = ac.constat_plan_id
       JOIN constats c       ON c.id  = cp.constat_id
       JOIN projets p        ON p.id  = c.projet_id
       WHERE ac.id = $1`,
      [annoId]
    );

    if (rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Réserve introuvable' });
    }

    const anno = rows[0];

    // Mise à jour du statut
    const updated = await client.query(
      `UPDATE annotations_constat
       SET statut = $1, updated_at = NOW()
       WHERE id = $2 RETURNING *`,
      [statut, annoId]
    );

    // Notification
    const nomUser = req.user.nom || req.user.email;
    const message = `Réserve n°${anno.numero} (${anno.titre_constat} — ${anno.projet_nom}) : statut changé de "${anno.ancien_statut}" → "${statut}" par ${nomUser}`;

    await notifierTous(client, {
      emetteurId: req.user.id,
      message,
      projetId:   anno.projet_id,
      constatId:  anno.constat_id,
    });

    await client.query('COMMIT');

    // Email de relance aux intervenants du projet quand statut → "En cours"
    if (statut === 'En cours') {
      try {
        const { rows: intervenants } = await pool.query(
          `SELECT DISTINCT u.email FROM utilisateurs u
           JOIN intervenants i ON i.utilisateur_id = u.id
           WHERE i.projet_id = $1 AND u.actif = true AND u.id <> $2`,
          [anno.projet_id, req.user.id]
        );
        const emails = intervenants.map(i => i.email).filter(Boolean);
        const dateFr = anno.date_limite_levee
          ? new Date(anno.date_limite_levee).toLocaleDateString('fr-FR')
          : '—';
        if (emails.length) {
          envoyerEmailMultiple(emails, 'relance_reserve', {
            numero:      anno.numero,
            projet_nom:  anno.projet_nom,
            titre_constat: anno.titre_constat,
            date_limite: dateFr,
            relance_par: req.user.nom || req.user.email,
          }).catch(() => {});
        }
      } catch (_) {}
    }

    res.json({ success: true, data: updated.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Erreur PATCH /reserves/:id/statut:', err);
    res.status(500).json({ success: false, message: err.message });
  } finally {
    client.release();
  }
});

// ── PATCH /api/reserves/:annoId/date-limite
router.patch('/:annoId/date-limite', async (req, res) => {
  try {
    const { annoId } = req.params;
    const { date_limite_levee } = req.body; // 'YYYY-MM-DD' ou null
    const result = await pool.query(
      `UPDATE annotations_constat
       SET date_limite_levee = $1, updated_at = NOW()
       WHERE id = $2 RETURNING id, date_limite_levee`,
      [date_limite_levee || null, annoId]
    );
    if (!result.rows.length)
      return res.status(404).json({ success: false, message: 'Réserve introuvable' });
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
