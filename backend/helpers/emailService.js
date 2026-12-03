const { BrevoClient } = require('@getbrevo/brevo');

// Client Brevo initialisé une seule fois
let _client = null;

function getClient() {
  if (_client) return _client;
  if (!process.env.BREVO_API_KEY) return null;
  _client = new BrevoClient({ apiKey: process.env.BREVO_API_KEY });
  return _client;
}

const APP_NAME = 'EKAJY';
const NOREPLY_EMAIL = process.env.BREVO_SENDER_EMAIL || 'noreply@ekajy.fr';
const NOREPLY_NAME  = process.env.BREVO_SENDER_NAME  || APP_NAME;

// ── Template HTML ─────────────────────────────────────────────────────────────

function wrapTemplate(titre, contenu) {
  return `<!DOCTYPE html><html lang="fr"><body style="margin:0;padding:0;background:#f4f6f9;font-family:Segoe UI,Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px;">
<table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:8px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.08);">
  <tr><td style="background:#1a1f2e;padding:24px 32px;">
    <span style="color:#fff;font-size:20px;font-weight:700;letter-spacing:1px;">${APP_NAME}</span>
  </td></tr>
  <tr><td style="padding:32px;">
    <h2 style="margin:0 0 16px;color:#1a1f2e;font-size:18px;">${titre}</h2>
    ${contenu}
  </td></tr>
  <tr><td style="background:#f4f6f9;padding:16px 32px;text-align:center;">
    <span style="color:#888;font-size:12px;">Email automatique — merci de ne pas répondre.</span>
  </td></tr>
</table></td></tr></table></body></html>`;
}

function ligne(label, valeur) {
  return `<tr>
    <td style="padding:6px 0;color:#555;font-size:14px;width:160px;">${label}</td>
    <td style="padding:6px 0;color:#1a1f2e;font-size:14px;font-weight:600;">${valeur}</td>
  </tr>`;
}
function tableau(...lignes) {
  return `<table cellpadding="0" cellspacing="0" style="width:100%;margin:16px 0;">${lignes.join('')}</table>`;
}
function alerte(texte) {
  return `<div style="background:#fff3cd;border-left:4px solid #f59e0b;padding:12px 16px;border-radius:4px;margin-top:16px;">
    <span style="color:#92400e;font-size:13px;">${texte}</span>
  </div>`;
}

const dateFr = () => new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });

// ── Templates par type ────────────────────────────────────────────────────────

const TEMPLATES = {
  pv_finalise: ({ projet_nom, titre_constat, auteur }) => ({
    subject: `[${APP_NAME}] PV finalisé — ${titre_constat || ''}`,
    html: wrapTemplate('PV finalisé et exporté en PDF', `
      <p style="color:#555;font-size:14px;margin:0 0 16px;">Un procès-verbal vient d'être finalisé et exporté.</p>
      ${tableau(
        ligne('Projet',  projet_nom    || '—'),
        ligne('PV',      titre_constat || '—'),
        ligne('Par',     auteur        || '—'),
        ligne('Date',    dateFr())
      )}
    `),
  }),

  responsable_designe: ({ projet_nom, auteur }) => ({
    subject: `[${APP_NAME}] Vous êtes responsable du projet — ${projet_nom || ''}`,
    html: wrapTemplate('Désignation comme responsable de projet', `
      <p style="color:#555;font-size:14px;margin:0 0 16px;">Vous avez été désigné(e) responsable du projet suivant :</p>
      ${tableau(
        ligne('Projet',       projet_nom || '—'),
        ligne('Désigné par',  auteur     || '—'),
        ligne('Date',         dateFr())
      )}
    `),
  }),

  responsable_retire: ({ projet_nom, auteur, nouveau_responsable }) => ({
    subject: `[${APP_NAME}] Vous n'êtes plus responsable — ${projet_nom || ''}`,
    html: wrapTemplate('Changement de responsable de projet', `
      <p style="color:#555;font-size:14px;margin:0 0 16px;">Vous n'êtes plus responsable du projet suivant :</p>
      ${tableau(
        ligne('Projet',              projet_nom          || '—'),
        ligne('Nouveau responsable', nouveau_responsable || '—'),
        ligne('Modifié par',         auteur              || '—'),
        ligne('Date',                dateFr())
      )}
    `),
  }),

  responsable_change_admin: ({ projet_nom, auteur, ancien_responsable, nouveau_responsable }) => ({
    subject: `[${APP_NAME}] Changement de responsable — ${projet_nom || ''}`,
    html: wrapTemplate('Réattribution de projet', `
      <p style="color:#555;font-size:14px;margin:0 0 16px;">Un projet a été réattribué à un nouveau responsable.</p>
      ${tableau(
        ligne('Projet',              projet_nom          || '—'),
        ligne('Ancien responsable',  ancien_responsable  || '—'),
        ligne('Nouveau responsable', nouveau_responsable || '—'),
        ligne('Modifié par',         auteur              || '—'),
        ligne('Date',                dateFr())
      )}
    `),
  }),

  constat_cree: ({ projet_nom, titre_constat, auteur }) => ({
    subject: `[${APP_NAME}] Nouveau constat — ${titre_constat || ''}`,
    html: wrapTemplate('Nouveau constat créé', `
      <p style="color:#555;font-size:14px;margin:0 0 16px;">Un nouveau constat a été créé sur votre projet.</p>
      ${tableau(
        ligne('Projet',   projet_nom    || '—'),
        ligne('Constat',  titre_constat || '—'),
        ligne('Créé par', auteur        || '—')
      )}
    `),
  }),

  demande_affectation: ({ projet_nom, auteur }) => ({
    subject: `[${APP_NAME}] Demande d'affectation — ${projet_nom || ''}`,
    html: wrapTemplate('Nouvelle demande d\'affectation', `
      <p style="color:#555;font-size:14px;margin:0 0 16px;">Un éditeur souhaite être affecté à un projet.</p>
      ${tableau(
        ligne('Projet',    projet_nom || '—'),
        ligne('Demandé par', auteur    || '—'),
        ligne('Date',      dateFr())
      )}
      ${alerte('Connectez-vous à EKAJY pour accepter ou refuser cette demande.')}
    `),
  }),

  demande_acceptee: ({ projet_nom, auteur }) => ({
    subject: `[${APP_NAME}] Demande acceptée — ${projet_nom || ''}`,
    html: wrapTemplate('Demande d\'affectation acceptée', `
      <p style="color:#555;font-size:14px;margin:0 0 16px;">Votre demande d'affectation a été <strong style="color:#16a34a;">acceptée</strong>.</p>
      ${tableau(
        ligne('Projet',    projet_nom || '—'),
        ligne('Validé par', auteur    || '—'),
        ligne('Date',      dateFr())
      )}
    `),
  }),

  demande_refusee: ({ projet_nom, auteur }) => ({
    subject: `[${APP_NAME}] Demande refusée — ${projet_nom || ''}`,
    html: wrapTemplate('Demande d\'affectation refusée', `
      <p style="color:#555;font-size:14px;margin:0 0 16px;">Votre demande d'affectation a été <strong style="color:#dc2626;">refusée</strong>.</p>
      ${tableau(
        ligne('Projet',    projet_nom || '—'),
        ligne('Refusé par', auteur    || '—'),
        ligne('Date',      dateFr())
      )}
    `),
  }),

  deadline_reserve: ({ numero, projet_nom, titre_constat, label, date_limite }) => ({
    subject: `[${APP_NAME}] ⚠️ Réserve n°${numero} à lever ${label}`,
    html: wrapTemplate(`Échéance réserve — ${label}`, `
      <p style="color:#555;font-size:14px;margin:0 0 16px;">Une réserve arrive à échéance <strong>${label}</strong>.</p>
      ${tableau(
        ligne('Réserve n°',  numero        || '—'),
        ligne('Projet',      projet_nom    || '—'),
        ligne('Constat',     titre_constat || '—'),
        ligne('Date limite', date_limite   || '—')
      )}
      ${alerte('Pensez à mettre à jour le statut de la réserve dans EKAJY.')}
    `),
  }),

  relance_reserve: ({ numero, projet_nom, titre_constat, date_limite, relance_par }) => ({
    subject: `[${APP_NAME}] 🔔 Relance — Réserve n°${numero} à corriger`,
    html: wrapTemplate(`Relance réserve n°${numero}`, `
      <p style="color:#555;font-size:14px;margin:0 0 16px;">Une réserve vous a été relancée et nécessite votre attention.</p>
      ${tableau(
        ligne('Réserve n°',  numero        || '—'),
        ligne('Projet',      projet_nom    || '—'),
        ligne('Constat',     titre_constat || '—'),
        ligne('Date limite', date_limite   || '—'),
        ligne('Relancé par', relance_par   || '—')
      )}
      ${alerte('Merci de traiter cette réserve et de mettre à jour son statut dans EKAJY.')}
    `),
  }),
};

// ── Envoi ─────────────────────────────────────────────────────────────────────

async function envoyerEmail(destinataire, type, contexte = {}) {
  const client = getClient();
  if (!client) return; // Brevo non configuré → silencieux

  const template = TEMPLATES[type];
  if (!template) return;

  const { subject, html } = template(contexte);

  try {
    const result = await client.transactionalEmails.sendTransacEmail({
      sender:      { name: NOREPLY_NAME, email: NOREPLY_EMAIL },
      to:          [{ email: destinataire }],
      subject,
      htmlContent: html,
    });
    console.log(`[emailService] ✅ Envoi OK à ${destinataire} (${type}) — messageId: ${result?.messageId || 'N/A'}`);
  } catch (err) {
    const detail = err?.response?.body || err?.response?.text || err.message;
    console.error(`[emailService] ❌ Échec envoi à ${destinataire} (${type}):`, JSON.stringify(detail, null, 2));
    throw err;
  }
}

async function envoyerEmailMultiple(destinataires, type, contexte = {}) {
  await Promise.all(destinataires.map(d => envoyerEmail(d, type, contexte)));
}

// ── Envoi avec lien de téléchargement PDF ───────────────────────────────

async function envoyerEmailAvecPDF(destinataires, contexte = {}) {
  const client = getClient();
  if (!client) return;

  const { projet_nom, titre_constat, auteur, lienPDF, pdfNom } = contexte;

  const subject = `[${APP_NAME}] PV finalisé — ${titre_constat || ''}`;
  const html = wrapTemplate('PV finalisé — document disponible', `
    <p style="color:#555;font-size:14px;margin:0 0 16px;">Le procès-verbal suivant a été finalisé et est disponible en téléchargement.</p>
    ${tableau(
      ligne('Projet',  projet_nom    || '—'),
      ligne('PV',      titre_constat || '—'),
      ligne('Par',     auteur        || '—'),
      ligne('Date',    dateFr())
    )}
    <div style="text-align:center;margin-top:24px;">
      <a href="${lienPDF}" style="background:#1a1f2e;color:#fff;padding:12px 28px;border-radius:6px;text-decoration:none;font-size:14px;font-weight:600;">Télécharger le PDF</a>
    </div>
  `);

  const dests = (Array.isArray(destinataires) ? destinataires : [destinataires]).map(e => ({ email: e }));

  try {
    const result = await client.transactionalEmails.sendTransacEmail({
      sender:      { name: NOREPLY_NAME, email: NOREPLY_EMAIL },
      to:          dests,
      subject,
      htmlContent: html,
    });
    console.log(`[emailService] ✅ Email PDF envoyé à ${dests.map(d => d.email).join(', ')} — messageId: ${result?.messageId || 'N/A'}`);
  } catch (err) {
    const detail = err?.response?.body || err?.response?.text || err.message;
    console.error('[emailService] ❌ Échec envoi email PDF:', JSON.stringify(detail, null, 2));
    throw err;
  }
}

module.exports = { envoyerEmail, envoyerEmailMultiple, envoyerEmailAvecPDF };
