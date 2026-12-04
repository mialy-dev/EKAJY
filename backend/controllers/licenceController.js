
const pool = require('../config/database');

exports.activerLicence = async (req, res) => {
  try {
    // Récupération sécurisée de la clé
    const code = String(req.body?.code || '')
      .trim()
      .toUpperCase();

    // Vérifier si une clé a été saisie
    if (!code) {
      return res.status(400).json({
        success: false,
        message: 'Veuillez saisir votre clé de licence.'
      });
    }

    // Rechercher la licence dans PostgreSQL
    const result = await pool.query(
      `SELECT *
       FROM licences
       WHERE UPPER(code) = $1
       LIMIT 1`,
      [code]
    );

    const licence = result.rows[0];

    // Licence introuvable
    if (!licence) {
      return res.status(404).json({
        success: false,
        message: 'Clé de licence invalide.'
      });
    }

    // Vérifier si la licence est révoquée
    if (licence.statut === 'revoquee') {
      return res.status(403).json({
        success: false,
        message: 'Cette licence a été révoquée.'
      });
    }

    // Vérifier la date d'expiration
    if (
      licence.date_expiration &&
      new Date(licence.date_expiration) < new Date(new Date().toDateString())
    ) {
      return res.status(403).json({
        success: false,
        message: 'Cette licence a expiré.'
      });
    }

    // Licence de démonstration : utilisation autorisée sans limite
    if (code === 'EKAJY-DEMO') {
      return res.status(200).json({
        success: true,
        message: 'Licence de démonstration valide.',
        licence: {
          code: licence.code,
          statut: 'active',
          usage_unique: false,
          type: 'demo'
        }
      });
    }

    // Vérifier si la licence a déjà été utilisée
    if (
      licence.usage_unique === true &&
      licence.statut === 'active'
    ) {
      return res.status(409).json({
        success: false,
        message: 'Cette licence a déjà été utilisée.'
      });
    }

    // Activer la licence dans la base de données
    await pool.query(
      `UPDATE licences
       SET statut = 'active',
           date_activation = NOW()
       WHERE id = $1`,
      [licence.id]
    );

    return res.status(200).json({
      success: true,
      message: 'Licence activée avec succès.',
      licence: {
        code: licence.code,
        statut: 'active',
        usage_unique: licence.usage_unique,
        type: 'pro'
      }
    });

  } catch (error) {
    console.error('[licence] Erreur activation :', error);

    return res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de l’activation.'
    });
  }
};
