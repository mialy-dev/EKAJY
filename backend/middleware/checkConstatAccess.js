const pool = require('../config/database');

// Vérifie que l'utilisateur a accès au constat (via son projet).
// - editeur/admin : accès total aux projets actifs
// - intervenant   : seulement si assigné au projet du constat
module.exports = async (req, res, next) => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Non authentifié' });
  try {
    const constatId = req.params.id;
    const { rows } = await pool.query(
      `SELECT c.projet_id, p.statut
       FROM constats c
       JOIN projets p ON p.id = c.projet_id
       WHERE c.id = $1`,
      [constatId]
    );
    if (rows.length === 0)
      return res.status(404).json({ success: false, message: 'Constat non trouvé' });
    if (rows[0].statut === 'archive')
      return res.status(404).json({ success: false, message: 'Constat non trouvé' });

    if (req.user.role !== 'intervenant') return next();

    const { rows: assigned } = await pool.query(
      'SELECT 1 FROM intervenants WHERE utilisateur_id = $1 AND projet_id = $2',
      [req.user.id, rows[0].projet_id]
    );
    if (assigned.length === 0)
      return res.status(403).json({ success: false, message: 'Accès refusé à ce constat' });

    next();
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
