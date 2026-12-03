const pool = require('../config/database');

exports.activer = async (req, res) => {
  try {
    const code = String(req.body.code || '').trim().toUpperCase();
    if (!code) {
      return res.status(400).json({ message: 'Veuillez saisir votre clé de licence.' });
    }

    const { rows } = await pool.query('SELECT * FROM licences WHERE code = $1', [code]);
    const licence = rows[0];

    if (!licence) {
      return res.status(404).json({ message: 'Clé de licence invalide.' });
    }
    if (licence.statut === 'revoquee') {
      return res.status(403).json({ message: 'Cette licence a été révoquée.' });
    }
    if (licence.date_expiration && new Date(licence.date_expiration) < new Date()) {
      return res.status(403).json({ message: 'Cette licence a expiré.' });
    }
    // usage_unique peut être absent selon la table : on ne bloque que s'il vaut explicitement true
    const estDemo = licence.code === 'EKAJY-DEMO';
if (!estDemo && licence.usage_unique === true && licence.statut === 'active') {
  return res.status(409).json({ message: 'Cette licence est déjà utilisée.' });
}

    await pool.query(
      `UPDATE licences
          SET statut = 'active', date_activation = NOW()
        WHERE id = $1`,
      [licence.id]
    );

    res.json({
  message: 'Licence activée.',
  code: licence.code,
  type: licence.code === 'EKAJY-DEMO' ? 'demo' : 'pro'
});
  } catch (err) {
    console.error('[licence] activer :', err.message);
    res.status(500).json({
      message: 'Erreur serveur.',
      detail: process.env.NODE_ENV === 'production' ? undefined : err.message
    });
  }
};
