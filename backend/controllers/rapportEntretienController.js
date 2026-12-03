const pool = require('../config/database');

// GET /api/rapports-entretien
exports.obtenirTous = async (req, res) => {
  const uid  = req.user.id;
  const eid  = req.user.entreprise_id;
  const role = req.user.role;
  try {
    const { rows } = await pool.query(
      `SELECT r.*, p.nom AS projet_nom
       FROM rapports_entretien r
       JOIN projets p ON p.id = r.projet_id
       WHERE r.entreprise_id = $1
         AND ($2 = 'editeur' OR EXISTS (
           SELECT 1 FROM intervenants i
           WHERE i.projet_id = r.projet_id AND i.utilisateur_id = $3
         ))
       ORDER BY r.date_visite DESC, r.created_at DESC`,
      [eid, role, uid]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/rapports-entretien/suivi — rapports affichés dans suivi chantier
exports.obtenirSuivi = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT r.*, p.nom AS projet_nom
       FROM rapports_entretien r
       JOIN projets p ON p.id = r.projet_id
       WHERE r.entreprise_id = $1 AND r.afficher_suivi = true
       ORDER BY r.date_visite DESC`,
      [req.user.entreprise_id]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/rapports-entretien
exports.creer = async (req, res) => {
  try {
    const {
      projet_id, date_visite, heure, objet,
      avancement, points_positifs, problemes,
      prochaine_date, observations, participants, decisions,
    } = req.body;

    if (!projet_id || !date_visite)
      return res.status(400).json({ success: false, message: 'projet_id et date_visite requis' });

    const { rows } = await pool.query(
      `INSERT INTO rapports_entretien
         (projet_id, entreprise_id, date_visite, heure, objet, avancement,
          points_positifs, problemes, prochaine_date, observations,
          participants, decisions, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       RETURNING *`,
      [
        projet_id, req.user.entreprise_id, date_visite, heure || null, objet || null,
        avancement || null, points_positifs || null, problemes || null,
        prochaine_date || null, observations || null,
        JSON.stringify(participants || []), JSON.stringify(decisions || []),
        req.user.id,
      ]
    );
    res.status(201).json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// PUT /api/rapports-entretien/:id
exports.modifier = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      date_visite, heure, objet, avancement, points_positifs,
      problemes, prochaine_date, observations, participants, decisions,
    } = req.body;

    const { rows } = await pool.query(
      `UPDATE rapports_entretien
       SET date_visite=$1, heure=$2, objet=$3, avancement=$4,
           points_positifs=$5, problemes=$6, prochaine_date=$7,
           observations=$8, participants=$9, decisions=$10, updated_at=NOW()
       WHERE id=$11 AND entreprise_id=$12
       RETURNING *`,
      [
        date_visite, heure || null, objet || null, avancement || null,
        points_positifs || null, problemes || null, prochaine_date || null,
        observations || null, JSON.stringify(participants || []),
        JSON.stringify(decisions || []), id, req.user.entreprise_id,
      ]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Rapport introuvable' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// PATCH /api/rapports-entretien/:id/suivi
exports.toggleSuivi = async (req, res) => {
  try {
    const { id } = req.params;
    const { afficher_suivi } = req.body;
    const { rows } = await pool.query(
      `UPDATE rapports_entretien SET afficher_suivi=$1, updated_at=NOW()
       WHERE id=$2 AND entreprise_id=$3 RETURNING id, afficher_suivi`,
      [!!afficher_suivi, id, req.user.entreprise_id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Rapport introuvable' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// DELETE /api/rapports-entretien/:id
exports.supprimer = async (req, res) => {
  try {
    const { id } = req.params;
    const { rowCount } = await pool.query(
      'DELETE FROM rapports_entretien WHERE id=$1 AND entreprise_id=$2',
      [id, req.user.entreprise_id]
    );
    if (!rowCount) return res.status(404).json({ success: false, message: 'Rapport introuvable' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
