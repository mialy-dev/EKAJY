const pool         = require('../config/database');
const bcrypt       = require('bcrypt');
const { randomUUID } = require('crypto');
const emailService = require('../services/emailService');

// GET /api/admin/entreprises
exports.listerEntreprises = async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT e.*,
        COUNT(DISTINCT u.id)::int AS nb_utilisateurs,
        COUNT(DISTINCT p.id)::int AS nb_projets
      FROM entreprises e
      LEFT JOIN utilisateurs u ON u.entreprise_id = e.id
      LEFT JOIN projets p      ON p.entreprise_id = e.id
      GROUP BY e.id
      ORDER BY e.created_at DESC
    `);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/admin/entreprises/:id
exports.obtenirEntreprise = async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM entreprises WHERE id = $1', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Entreprise non trouvée' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/admin/entreprises — créer une entreprise + son premier compte éditeur
exports.creerEntreprise = async (req, res) => {
  const { nom, email, telephone, adresse, ville, admin_nom, admin_email } = req.body;
  if (!nom || !admin_email)
    return res.status(400).json({ success: false, message: 'nom et admin_email sont requis' });

  // Vérifier unicité email entreprise (si fourni)
  if (email) {
    const { rows: existEnt } = await pool.query(
      'SELECT id FROM entreprises WHERE email = $1', [email]
    );
    if (existEnt.length)
      return res.status(400).json({ success: false, message: 'Cet email est déjà utilisé par une autre entreprise' });
  }

  // Vérifier unicité email admin
  const { rows: existUser } = await pool.query(
    'SELECT id FROM utilisateurs WHERE email = $1', [admin_email]
  );
  if (existUser.length)
    return res.status(400).json({ success: false, message: 'Cet email admin est déjà associé à un compte existant' });

  const slug = nom.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + Date.now();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: entRows } = await client.query(
      `INSERT INTO entreprises (nom, slug, email, telephone, adresse, ville)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [nom, slug, email || null, telephone || null, adresse || null, ville || null]
    );
    const entreprise = entRows[0];

    const invitationToken = randomUUID();
    const { rows: userRows } = await client.query(
      `INSERT INTO utilisateurs (nom, email, mot_de_passe, role, entreprise_id, invitation_token, compte_actif, actif)
       VALUES ($1,$2,$3,'editeur',$4,$5,FALSE,FALSE) RETURNING id, nom, email, role`,
      [admin_nom || nom, admin_email, await bcrypt.hash(randomUUID(), 10), entreprise.id, invitationToken]
    );

    await client.query('COMMIT');

    // Envoyer l'email d'invitation (non bloquant)
    emailService.sendInvitation({ to: admin_email, nom: admin_nom || nom, token: invitationToken }).catch(console.error);

    res.status(201).json({ success: true, data: { entreprise, admin: userRows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') return res.status(400).json({ success: false, message: 'Email ou slug déjà utilisé — une entreprise créée précédemment utilise déjà ces données' });
    res.status(500).json({ success: false, message: err.message });
  } finally {
    client.release();
  }
};

// PUT /api/admin/entreprises/:id
exports.modifierEntreprise = async (req, res) => {
  const { nom, email, telephone, adresse, ville, actif } = req.body;
  try {
    // Vérifier unicité email entreprise sur modification (exclure l'entreprise courante)
    if (email) {
      const { rows: existEnt } = await pool.query(
        'SELECT id FROM entreprises WHERE email = $1 AND id <> $2', [email, req.params.id]
      );
      if (existEnt.length)
        return res.status(400).json({ success: false, message: 'Cet email est déjà utilisé par une autre entreprise' });
    }
    const { rows } = await pool.query(
      `UPDATE entreprises SET nom=$1, email=$2, telephone=$3, adresse=$4, ville=$5, actif=$6, updated_at=NOW()
       WHERE id=$7 RETURNING *`,
      [nom, email || null, telephone || null, adresse || null, ville || null, actif ?? true, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Entreprise non trouvée' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// DELETE /api/admin/entreprises/:id
exports.supprimerEntreprise = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM utilisateurs WHERE entreprise_id = $1', [req.params.id]);
    const { rows } = await client.query('DELETE FROM entreprises WHERE id = $1 RETURNING id, nom', [req.params.id]);
    if (!rows.length) { await client.query('ROLLBACK'); return res.status(404).json({ success: false, message: 'Entreprise non trouvée' }); }
    await client.query('COMMIT');
    res.json({ success: true, message: `Entreprise "${rows[0].nom}" supprimée` });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, message: err.message });
  } finally {
    client.release();
  }
};
