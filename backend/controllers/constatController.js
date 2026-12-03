const pool = require('../config/database');
const Constat = require('../models/Constat');
const { notifierEditeurs, notifierIntervenantsProjet } = require('../helpers/notificationHelper');

exports.creerConstat = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { projet, referenceDoc, titreConstat, dateConstat, derniereMiseAJour,
            phaseControle, nature, lotParDefaut, plansSelectionnesIds } = req.body;

    if (!projet || !referenceDoc || !titreConstat || !dateConstat || !phaseControle || !nature || !lotParDefaut)
      return res.status(400).json({ success: false, message: 'Tous les champs obligatoires doivent être remplis' });

    if (!plansSelectionnesIds?.length)
      return res.status(400).json({ success: false, message: 'Au moins un plan doit être sélectionné' });

    const projetCheck = await client.query('SELECT id, nom FROM projets WHERE id = $1', [projet]);
    if (projetCheck.rows.length === 0)
      return res.status(404).json({ success: false, message: 'Projet non trouvé' });

    // Intervenant : vérifier qu'il est assigné à ce projet
    if (req.user.role === 'intervenant') {
      const { rows: assigned } = await client.query(
        'SELECT 1 FROM intervenants WHERE utilisateur_id = $1 AND projet_id = $2',
        [req.user.id, projet]
      );
      if (assigned.length === 0) {
        await client.query('ROLLBACK');
        return res.status(403).json({ success: false, message: 'Vous ne pouvez pas créer un constat sur ce projet' });
      }
    }

    const constat = await Constat.creer(client, req.body, req.user.entreprise_id);
    await Constat.ajouterPlans(client, constat.id, plansSelectionnesIds);
    await client.query('COMMIT');
    const auteur = req.user.nom || req.user.email;
    const ctxConstatCree = { auteur, projet_nom: projetCheck.rows[0].nom, titre_constat: titreConstat };
    if (req.user.role === 'intervenant') {
      notifierEditeurs('constat_cree', `${auteur} a créé un constat : ${titreConstat} (${projetCheck.rows[0].nom})`, { projet_id: Number(projet), constat_id: constat.id, contexteEmail: ctxConstatCree }).catch(() => {});
    } else {
      notifierIntervenantsProjet(projet, 'constat_cree', `Nouveau constat : ${titreConstat}`, { projet_id: Number(projet), constat_id: constat.id, contexteEmail: ctxConstatCree }, req.user.id).catch(() => {});
    }
    res.status(201).json({ success: true, data: { ...constat, plansSelectionnesIds, projet_nom: projetCheck.rows[0].nom } });
  } catch (error) {
    await client.query('ROLLBACK');
    res.status(400).json({ success: false, message: error.message });
  } finally {
    client.release();
  }
};

exports.obtenirConstats = async (req, res) => {
  try {
    let data = await Constat.obtenirTous(req.user.entreprise_id);
    if (req.user.role === 'intervenant') {
      const { rows } = await pool.query(
        'SELECT DISTINCT projet_id FROM intervenants WHERE utilisateur_id = $1',
        [req.user.id]
      );
      const ids = rows.map(r => r.projet_id);
      data = data.filter(c => ids.includes(c.projet_id));
    }
    res.status(200).json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.obtenirConstatsParProjet = async (req, res) => {
  try {
    const data = await Constat.obtenirParProjet(req.params.projetId);
    res.status(200).json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.obtenirConstatParId = async (req, res) => {
  try {
    const data = await Constat.obtenirParId(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Constat non trouvé' });

    // Intervenant : vérifier qu'il est assigné au projet du constat
    if (req.user.role === 'intervenant') {
      const { rows } = await pool.query(
        'SELECT 1 FROM intervenants WHERE utilisateur_id = $1 AND projet_id = $2',
        [req.user.id, data.projet_id]
      );
      if (rows.length === 0)
        return res.status(403).json({ success: false, message: 'Accès refusé à ce constat' });
    }

    res.status(200).json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.mettreAJourConstat = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { plansSelectionnesIds } = req.body;

    // Conserver le statut actuel si non fourni
    const constatActuel = await client.query('SELECT statut FROM constats WHERE id = $1', [req.params.id]);
    if (!constatActuel.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Constat non trouvé' });
    }
    const statutActuel = req.body.statut || constatActuel.rows[0].statut;

    const data = await Constat.mettreAJour(client, req.params.id, { ...req.body, statut: statutActuel });

    // Mettre à jour les plans si fournis
    if (plansSelectionnesIds?.length) {
      await client.query('DELETE FROM constat_plans WHERE constat_id = $1', [req.params.id]);
      await Constat.ajouterPlans(client, req.params.id, plansSelectionnesIds);
    }

    await client.query('COMMIT');

    const auteur = req.user.nom || req.user.email;
    if (req.user.role === 'intervenant') {
      notifierEditeurs('constat_modifie', `${auteur} a modifié le constat : ${data.titre_constat}`, { constat_id: data.id, projet_id: data.projet_id }).catch(() => {});
    }
    res.status(200).json({ success: true, data });
  } catch (error) {
    await client.query('ROLLBACK');
    res.status(400).json({ success: false, message: error.message });
  } finally {
    client.release();
  }
};

exports.finaliserConstat = async (req, res) => {
  try {
    // Seul un éditeur/admin peut finaliser (exporter le PV)
    if (req.user.role === 'intervenant')
      return res.status(403).json({ success: false, message: 'Les intervenants ne peuvent pas finaliser un constat' });
    const { id } = req.params;
    const result = await pool.query(
      'UPDATE constats SET statut = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
      ['finalise', id]
    );
    if (!result.rows.length) return res.status(404).json({ success: false, message: 'Constat non trouvé' });
    const c = result.rows[0];
    const auteur = req.user.nom || req.user.email;
    const msg = `PV finalisé : ${c.titre_constat} — exporté par ${auteur}`;
    // Récupère le nom du projet pour le contexte email
    const projetRow = await pool.query('SELECT nom FROM projets WHERE id = $1', [c.projet_id]);
    const ctxPV = { auteur, titre_constat: c.titre_constat, projet_nom: projetRow.rows[0]?.nom || '' };
    notifierEditeurs('pv_finalise', msg, { constat_id: c.id, projet_id: c.projet_id, contexteEmail: ctxPV }).catch(() => {});
    notifierIntervenantsProjet(c.projet_id, 'pv_finalise', msg, { constat_id: c.id, projet_id: c.projet_id, contexteEmail: ctxPV }, req.user.id).catch(() => {});
    res.status(200).json({ success: true, data: c });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.changerStatut = async (req, res) => {
  try {
    // Seul un éditeur/admin peut changer le statut
    if (req.user.role === 'intervenant')
      return res.status(403).json({ success: false, message: 'Les intervenants ne peuvent pas modifier le statut' });
    const { statut } = req.body;
    const result = await pool.query(
      'UPDATE constats SET statut = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
      [statut, req.params.id]
    );
    if (!result.rows.length) return res.status(404).json({ success: false, message: 'Constat non trouvé' });
    res.status(200).json({ success: true, data: result.rows[0] });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.supprimerConstat = async (req, res) => {
  try {
    // Seul un éditeur/admin peut supprimer un constat
    if (req.user.role === 'intervenant')
      return res.status(403).json({ success: false, message: 'Les intervenants ne peuvent pas supprimer un constat' });
    const data = await Constat.supprimer(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Constat non trouvé' });
    const auteur = req.user.nom || req.user.email;
    notifierEditeurs('constat_supprime', `${auteur} a supprimé un constat : ${data.titre_constat}`, { projet_id: data.projet_id }).catch(() => {});
    res.status(200).json({ success: true, message: 'Constat supprimé avec succès' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.ajouterPlanAuConstat = async (req, res) => {
  const client = await pool.connect();
  try {
    const { planId, niveau } = req.body;
    const data = await Constat.ajouterPlanAuConstat(client, req.params.id, planId, niveau);
    res.status(200).json({ success: true, data });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  } finally {
    client.release();
  }
};

exports.ajouterAnnotation = async (req, res) => {
  const client = await pool.connect();
  try {
    const data = await Constat.ajouterAnnotation(client, req.params.constatPlanId, req.body);
    res.status(200).json({ success: true, data });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  } finally {
    client.release();
  }
};
