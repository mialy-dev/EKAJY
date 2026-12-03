const pool = require('../config/database');

exports.compterNonLues = async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT COUNT(*) FROM notifications WHERE utilisateur_id = $1 AND lu = false',
      [req.user.id]
    );
    res.json({ success: true, count: parseInt(rows[0].count, 10) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.obtenirMesNotifications = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT n.*, p.nom AS projet_nom, c.titre_constat
       FROM notifications n
       LEFT JOIN projets p  ON p.id = n.projet_id
       LEFT JOIN constats c ON c.id = n.constat_id
       WHERE n.utilisateur_id = $1
       ORDER BY n.created_at DESC
       LIMIT 50`,
      [req.user.id]
    );
    const nonLues = rows.filter(n => !n.lu).length;
    res.json({ success: true, data: rows, nonLues });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.marquerLu = async (req, res) => {
  try {
    await pool.query(
      'UPDATE notifications SET lu = true WHERE id = $1 AND utilisateur_id = $2',
      [req.params.id, req.user.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.marquerTousLus = async (req, res) => {
  try {
    await pool.query(
      'UPDATE notifications SET lu = true WHERE utilisateur_id = $1',
      [req.user.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.supprimer = async (req, res) => {
  try {
    await pool.query(
      'DELETE FROM notifications WHERE id = $1 AND utilisateur_id = $2',
      [req.params.id, req.user.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.supprimerTout = async (req, res) => {
  try {
    await pool.query('DELETE FROM notifications WHERE utilisateur_id = $1', [req.user.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.supprimerSelection = async (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0)
    return res.status(400).json({ success: false, message: 'ids requis' });
  try {
    await pool.query(
      'DELETE FROM notifications WHERE id = ANY($1) AND utilisateur_id = $2',
      [ids, req.user.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
