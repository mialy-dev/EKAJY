const pool = require('../config/database');

// ── GET toutes les remarques (avec contexte projet/constat) ───
const getAllRemarques = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT 
        r.id, r.texte, r.statut, r.lot, r.created_at,
        a.numero       AS annotation_numero,
        a.x, a.y,
        cp.constat_id,
        c.titre_constat, c.reference_doc,
        p.nom          AS projet_nom,
        pl.designation AS plan_designation, pl.batiment, pl.niveau
       FROM remarques r
       JOIN annotations_constat a  ON a.id  = r.annotation_id
       JOIN constat_plans cp       ON cp.id = a.constat_plan_id
       JOIN constats c             ON c.id  = cp.constat_id
      JOIN projets p              ON p.id  = c.projet_id AND p.statut <> 'archive'
       JOIN plans pl               ON pl.id = cp.plan_id
       WHERE p.entreprise_id = $1
       ORDER BY r.created_at DESC`,
      [req.user.entreprise_id]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── GET remarques d'une annotation ────────────────────────────
const getRemarquesByAnnotation = async (req, res) => {
  try {
    const { annotationId } = req.params;
    const result = await pool.query(
      `SELECT r.*,
        json_agg(
          json_build_object(
            'id',        p.id,
            'mime_type', p.mime_type
          )
        ) FILTER (WHERE p.id IS NOT NULL) AS photos
       FROM remarques r
       LEFT JOIN photos p ON p.remarque_id = r.id
       WHERE r.annotation_id = $1
       GROUP BY r.id
       ORDER BY r.created_at ASC`,
      [annotationId]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── GET autocomplétion ────────────────────────────────────────
const getSuggestions = async (req, res) => {
  try {
    const { q } = req.query;
    const result = await pool.query(
      `SELECT DISTINCT r.texte
       FROM remarques r
       JOIN annotations_constat a  ON a.id  = r.annotation_id
       JOIN constat_plans cp       ON cp.id = a.constat_plan_id
       JOIN constats c             ON c.id  = cp.constat_id
      JOIN projets p              ON p.id  = c.projet_id AND p.statut <> 'archive'
       WHERE p.entreprise_id = $1
         AND r.texte ILIKE $2
         AND r.texte IS NOT NULL
         AND r.texte <> ''
       ORDER BY r.texte
       LIMIT 10`,
      [req.user.entreprise_id, `%${q || ''}%`]
    );
    res.json({ success: true, data: result.rows.map(r => r.texte) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── POST créer une remarque ───────────────────────────────────
const createRemarque = async (req, res) => {
  try {
    const { annotationId } = req.params;
    const { texte, statut, lot } = req.body;
    const result = await pool.query(
      `INSERT INTO remarques (annotation_id, texte, statut, lot)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [annotationId, texte, statut || "À corriger", lot]
    );
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── PUT modifier une remarque ─────────────────────────────────
const updateRemarque = async (req, res) => {
  try {
    const { id } = req.params;
    const { texte, statut, lot } = req.body;
    const result = await pool.query(
      `UPDATE remarques
       SET texte = $1, statut = $2, lot = $3, updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [texte, statut, lot, id]
    );
    if (!result.rows.length) {
      return res.status(404).json({ success: false, message: "Remarque introuvable" });
    }
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── DELETE supprimer une remarque ─────────────────────────────
const deleteRemarque = async (req, res) => {
  try {
    await pool.query("DELETE FROM remarques WHERE id = $1", [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── POST uploader une photo ───────────────────────────────────
const uploadPhoto = async (req, res) => {
  try {
    const { remarqueId } = req.params;
    const rem = await pool.query(
      "SELECT id FROM remarques WHERE id = $1",
      [remarqueId]
    );
    if (!rem.rows.length) {
      return res.status(404).json({ success: false, message: "Remarque introuvable" });
    }

    const { nom_fichier, mime_type, donnees_base64 } = req.body;
    if (!donnees_base64) {
      return res.status(400).json({ success: false, message: "donnees_base64 manquant" });
    }
    const buffer = Buffer.from(donnees_base64, "base64");

    const result = await pool.query(
      `INSERT INTO photos (remarque_id, mime_type, donnees)
       VALUES ($1, $2, $3)
       RETURNING id, mime_type, created_at`,
      [remarqueId, mime_type || 'image/jpeg', buffer]
    );
    res.json({ success: true, data: { ...result.rows[0], nom_fichier } });
  } catch (err) {
    console.error("uploadPhoto error:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── GET afficher une photo ────────────────────────────────────
const getPhoto = async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT mime_type, donnees FROM photos WHERE id = $1",
      [req.params.id]
    );
    if (!result.rows.length) return res.status(404).send("Photo introuvable");
    const { mime_type, donnees } = result.rows[0];
    res.setHeader("Content-Type", mime_type);
    res.send(donnees);
  } catch (err) {
    res.status(500).send("Erreur serveur");
  }
};

// ── DELETE supprimer une photo ────────────────────────────────
const deletePhoto = async (req, res) => {
  try {
    await pool.query("DELETE FROM photos WHERE id = $1", [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = {
  getAllRemarques,
  getRemarquesByAnnotation,
  getSuggestions,
  createRemarque,
  updateRemarque,
  deleteRemarque,
  uploadPhoto,
  getPhoto,
  deletePhoto,
};
