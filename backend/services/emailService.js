const APP_URL = process.env.APP_URL || 'http://localhost:5173';

async function sendBrevoEmail({ to, subject, html }) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      sender: { name: process.env.BREVO_SENDER_NAME, email: process.env.BREVO_SENDER_EMAIL },
      to: [{ email: to }],
      subject,
      htmlContent: html,
    }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Brevo error ${res.status}: ${err}`);
  }
}

exports.sendInvitation = async ({ to, nom, token }) => {
  const link = `${APP_URL}/invitation?token=${token}`;
  await sendBrevoEmail({
    to,
    subject: 'Bienvenue sur E-Kajy — Activez votre compte',
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:auto">
        <h2 style="color:#1e2a3a">Bienvenue sur E-Kajy, ${nom} !</h2>
        <p>Votre compte a été créé. Cliquez sur le bouton ci-dessous pour définir votre mot de passe et activer votre accès.</p>
        <a href="${link}" style="display:inline-block;margin:20px 0;padding:12px 28px;background:#2f8fc4;color:#fff;border-radius:6px;text-decoration:none;font-weight:700">
          Activer mon compte
        </a>
        <p style="color:#888;font-size:12px">Ce lien est valable 48h. Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.</p>
      </div>
    `,
  });
};

exports.sendProjetAssigne = async ({ to, nom, projetNom }) => {
  await sendBrevoEmail({
    to,
    subject: `E-Kajy — Vous avez été assigné au projet : ${projetNom}`,
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:auto">
        <h2 style="color:#1e2a3a">Assignation à un projet</h2>
        <p>Bonjour ${nom},</p>
        <p>Vous avez été assigné(e) en tant qu'intervenant sur le projet <strong>${projetNom}</strong>.</p>
        <p>Connectez-vous à E-Kajy pour consulter les détails du projet.</p>
        <a href="${APP_URL}" style="display:inline-block;margin:20px 0;padding:12px 28px;background:#2f8fc4;color:#fff;border-radius:6px;text-decoration:none;font-weight:700">
          Accéder à E-Kajy
        </a>
      </div>
    `,
  });
};

exports.sendResetPassword = async ({ to, nom, token }) => {
  const link = `${APP_URL}/reset-password?token=${token}`;
  await sendBrevoEmail({
    to,
    subject: 'E-Kajy — Réinitialisation de votre mot de passe',
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:auto">
        <h2 style="color:#1e2a3a">Réinitialisation du mot de passe</h2>
        <p>Bonjour ${nom},</p>
        <p>Vous avez demandé à réinitialiser votre mot de passe. Cliquez sur le bouton ci-dessous :</p>
        <a href="${link}" style="display:inline-block;margin:20px 0;padding:12px 28px;background:#2f8fc4;color:#fff;border-radius:6px;text-decoration:none;font-weight:700">
          Réinitialiser mon mot de passe
        </a>
        <p style="color:#888;font-size:12px">Ce lien est valable 1h. Si vous n'avez pas fait cette demande, ignorez cet email.</p>
      </div>
    `,
  });
};
