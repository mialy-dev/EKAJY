const express = require('express');
const router  = express.Router();
const pool    = require('../config/database');

// GET /api/stats — tableau de bord global
router.get('/', async (req, res) => {
  const eid = req.user.entreprise_id;
  try {
    const [projets, constats, reserves, reservesRetard, utilisateurs] = await Promise.all([
      pool.query(`SELECT
        COUNT(*)                                          AS total,
        COUNT(*) FILTER (WHERE statut != 'archive')      AS actifs,
        COUNT(*) FILTER (WHERE statut = 'archive')       AS archives
        FROM projets WHERE entreprise_id = $1`, [eid]),
      pool.query(`SELECT
        COUNT(*)                                          AS total,
        COUNT(*) FILTER (WHERE c.statut != 'archive')    AS actifs
        FROM constats c
        JOIN projets p ON p.id = c.projet_id
        WHERE p.entreprise_id = $1 AND p.statut <> 'archive'`, [eid]),
      pool.query(`SELECT
        COUNT(*)                                                        AS total,
        COUNT(*) FILTER (WHERE ac.statut = 'À corriger')               AS a_corriger,
        COUNT(*) FILTER (WHERE ac.statut = 'En cours')                 AS en_cours,
        COUNT(*) FILTER (WHERE ac.statut = 'Levée')                    AS levees
        FROM annotations_constat ac
        JOIN constat_plans cp ON cp.id = ac.constat_plan_id
        JOIN constats c       ON c.id  = cp.constat_id
        JOIN projets p        ON p.id  = c.projet_id
        WHERE ac.statut IN ('À corriger', 'En cours', 'Levée', 'ouvert')
          AND p.statut <> 'archive'
          AND p.entreprise_id = $1`, [eid]),
      pool.query(`SELECT COUNT(*) AS total
        FROM annotations_constat ac
        JOIN constat_plans cp ON cp.id = ac.constat_plan_id
        JOIN constats c       ON c.id  = cp.constat_id
        JOIN projets p        ON p.id  = c.projet_id
        WHERE ac.statut IN ('À corriger', 'En cours', 'ouvert')
          AND p.statut <> 'archive'
          AND ac.date_limite_levee IS NOT NULL
          AND ac.date_limite_levee < CURRENT_DATE
          AND p.entreprise_id = $1`, [eid]),
      pool.query(`SELECT COUNT(*) AS total FROM utilisateurs WHERE actif = true AND entreprise_id = $1`, [eid]),
    ]);

    res.json({
      success: true,
      data: {
        projets:          projets.rows[0],
        constats:         constats.rows[0],
        reserves:         reserves.rows[0],
        reservesEnRetard: Number(reservesRetard.rows[0].total),
        utilisateurs:     Number(utilisateurs.rows[0].total),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/stats/avancements — avancement par projet (filtré par entreprise + rôle)
router.get('/avancements', async (req, res) => {
  const uid  = req.user.id;
  const eid  = req.user.entreprise_id;
  const role = req.user.role;
  try {
    const { rows } = await pool.query(`
      SELECT
        p.id,
        p.nom,
        p.phase,
        p.statut,
        p.nature,
        COUNT(DISTINCT c.id)                                                    AS nb_constats,
        COUNT(DISTINCT ac.id)                                                   AS nb_reserves,
        COUNT(DISTINCT ac.id) FILTER (WHERE ac.statut = 'Levée')               AS nb_levees,
        COUNT(DISTINCT ac.id) FILTER (WHERE ac.statut IN ('À corriger','ouvert')) AS nb_a_corriger,
        COUNT(DISTINCT ac.id) FILTER (WHERE ac.statut = 'En cours')            AS nb_en_cours
      FROM projets p
      LEFT JOIN constats c       ON c.projet_id = p.id
      LEFT JOIN constat_plans cp ON cp.constat_id = c.id
      LEFT JOIN annotations_constat ac ON ac.constat_plan_id = cp.id
      WHERE p.statut != 'archive'
        AND p.entreprise_id = $1
        AND ($2 IN ('editeur', 'admin') OR EXISTS (
          SELECT 1 FROM intervenants i
          WHERE i.projet_id = p.id AND i.utilisateur_id = $3
        ))
      GROUP BY p.id, p.nom, p.phase, p.statut, p.nature
      ORDER BY p.updated_at DESC NULLS LAST
    `, [eid, role, uid]);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/stats/projet/:id/reserves — détail réserves + stats dashboard
router.get('/projet/:id/reserves', async (req, res) => {
  const { id } = req.params;
  const eid = req.user.entreprise_id;
  try {
    const [reservesRes, parMoisRes, parIntervenantRes] = await Promise.all([
      pool.query(`
        SELECT ac.id, ac.numero, ac.statut, ac.date_limite_levee,
          COALESCE(NULLIF(ac.lot, ''), c.lot_par_defaut) AS lot,
          ac.remarque, pl.batiment, pl.niveau
        FROM annotations_constat ac
        JOIN constat_plans cp ON cp.id = ac.constat_plan_id
        JOIN constats c       ON c.id  = cp.constat_id
        JOIN projets p        ON p.id  = c.projet_id
        LEFT JOIN plans pl    ON pl.id = cp.plan_id
        WHERE p.id = $1 AND p.entreprise_id = $2 AND p.statut <> 'archive'
        ORDER BY
          CASE ac.statut WHEN 'À corriger' THEN 1 WHEN 'ouvert' THEN 1 WHEN 'En cours' THEN 2 ELSE 3 END,
          ac.date_limite_levee ASC NULLS LAST, ac.numero ASC
      `, [id, eid]),
      pool.query(`
        SELECT
          TO_CHAR(ac.updated_at, 'YYYY-MM') AS mois,
          COUNT(*) FILTER (WHERE ac.statut = 'Levée') AS levees,
          COUNT(*) AS total
        FROM annotations_constat ac
        JOIN constat_plans cp ON cp.id = ac.constat_plan_id
        JOIN constats c       ON c.id  = cp.constat_id
        JOIN projets p        ON p.id  = c.projet_id
        WHERE p.id = $1 AND p.entreprise_id = $2 AND p.statut <> 'archive'
          AND ac.updated_at >= NOW() - INTERVAL '6 months'
        GROUP BY mois ORDER BY mois ASC
      `, [id, eid]),
      pool.query(`
        SELECT
          COALESCE(i.nom, 'Non assigné') AS intervenant,
          COUNT(*) FILTER (WHERE ac.statut != 'Levée') AS actives,
          COUNT(*) FILTER (WHERE ac.statut = 'Levée')  AS levees
        FROM annotations_constat ac
        JOIN constat_plans cp ON cp.id = ac.constat_plan_id
        JOIN constats c       ON c.id  = cp.constat_id
        JOIN projets p        ON p.id  = c.projet_id
        LEFT JOIN intervenants i ON i.projet_id = p.id
        WHERE p.id = $1 AND p.entreprise_id = $2 AND p.statut <> 'archive'
          AND ac.statut IN ('À corriger', 'ouvert', 'En cours', 'Levée')
        GROUP BY intervenant
        ORDER BY actives DESC
        LIMIT 6
      `, [id, eid]),
    ]);
    res.json({
      success: true,
      data: reservesRes.rows,
      parMois: parMoisRes.rows,
      parIntervenant: parIntervenantRes.rows,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
