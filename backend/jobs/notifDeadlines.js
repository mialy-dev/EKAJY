const cron = require('node-cron');
const pool = require('../config/database');
const { envoyerEmailMultiple } = require('../helpers/emailService');
const SEUILS = [7, 3, 1, 0]; // jours avant échéance
async function verifierDeadlines() {
  const client = await pool.connect();
  try {
    const aujourd_hui = new Date();
    aujourd_hui.setHours(0, 0, 0, 0);

    for (const joursAvant of SEUILS) {
      const cible = new Date(aujourd_hui);
      cible.setDate(cible.getDate() + joursAvant);
      const dateStr = cible.toISOString().split('T')[0];

      const { rows: reserves } = await client.query(
        `SELECT
           ac.id, ac.numero, ac.date_limite_levee,
           c.id AS constat_id, c.titre_constat,
           p.id AS projet_id, p.nom AS projet_nom,
           u.id AS intervenant_user_id
         FROM annotations_constat ac
         JOIN constat_plans cp ON cp.id = ac.constat_plan_id
         JOIN constats c       ON c.id  = cp.constat_id
         JOIN projets p        ON p.id  = c.projet_id
         LEFT JOIN intervenants i ON i.projet_id = p.id
         LEFT JOIN utilisateurs u ON u.email = i.email AND u.actif = true
         WHERE ac.date_limite_levee = $1
           AND ac.statut NOT IN ('Levée')`,
        [dateStr]
      );

      for (const r of reserves) {
        const label = joursAvant === 0
          ? "AUJOURD'HUI"
          : `dans ${joursAvant} jour${joursAvant > 1 ? 's' : ''}`;

        const dateFr = new Date(r.date_limite_levee).toLocaleDateString('fr-FR');
        const message = `⚠️ Réserve n°${r.numero} — "${r.projet_nom}" (${r.titre_constat}) doit être levée ${label} (DL : ${dateFr})`;
        const ctxEmail = { numero: r.numero, projet_nom: r.projet_nom, titre_constat: r.titre_constat, label, date_limite: dateFr };

        const { rows: editeurs } = await client.query(
          `SELECT id FROM utilisateurs WHERE role = 'editeur' AND actif = true`
        );

        const destinataires = new Set(editeurs.map(e => e.id));
        if (r.intervenant_user_id) destinataires.add(r.intervenant_user_id);

        for (const userId of destinataires) {
          // Anti-doublon : pas deux fois la même notif le même jour
          const { rows: existe } = await client.query(
            `SELECT id FROM notifications
             WHERE utilisateur_id = $1
               AND type = 'deadline_reserve'
               AND projet_id = $2
               AND message LIKE $3
               AND created_at::date = CURRENT_DATE`,
            [userId, r.projet_id, `%Réserve n°${r.numero}%${r.projet_nom}%`]
          );
          if (existe.length > 0) continue;

          await client.query(
            `INSERT INTO notifications (utilisateur_id, type, message, projet_id, constat_id)
             VALUES ($1, 'deadline_reserve', $2, $3, $4)`,
            [userId, message, r.projet_id, r.constat_id]
          );
        }

        // Email groupé à tous les destinataires
        const emailsDest = [];
        for (const userId of destinataires) {
          const { rows: uRows } = await client.query('SELECT email FROM utilisateurs WHERE id = $1 AND actif = true', [userId]);
          if (uRows[0]?.email) emailsDest.push(uRows[0].email);
        }
        if (emailsDest.length) {
          envoyerEmailMultiple(emailsDest, 'deadline_reserve', ctxEmail).catch(() => {});
        }
      }
    }
    console.log(`[notifDeadlines] OK — ${new Date().toLocaleString('fr-FR')}`);
  } catch (err) {
    console.error('[notifDeadlines] Erreur:', err.message);
  } finally {
    client.release();
  }
}

// Tous les jours à 8h00
cron.schedule('0 8 * * *', verifierDeadlines);

// Exécution au démarrage du serveur
verifierDeadlines();

module.exports = { verifierDeadlines };
