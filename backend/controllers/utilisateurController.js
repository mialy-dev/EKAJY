const bcrypt         = require('bcrypt');
const { randomUUID } = require('crypto');
const pool           = require('../config/database');
const emailService   = require('../services/emailService');

exports.suggestions = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT nom, email, COALESCE(telephone, '') AS telephone FROM utilisateurs
       WHERE entreprise_id = $1 AND role <> 'superadmin'
       ORDER BY nom`,
      [req.user.entreprise_id]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.obtenirTous = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT u.id, u.nom, u.email, u.telephone, u.role, u.actif, u.created_at,
              COALESCE(
                json_agg(json_build_object('id', p.id, 'nom', p.nom) ORDER BY p.nom)
                FILTER (WHERE p.id IS NOT NULL), '[]'
              ) AS projets
       FROM utilisateurs u
       LEFT JOIN intervenants i ON i.utilisateur_id = u.id
       LEFT JOIN projets p ON p.id = i.projet_id
       WHERE u.entreprise_id = $1 AND u.role <> 'superadmin'
       GROUP BY u.id
       ORDER BY u.created_at DESC`,
      [req.user.entreprise_id]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.creerMasse = async (req, res) => {
  const { utilisateurs } = req.body;
  if (!Array.isArray(utilisateurs) || !utilisateurs.length)
    return res.status(400).json({ success: false, message: 'Liste vide' });

  const { rows: countRows } = await pool.query(
    `SELECT COUNT(*)::int AS nb FROM utilisateurs WHERE entreprise_id = $1 AND role <> 'superadmin'`,
    [req.user.entreprise_id]
  );
  const places = 10 - countRows[0].nb;
  if (places <= 0)
    return res.status(400).json({ success: false, message: 'Limite de 10 utilisateurs atteinte' });

  const valides = utilisateurs.filter(u => u.nom && u.email).slice(0, places);
  if (!valides.length)
    return res.status(400).json({ success: false, message: 'Aucune ligne valide' });

  const resultats = [];
  for (const u of valides) {
    const { nom, email, role, telephone } = u;
    try {
      const invitationToken = randomUUID();
      const { rows } = await pool.query(
        `INSERT INTO utilisateurs (nom, email, telephone, mot_de_passe, role, entreprise_id, invitation_token, compte_actif, actif)
         VALUES ($1,$2,$3,$4,$5,$6,$7,FALSE,FALSE) RETURNING id, nom, email, telephone, role`,
        [nom, email, telephone || null, await bcrypt.hash(randomUUID(), 10), role || 'intervenant', req.user.entreprise_id, invitationToken]
      );
      emailService.sendInvitation({ to: email, nom, token: invitationToken }).catch(console.error);
      resultats.push({ email, ok: true, data: rows[0] });
    } catch (err) {
      resultats.push({ email, ok: false, message: err.code === '23505' ? 'Email déjà utilisé' : err.message });
    }
  }
  res.status(201).json({ success: true, data: resultats });
};

exports.creer = async (req, res) => {
  const { nom, email, role, telephone } = req.body;
  if (!nom || !email || !role)
    return res.status(400).json({ success: false, message: 'nom, email et role sont requis' });

  try {
    const invitationToken = randomUUID();
    const { rows } = await pool.query(
      `INSERT INTO utilisateurs (nom, email, telephone, mot_de_passe, role, entreprise_id, invitation_token, compte_actif, actif)
       VALUES ($1,$2,$3,$4,$5,$6,$7,FALSE,FALSE) RETURNING id, nom, email, telephone, role, actif`,
      [nom, email, telephone || null, await bcrypt.hash(randomUUID(), 10), role, req.user.entreprise_id, invitationToken]
    );
    const user = rows[0];

    await pool.query(
      'UPDATE intervenants SET utilisateur_id = $1 WHERE LOWER(email) = LOWER($2) AND utilisateur_id IS NULL',
      [user.id, email]
    );

    emailService.sendInvitation({ to: email, nom, token: invitationToken }).catch(console.error);

    res.status(201).json({ success: true, data: user });
  } catch (err) {
    if (err.code === '23505')
      return res.status(400).json({ success: false, message: 'Cet email est déjà utilisé' });
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.modifier = async (req, res) => {
  const { nom, email, role, actif, mot_de_passe, telephone } = req.body;
  // Empêcher la modification d'un compte superadmin
  const check = await pool.query('SELECT role, entreprise_id FROM utilisateurs WHERE id = $1', [req.params.id]);
  if (!check.rows.length) return res.status(404).json({ success: false, message: 'Utilisateur non trouvé' });
  if (check.rows[0].role === 'superadmin' || String(check.rows[0].entreprise_id) !== String(req.user.entreprise_id))
    return res.status(403).json({ success: false, message: 'Action non autorisée' });
  // Empêcher d'assigner le rôle superadmin
  if (role === 'superadmin') return res.status(403).json({ success: false, message: 'Action non autorisée' });
  try {
    let query, params;
    if (mot_de_passe) {
      const hash = await bcrypt.hash(mot_de_passe, 10);
      query  = 'UPDATE utilisateurs SET nom=$1, email=$2, telephone=$3, role=$4, actif=$5, mot_de_passe=$6, updated_at=NOW() WHERE id=$7 RETURNING id, nom, email, telephone, role, actif';
      params = [nom, email, telephone || null, role, actif, hash, req.params.id];
    } else {
      query  = 'UPDATE utilisateurs SET nom=$1, email=$2, telephone=$3, role=$4, actif=$5, updated_at=NOW() WHERE id=$6 RETURNING id, nom, email, telephone, role, actif';
      params = [nom, email, telephone || null, role, actif, req.params.id];
    }
    const { rows } = await pool.query(query, params);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Utilisateur non trouvé' });

    // Re-lier par email si changement d'email
    await pool.query(
      'UPDATE intervenants SET utilisateur_id = $1 WHERE LOWER(email) = LOWER($2) AND utilisateur_id IS NULL',
      [rows[0].id, email]
    );

    res.json({ success: true, data: rows[0] });
  } catch (err) {
    if (err.code === '23505')
      return res.status(400).json({ success: false, message: 'Cet email est déjà utilisé' });
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.supprimer = async (req, res) => {
  // Empêcher la suppression d'un compte superadmin ou d'une autre entreprise
  const check = await pool.query('SELECT role, entreprise_id FROM utilisateurs WHERE id = $1', [req.params.id]);
  if (!check.rows.length) return res.status(404).json({ success: false, message: 'Utilisateur non trouvé' });
  if (check.rows[0].role === 'superadmin' || String(check.rows[0].entreprise_id) !== String(req.user.entreprise_id))
    return res.status(403).json({ success: false, message: 'Action non autorisée' });
  try {
    await pool.query('UPDATE intervenants SET utilisateur_id = NULL WHERE utilisateur_id = $1', [req.params.id]);
    const { rows } = await pool.query('DELETE FROM utilisateurs WHERE id = $1 RETURNING id', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Utilisateur non trouvé' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
