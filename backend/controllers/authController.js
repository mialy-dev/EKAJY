const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('crypto');
const pool = require('../config/database');
const emailService = require('../services/emailService');

const DEBUG = process.env.AUTH_DEBUG === 'true';

// Détecter les colonnes de mot de passe disponibles
async function getPasswordColumns() {
  const { rows } = await pool.query(`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'utilisateurs'
      AND column_name IN ('mot_de_passe', 'password_hash')
  `);

  return rows.map(row => row.column_name);
}

// Enregistrer le même hash dans les colonnes disponibles
async function savePasswordHash(userId, hash) {
  const columns = await getPasswordColumns();

  if (columns.length === 0) {
    throw new Error('Aucune colonne de mot de passe trouvée');
  }

  const assignments = columns.map(
    (column, index) => `"${column}" = $${index + 1}`
  );

  const values = columns.map(() => hash);
  values.push(userId);

  await pool.query(
    `UPDATE utilisateurs
     SET ${assignments.join(', ')}
     WHERE id = $${values.length}`,
    values
  );
}

// Vérifie le mot de passe contre TOUS les hashes disponibles
async function verifyPassword(plain, user) {
  const hashes = [user.mot_de_passe, user.password_hash].filter(
    h => typeof h === 'string' && h.length > 0
  );

  for (const hash of hashes) {
    try {
      if (await bcrypt.compare(String(plain), hash)) return true;
    } catch (err) {
      // hash invalide (ex: mot de passe en clair) : on essaie le suivant
    }
  }
  return false;
}

// CONNEXION
exports.login = async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const mot_de_passe = req.body?.mot_de_passe;

  if (!email || !mot_de_passe) {
    return res.status(400).json({
      success: false,
      message: 'Email et mot de passe requis'
    });
  }

  try {
    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET absent des variables d\'environnement');
    }

    const { rows } = await pool.query(
      `SELECT *
       FROM utilisateurs
       WHERE LOWER(TRIM(email)) = $1
       LIMIT 1`,
      [email]
    );

    const user = rows[0];

    if (DEBUG) {
      console.log('[LOGIN] email:', email);
      console.log('[LOGIN] user trouvé:', !!user);
      if (user) {
        console.log('[LOGIN] actif:', user.actif, '| compte_actif:', user.compte_actif);
        console.log(
          '[LOGIN] mot_de_passe:',
          user.mot_de_passe ? `${String(user.mot_de_passe).slice(0, 4)}… (len ${String(user.mot_de_passe).length})` : 'vide',
          '| password_hash:',
          user.password_hash ? `${String(user.password_hash).slice(0, 4)}… (len ${String(user.password_hash).length})` : 'vide'
        );
      }
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Identifiants incorrects'
      });
    }

    const valid = await verifyPassword(mot_de_passe, user);

    if (DEBUG) console.log('[LOGIN] mot de passe valide:', valid);

    if (!valid) {
      return res.status(401).json({
        success: false,
        message: 'Identifiants incorrects'
      });
    }

    // Le mot de passe est bon : on vérifie ensuite l'état du compte
    if (user.actif === false || user.compte_actif === false) {
      return res.status(403).json({
        success: false,
        message: 'Compte non activé ou désactivé'
      });
    }

    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        role: user.role,
        nom: user.nom,
        entreprise_id: user.entreprise_id
      },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    return res.json({
      success: true,
      token,
      user: {
        id: user.id,
        nom: user.nom,
        email: user.email,
        role: user.role,
        entreprise_id: user.entreprise_id
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la connexion'
    });
  }
};

// ACTIVATION DU COMPTE
exports.activerCompte = async (req, res) => {
  const { token, mot_de_passe } = req.body || {};

  if (!token || !mot_de_passe) {
    return res.status(400).json({
      success: false,
      message: 'Token et mot de passe requis'
    });
  }

  try {
    const { rows } = await pool.query(
      'SELECT * FROM utilisateurs WHERE invitation_token = $1',
      [token]
    );

    if (!rows.length) {
      return res.status(400).json({
        success: false,
        message: 'Lien invalide ou déjà utilisé'
      });
    }

    const hash = await bcrypt.hash(String(mot_de_passe), 10);

    await savePasswordHash(rows[0].id, hash);

    await pool.query(
      `UPDATE utilisateurs
       SET invitation_token = NULL,
           compte_actif = TRUE,
           actif = TRUE
       WHERE id = $1`,
      [rows[0].id]
    );

    return res.json({
      success: true,
      message: 'Compte activé'
    });

  } catch (error) {
    console.error('Activation error:', error);
    return res.status(500).json({
      success: false,
      message: 'Erreur lors de l’activation du compte'
    });
  }
};

// MOT DE PASSE OUBLIÉ
exports.motDePasseOublie = async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();

  if (!email) {
    return res.status(400).json({
      success: false,
      message: 'Email requis'
    });
  }

  try {
    const { rows } = await pool.query(
      `SELECT *
       FROM utilisateurs
       WHERE LOWER(TRIM(email)) = $1`,
      [email]
    );

    const user = rows[0];

    if (user && user.actif !== false) {
      const token = randomUUID();
      const expires = new Date(Date.now() + 60 * 60 * 1000);

      await pool.query(
        `UPDATE utilisateurs
         SET reset_token = $1,
             reset_expires_at = $2
         WHERE id = $3`,
        [token, expires, user.id]
      );

      await emailService.sendResetPassword({
        to: email,
        nom: user.nom,
        token
      }).catch(error => {
        console.error('Email reset error:', error);
      });
    }

    // Même réponse que l'email existe ou non (évite de révéler les comptes)
    return res.json({
      success: true,
      message: 'Si cet email existe, un lien a été envoyé'
    });

  } catch (error) {
    console.error('Forgot password error:', error);
    return res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
};

// RÉINITIALISATION DU MOT DE PASSE
exports.resetPassword = async (req, res) => {
  const { token, mot_de_passe } = req.body || {};

  if (!token || !mot_de_passe) {
    return res.status(400).json({
      success: false,
      message: 'Token et mot de passe requis'
    });
  }

  try {
    const { rows } = await pool.query(
      `SELECT *
       FROM utilisateurs
       WHERE reset_token = $1
         AND reset_expires_at > NOW()`,
      [token]
    );

    if (!rows.length) {
      return res.status(400).json({
        success: false,
        message: 'Lien invalide ou expiré'
      });
    }

    const hash = await bcrypt.hash(String(mot_de_passe), 10);

    await savePasswordHash(rows[0].id, hash);

    await pool.query(
      `UPDATE utilisateurs
       SET reset_token = NULL,
           reset_expires_at = NULL
       WHERE id = $1`,
      [rows[0].id]
    );

    return res.json({
      success: true,
      message: 'Mot de passe mis à jour'
    });

  } catch (error) {
    console.error('Reset password error:', error);
    return res.status(500).json({
      success: false,
      message: 'Erreur lors de la réinitialisation'
    });
  }
};

// INFORMATIONS DE L'UTILISATEUR CONNECTÉ
exports.me = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, nom, email, role, entreprise_id
       FROM utilisateurs
       WHERE id = $1`,
      [req.user.id]
    );

    if (!rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Utilisateur introuvable'
      });
    }

    return res.json({
      success: true,
      user: rows[0]
    });

  } catch (error) {
    console.error('User info error:', error);
    return res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
};
