const pool = require('../config/database');
const { envoyerEmail, envoyerEmailMultiple } = require('./emailService');

// Crée une notification en base pour un utilisateur
async function notifier(utilisateur_id, type, message, options = {}) {
  const { projet_id = null, constat_id = null, contexteEmail = {}, entreprise_id = null } = options;
  await pool.query(
    'INSERT INTO notifications (utilisateur_id, type, message, projet_id, constat_id, entreprise_id) VALUES ($1,$2,$3,$4,$5,$6)',
    [utilisateur_id, type, message, projet_id, constat_id, entreprise_id]
  );
  // Email : récupère l'adresse de l'utilisateur
  try {
    const { rows } = await pool.query('SELECT email FROM utilisateurs WHERE id = $1 AND actif = true', [utilisateur_id]);
    if (rows[0]?.email) {
      envoyerEmail(rows[0].email, type, contexteEmail).catch(() => {});
    }
  } catch (_) {}
}

// Notifie tous les éditeurs
async function notifierEditeurs(type, message, options = {}) {
  const { contexteEmail = {}, entreprise_id = null, ...opts } = options;
  const { rows } = await pool.query(
    `SELECT id, email FROM utilisateurs WHERE role = 'editeur' AND actif = true${entreprise_id ? ' AND entreprise_id = $1' : ''}`,
    entreprise_id ? [entreprise_id] : []
  );
  await Promise.all(rows.map(u => pool.query(
    'INSERT INTO notifications (utilisateur_id, type, message, projet_id, constat_id, entreprise_id) VALUES ($1,$2,$3,$4,$5,$6)',
    [u.id, type, message, opts.projet_id ?? null, opts.constat_id ?? null, entreprise_id]
  )));
  const emails = rows.map(u => u.email).filter(Boolean);
  envoyerEmailMultiple(emails, type, contexteEmail).catch(() => {});
}

// Notifie tous les intervenants d'un projet (sauf l'auteur de l'action)
async function notifierIntervenantsProjet(projet_id, type, message, options = {}, excludeUserId = null) {
  const { contexteEmail = {}, entreprise_id = null, ...opts } = options;
  const { rows } = await pool.query(
    `SELECT DISTINCT u.id, u.email FROM utilisateurs u
     JOIN intervenants i ON i.utilisateur_id = u.id
     WHERE i.projet_id = $1 AND u.actif = true
     ${excludeUserId ? 'AND u.id <> ' + excludeUserId : ''}`,
    [projet_id]
  );
  await Promise.all(rows.map(u => pool.query(
    'INSERT INTO notifications (utilisateur_id, type, message, projet_id, constat_id, entreprise_id) VALUES ($1,$2,$3,$4,$5,$6)',
    [u.id, type, message, projet_id, opts.constat_id ?? null, entreprise_id]
  )));
  const emails = rows.map(u => u.email).filter(Boolean);
  envoyerEmailMultiple(emails, type, contexteEmail).catch(() => {});
}

// Notifie tous les admins (= éditeurs)
async function notifierAdmins(type, message, options = {}) {
  return notifierEditeurs(type, message, options);
}

module.exports = { notifier, notifierEditeurs, notifierAdmins, notifierIntervenantsProjet };
