const pool = require('../config/database');
const { notifier, notifierAdmins } = require('../helpers/notificationHelper');

// ── Tous : liste de tous les projets (pour le select de demande) ─────────────
exports.projetsDispo = async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, nom FROM projets WHERE entreprise_id = $1 AND responsable_id IS DISTINCT FROM $2 ORDER BY nom',
      [req.user.entreprise_id, req.user.id]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Éditeur : soumettre une demande ──────────────────────────────────────────
exports.soumettre = async (req, res) => {
  const { projet_id, message } = req.body;
  if (!projet_id)
    return res.status(400).json({ success: false, message: 'projet_id requis' });

  try {
    const projetRow = await pool.query('SELECT nom FROM projets WHERE id = $1', [projet_id]);
    if (!projetRow.rows.length)
      return res.status(404).json({ success: false, message: 'Projet non trouvé' });

    const { rows } = await pool.query(
      `INSERT INTO demandes_affectation (projet_id, demandeur_id, message)
       VALUES ($1, $2, $3)
       ON CONFLICT (projet_id, demandeur_id)
       DO UPDATE SET statut = 'en_attente', message = EXCLUDED.message, created_at = NOW()
       RETURNING *`,
      [projet_id, req.user.id, message || null]
    );

    const demandeur = req.user.nom || req.user.email;
    const projetNom = projetRow.rows[0].nom;

    notifierAdmins('demande_affectation',
      `${demandeur} demande à être affecté au projet : ${projetNom}`,
      { projet_id: Number(projet_id), contexteEmail: { projet_nom: projetNom, auteur: demandeur } }
    ).catch(() => {});

    res.status(201).json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Éditeur : mes demandes ────────────────────────────────────────────────────
exports.mesDemandes = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT da.*, p.nom AS projet_nom
       FROM demandes_affectation da
       JOIN projets p ON p.id = da.projet_id
       WHERE da.demandeur_id = $1
       ORDER BY da.created_at DESC`,
      [req.user.id]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Admin : toutes les demandes en attente ────────────────────────────────────
exports.obtenirToutes = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT da.*, p.nom AS projet_nom, u.nom AS demandeur_nom, u.email AS demandeur_email
       FROM demandes_affectation da
       JOIN projets p      ON p.id = da.projet_id
       JOIN utilisateurs u ON u.id = da.demandeur_id
       ORDER BY da.created_at DESC`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Admin : traiter une demande (accepter / refuser) ─────────────────────────
exports.traiter = async (req, res) => {
  const { statut } = req.body; // 'acceptee' | 'refusee'
  if (!['acceptee', 'refusee'].includes(statut))
    return res.status(400).json({ success: false, message: 'statut invalide' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const demandeRes = await client.query(
      `UPDATE demandes_affectation
       SET statut = $1, traite_par = $2, traite_le = NOW()
       WHERE id = $3
       RETURNING *, (SELECT nom FROM projets WHERE id = projet_id) AS projet_nom`,
      [statut, req.user.id, req.params.id]
    );
    if (!demandeRes.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Demande non trouvée' });
    }
    const demande = demandeRes.rows[0];

    // Si acceptée → affecter le demandeur comme intervenant du nouveau projet
    if (statut === 'acceptee') {
      // 1. Retirer le demandeur de son ancien projet (1 intervenant = 1 projet)
      await client.query(
        'DELETE FROM intervenants WHERE utilisateur_id = $1 AND projet_id <> $2',
        [demande.demandeur_id, demande.projet_id]
      );

      // 2. Ajouter le demandeur comme intervenant du nouveau projet
      //    (s'il n'y est pas déjà)
      const demandeurInfo = await client.query(
        'SELECT nom, email FROM utilisateurs WHERE id = $1',
        [demande.demandeur_id]
      );
      const { nom, email } = demandeurInfo.rows[0];

      await client.query(
        `INSERT INTO intervenants (projet_id, nom, email, utilisateur_id)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT DO NOTHING`,
        [demande.projet_id, nom, email, demande.demandeur_id]
      );

      // 3. Si le projet n'a pas de responsable_id, mettre le premier admin
      const projetRes = await client.query(
        'SELECT responsable_id FROM projets WHERE id = $1',
        [demande.projet_id]
      );
      if (!projetRes.rows[0]?.responsable_id) {
        const adminRow = await client.query(
          "SELECT id FROM utilisateurs WHERE role = 'editeur' AND actif = true AND entreprise_id = (SELECT entreprise_id FROM projets WHERE id = $1) ORDER BY id LIMIT 1",
          [demande.projet_id]
        );
        if (adminRow.rows[0]) {
          await client.query(
            'UPDATE projets SET responsable_id = $1 WHERE id = $2',
            [adminRow.rows[0].id, demande.projet_id]
          );
        }
      }
    }

    await client.query('COMMIT');

    const adminNom     = req.user.nom || req.user.email;
    const demandeurRow  = await pool.query('SELECT nom, email FROM utilisateurs WHERE id = $1', [demande.demandeur_id]);
    const demandeurNom  = demandeurRow.rows[0]?.nom || '—';

    // Notifier le demandeur
    const msgDemandeur = statut === 'acceptee'
      ? `Votre demande d'affectation au projet "${demande.projet_nom}" a été acceptée`
      : `Votre demande d'affectation au projet "${demande.projet_nom}" a été refusée`;

    notifier(demande.demandeur_id,
      statut === 'acceptee' ? 'demande_acceptee' : 'demande_refusee',
      msgDemandeur,
      { projet_id: demande.projet_id, contexteEmail: { projet_nom: demande.projet_nom, auteur: adminNom } }
    ).catch(() => {});

    if (statut === 'acceptee') {
      notifierAdmins('responsable_change_admin',
        `${demandeurNom} est maintenant intervenant sur le projet "${demande.projet_nom}"`,
        { projet_id: demande.projet_id, contexteEmail: { projet_nom: demande.projet_nom, auteur: adminNom, nouveau_responsable: demandeurNom } }
      ).catch(() => {});
    }

    res.json({ success: true, data: demande });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, message: err.message });
  } finally {
    client.release();
  }
};
