const pool = require('../config/database');
const Projet = require('../models/Projet');
const { notifier, notifierIntervenantsProjet, notifierAdmins } = require('../helpers/notificationHelper');

exports.creerProjet = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { nom, adresse, intervenants, plans } = req.body;

    console.log('[creerProjet] body reçu:', JSON.stringify({
      nom, adresse,
      intervenants: intervenants?.length,
      plans: plans?.length,
    }, null, 2));

    if (!nom || !adresse) {
      console.log('[creerProjet] champs manquants:', { nom: !!nom, adresse: !!adresse });
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'Veuillez renseigner le nom et l\'adresse' });
    }

    if (!plans?.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'Au moins un plan doit être importé' });
    }

    const projet = await Projet.creer(client, req.body, req.user.entreprise_id);
    const intervenantsInseres = intervenants?.length ? await Projet.insererIntervenants(client, projet.id, intervenants, projet.nom) : [];
    const plansInseres = await Projet.insererPlans(client, projet.id, plans);

    await client.query('COMMIT');
    // Notifier les intervenants du projet créé
    notifierIntervenantsProjet(projet.id, 'projet_cree', `Nouveau projet créé : ${projet.nom}`, { projet_id: projet.id }, req.user.id).catch(() => {});
    res.status(201).json({ success: true, data: { ...projet, intervenants: intervenantsInseres, plans: plansInseres } });
  } catch (error) {
    await client.query('ROLLBACK');
    res.status(400).json({ success: false, message: error.message });
  } finally {
    client.release();
  }
};

exports.obtenirProjets = async (req, res) => {
  try {
    let data = await Projet.obtenirTous(req.user.entreprise_id);
    // Intervenant : seulement ses projets via la table intervenants
    if (req.user.role === 'intervenant') {
      const { rows } = await pool.query(
        'SELECT DISTINCT projet_id FROM intervenants WHERE utilisateur_id = $1',
        [req.user.id]
      );
      const ids = rows.map(r => r.projet_id);
      data = data.filter(p => ids.includes(p.id));
    }
    res.status(200).json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// SÉCURITÉ : entreprise_id de l'utilisateur (issu du JWT) est transmis au
// modèle pour empêcher l'accès au projet d'une autre entreprise (IDOR).
exports.obtenirProjetParId = async (req, res) => {
  const client = await pool.connect();
  try {
    const data = await Projet.obtenirParId(client, req.params.id, req.user.entreprise_id);
    if (!data) return res.status(404).json({ success: false, message: 'Projet non trouvé' });
    res.status(200).json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  } finally {
    client.release();
  }
};

exports.mettreAJourProjet = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { nom, adresse, intervenants, plans } = req.body;

    console.log('[mettreAJourProjet] body reçu:', JSON.stringify({
      nom, adresse,
      intervenants: intervenants?.length,
      plans: plans?.length,
    }, null, 2));

    if (!nom) {
      console.log('[mettreAJourProjet] champs manquants:', { nom: !!nom });
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'Veuillez renseigner le nom du projet' });
    }

    // SÉCURITÉ : on vérifie l'appartenance du projet à l'entreprise de
    // l'utilisateur avant toute lecture/écriture liée à ce projet.
    const ancienRes = await client.query(
      'SELECT responsable_id FROM projets WHERE id = $1 AND entreprise_id = $2',
      [req.params.id, req.user.entreprise_id]
    );
    if (!ancienRes.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Projet non trouvé' });
    }
    const ancienResponsableId = ancienRes.rows[0]?.responsable_id ?? null;

    const projet = await Projet.mettreAJour(client, req.params.id, req.body, req.user.entreprise_id);
    if (!projet) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Projet non trouvé' });
    }

    if (intervenants?.length) {
      await client.query('DELETE FROM intervenants WHERE projet_id = $1', [req.params.id]);
      await Projet.insererIntervenants(client, req.params.id, intervenants, projet.nom);
    }

    if (plans?.length) {
      await Projet.synchroniserPlans(client, req.params.id, plans);
    }

    await client.query('COMMIT');
    notifierIntervenantsProjet(req.params.id, 'projet_modifie', `Projet modifié : ${projet.nom}`, { projet_id: Number(req.params.id) }, req.user.id).catch(() => {});

    // Notification changement de responsable
    const nouveauResponsableId = req.body.responsable_id ?? null;
    if (nouveauResponsableId && String(nouveauResponsableId) !== String(ancienResponsableId)) {
      const auteurProjet = req.user.nom || req.user.email;

      // Noms pour les emails
      const [ancienRow, nouveauRow] = await Promise.all([
        ancienResponsableId ? pool.query('SELECT nom, email FROM utilisateurs WHERE id = $1', [ancienResponsableId]) : Promise.resolve({ rows: [] }),
        pool.query('SELECT nom, email FROM utilisateurs WHERE id = $1', [nouveauResponsableId]),
      ]);
      const ancienNom  = ancienRow.rows[0]?.nom  || ancienRow.rows[0]?.email  || '—';
      const nouveauNom = nouveauRow.rows[0]?.nom || nouveauRow.rows[0]?.email || '—';

      // Nouveau responsable
      notifier(nouveauResponsableId, 'responsable_designe',
        `Vous êtes désigné(e) responsable du projet : ${projet.nom}`,
        { projet_id: Number(req.params.id), contexteEmail: { projet_nom: projet.nom, auteur: auteurProjet } }
      ).catch(() => {});

      // Ancien responsable
      if (ancienResponsableId) {
        notifier(ancienResponsableId, 'responsable_retire',
          `Vous n'êtes plus responsable du projet : ${projet.nom}`,
          { projet_id: Number(req.params.id), contexteEmail: { projet_nom: projet.nom, auteur: auteurProjet, nouveau_responsable: nouveauNom } }
        ).catch(() => {});
      }

      // Admins
      notifierAdmins('responsable_change_admin',
        `Réattribution du projet ${projet.nom} : ${ancienNom} → ${nouveauNom}`,
        { projet_id: Number(req.params.id), contexteEmail: { projet_nom: projet.nom, auteur: auteurProjet, ancien_responsable: ancienNom, nouveau_responsable: nouveauNom } }
      ).catch(() => {});
    }

    res.status(200).json({ success: true, data: projet });
  } catch (error) {
    await client.query('ROLLBACK');
    res.status(400).json({ success: false, message: error.message });
  } finally {
    client.release();
  }
};

// SÉCURITÉ : entreprise_id ajouté à la clause WHERE pour empêcher qu'un
// utilisateur change le statut d'un projet d'une autre entreprise.
exports.changerStatut = async (req, res) => {
  try {
    const { statut } = req.body;
    const statutsValides = ['remarques_localisation', 'archive'];
    if (!statutsValides.includes(statut)) {
      return res.status(400).json({ success: false, message: 'Statut de projet invalide' });
    }
    const result = await pool.query(
      'UPDATE projets SET statut = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 AND entreprise_id = $3 RETURNING *',
      [statut, req.params.id, req.user.entreprise_id]
    );
    if (!result.rows.length) return res.status(404).json({ success: false, message: 'Projet non trouvé' });
    res.status(200).json({ success: true, data: result.rows[0] });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// SÉCURITÉ : entreprise_id transmis au modèle pour empêcher la suppression
// d'un projet appartenant à une autre entreprise.
exports.supprimerProjet = async (req, res) => {
  try {
    const data = await Projet.supprimer(req.params.id, req.user.entreprise_id);
    if (!data) return res.status(404).json({ success: false, message: 'Projet non trouvé' });
    res.status(200).json({ success: true, message: 'Projet supprimé avec succès' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.obtenirSuivi = async (req, res) => {
  try {
    const entreprise_id = req.user.entreprise_id;
    const { rows } = await pool.query(`
      SELECT
        p.id, p.nom, p.adresse, p.statut, p.created_at,
        COUNT(DISTINCT c.id)                                                  AS nb_constats,
        COUNT(DISTINCT ac.id) FILTER (WHERE ac.statut != 'Lev\u00e9e')           AS nb_reserves,
        COUNT(DISTINCT ac.id) FILTER (WHERE ac.statut = 'Lev\u00e9e')            AS nb_reserves_levees,
        COUNT(DISTINCT z.id)                                                  AS nb_zones_total,
        ARRAY_AGG(DISTINCT z.typologie) FILTER (WHERE z.typologie IS NOT NULL) AS zones_noms,
        GREATEST(MAX(c.updated_at), p.updated_at)                             AS derniere_activite
      FROM projets p
      LEFT JOIN constats c ON c.projet_id = p.id
      LEFT JOIN constat_plans cp ON cp.constat_id = c.id
      LEFT JOIN annotations_constat ac ON ac.constat_plan_id = cp.id
      LEFT JOIN plans pl ON pl.projet_id = p.id
      LEFT JOIN zones z ON z.plan_id = pl.id
      WHERE p.entreprise_id = $1
      GROUP BY p.id
      ORDER BY p.created_at DESC
    `, [entreprise_id]);

    const data = rows.map(r => {
      const nb_constats        = Number(r.nb_constats);
      const nb_reserves        = Number(r.nb_reserves);
      const nb_reserves_levees = Number(r.nb_reserves_levees);
      const nb_zones_total     = Number(r.nb_zones_total);
      const total_reserves     = nb_reserves + nb_reserves_levees;

      const ageEnJours = (Date.now() - new Date(r.created_at).getTime()) / 86400000;
      const statut = r.statut === 'archive'
        ? 'archive'
        : r.statut === 'remarques_localisation' && total_reserves > 0 && nb_reserves === 0
          ? 'termine'
          : ageEnJours < 7
            ? 'nouveau'
            : 'en_cours';

      const progression = total_reserves > 0
        ? Math.round((nb_reserves_levees / total_reserves) * 100)
        : 0;

      return {
        ...r,
        nb_constats,
        nb_reserves,
        nb_reserves_levees,
        nb_zones_total,
        zones_noms: r.zones_noms || [],
        statut,
        colonne: statut,
        progression,
      };
    });

    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// SÉCURITÉ : on vérifie que le projet appartient bien à l'entreprise de
// l'utilisateur avant d'y insérer un plan (empêche l'injection de plans
// dans le projet d'une autre entreprise en devinant l'id).
exports.ajouterPlan = async (req, res) => {
  const client = await pool.connect();
  try {
    const appartient = await Projet.appartientAEntreprise(client, req.params.id, req.user.entreprise_id);
    if (!appartient) {
      return res.status(404).json({ success: false, message: 'Projet non trouvé' });
    }

    const plans = await Projet.insererPlans(client, req.params.id, [req.body]);
    res.status(200).json({ success: true, data: plans[0] });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  } finally {
    client.release();
  }
};