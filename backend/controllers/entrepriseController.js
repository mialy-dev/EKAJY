const pool = require('../config/database');

// GET /api/entreprise — profil de l'entreprise connectée
exports.obtenirProfil = async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, nom, slug, email, telephone, adresse, ville, logo, actif FROM entreprises WHERE id = $1',
      [req.user.entreprise_id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Entreprise non trouvée' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// PUT /api/entreprise — mise à jour du profil (admin seulement)
exports.mettreAJourProfil = async (req, res) => {
  const { nom, email, telephone, adresse, ville, logo } = req.body;
  try {
    const { rows } = await pool.query(
      `UPDATE entreprises
       SET nom=$1, email=$2, telephone=$3, adresse=$4, ville=$5, logo=$6, updated_at=NOW()
       WHERE id=$7
       RETURNING id, nom, slug, email, telephone, adresse, ville, logo`,
      [nom, email, telephone, adresse, ville, logo ?? null, req.user.entreprise_id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Entreprise non trouvée' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
