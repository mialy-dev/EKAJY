const bcrypt       = require('bcrypt');
const jwt          = require('jsonwebtoken');
const { randomUUID } = require('crypto');
const pool         = require('../config/database');
const emailService = require('../services/emailService');

exports.login = async (req, res) => {
  const { email, mot_de_passe } = req.body;
  if (!email || !mot_de_passe)
    return res.status(400).json({ success: false, message: 'Email et mot de passe requis' });

  try {
    const { rows } = await pool.query(
      'SELECT * FROM utilisateurs WHERE email = $1 AND actif = true', [email]
    );
    const user = rows[0];
    if (!user || !(await bcrypt.compare(mot_de_passe, user.mot_de_passe)))
      return res.status(401).json({ success: false, message: 'Identifiants incorrects' });

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, nom: user.nom, entreprise_id: user.entreprise_id },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      success: true,
      token,
      user: { id: user.id, nom: user.nom, email: user.email, role: user.role, entreprise_id: user.entreprise_id }
    });
  } catch (error) {
    console.error('Login error:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.activerCompte = async (req, res) => {
  const { token, mot_de_passe } = req.body;
  if (!token || !mot_de_passe)
    return res.status(400).json({ success: false, message: 'Token et mot de passe requis' });
  try {
    const { rows } = await pool.query(
      'SELECT * FROM utilisateurs WHERE invitation_token = $1', [token]
    );
    if (!rows.length)
      return res.status(400).json({ success: false, message: 'Lien invalide ou déjà utilisé' });
    const hash = await bcrypt.hash(mot_de_passe, 10);
    await pool.query(
      'UPDATE utilisateurs SET mot_de_passe=$1, invitation_token=NULL, compte_actif=TRUE, actif=TRUE WHERE id=$2',
      [hash, rows[0].id]
    );
    res.json({ success: true, message: 'Compte activé' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.motDePasseOublie = async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ success: false, message: 'Email requis' });
  try {
    const { rows } = await pool.query('SELECT * FROM utilisateurs WHERE email = $1 AND actif = TRUE', [email]);
    // Toujours répondre OK pour ne pas révéler si l'email existe
    if (rows.length) {
      const token   = randomUUID();
      const expires = new Date(Date.now() + 60 * 60 * 1000); // 1h
      await pool.query(
        'UPDATE utilisateurs SET reset_token=$1, reset_expires_at=$2 WHERE id=$3',
        [token, expires, rows[0].id]
      );
      await emailService.sendResetPassword({ to: email, nom: rows[0].nom, token }).catch(console.error);
    }
    res.json({ success: true, message: 'Si cet email existe, un lien a été envoyé' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.resetPassword = async (req, res) => {
  const { token, mot_de_passe } = req.body;
  if (!token || !mot_de_passe)
    return res.status(400).json({ success: false, message: 'Token et mot de passe requis' });
  try {
    const { rows } = await pool.query(
      'SELECT * FROM utilisateurs WHERE reset_token = $1 AND reset_expires_at > NOW()', [token]
    );
    if (!rows.length)
      return res.status(400).json({ success: false, message: 'Lien invalide ou expiré' });
    const hash = await bcrypt.hash(mot_de_passe, 10);
    await pool.query(
      'UPDATE utilisateurs SET mot_de_passe=$1, reset_token=NULL, reset_expires_at=NULL WHERE id=$2',
      [hash, rows[0].id]
    );
    res.json({ success: true, message: 'Mot de passe mis à jour' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.me = async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, nom, email, role, entreprise_id FROM utilisateurs WHERE id = $1', [req.user.id]
    );
    res.json({ success: true, user: rows[0] });
  } catch {
    res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
};
