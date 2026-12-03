const express      = require('express');
const router       = express.Router();
const constatController    = require('../controllers/constatController');
const annotationCtrl       = require('../controllers/AnnotationController');
const descriptionCtrl      = require('../controllers/descriptionController');
const auth                 = require('../middleware/auth');
const checkConstatAccess   = require('../middleware/checkConstatAccess');
const pool                 = require('../config/database');
const { formatCroppedImage } = require('../helpers/imageHelper');

router.use(auth);

// ── Constats ─────────────────────────────────────────────────────
router.post('/',                    constatController.creerConstat);
router.get('/',                     constatController.obtenirConstats);
router.get('/projet/:projetId',     constatController.obtenirConstatsParProjet);
router.get('/:id',                  constatController.obtenirConstatParId);
router.put('/:id',                  checkConstatAccess, constatController.mettreAJourConstat);
router.patch('/:id/statut',         checkConstatAccess, constatController.changerStatut);
router.post('/:id/finaliser',       checkConstatAccess, constatController.finaliserConstat);
router.delete('/:id',               checkConstatAccess, constatController.supprimerConstat);
router.post('/:id/plans',           checkConstatAccess, constatController.ajouterPlanAuConstat);
router.delete('/:id/plans/:planId', checkConstatAccess, async (req, res) => {
  try {
    await pool.query(
      'DELETE FROM constat_plans WHERE constat_id = $1 AND plan_id = $2',
      [req.params.id, req.params.planId]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Annotations ───────────────────────────────────────────────────
router.get(   '/:id/plans/:planId/annotations', annotationCtrl.obtenirAnnotations);
router.post(  '/:id/plans/:planId/annotations', checkConstatAccess, annotationCtrl.ajouterAnnotation);
router.put(   '/:id/annotations/:annoId',        checkConstatAccess, annotationCtrl.modifierAnnotation);
router.delete('/:id/annotations/:annoId',        checkConstatAccess, annotationCtrl.supprimerAnnotation);
router.get(   '/:id/annotations/:annoId/descriptions', descriptionCtrl.getDescriptionsPourAnnotation);
router.put(   '/:id/annotations/:annoId/descriptions', checkConstatAccess, descriptionCtrl.sauvegarderDescriptionsAnnotation);
router.post(  '/:id/annotations/:annoId/descriptions', checkConstatAccess, descriptionCtrl.sauvegarderDescriptionsAnnotation);

// ── Export PDF ────────────────────────────────────────────────────
router.get( '/:id/pv-pdf',     checkConstatAccess, annotationCtrl.genererPVPDF);
router.post('/:id/envoyer-pv', checkConstatAccess, annotationCtrl.envoyerPVParEmail);

// ── Plans avec annotations (génération PDF côté client) ───────────
router.get('/:id/plans-avec-annotations', async (req, res) => {
  try {
    const { id } = req.params;

    const plansDuConstat = await pool.query(
      `SELECT cp.plan_id
       FROM constat_plans cp
       JOIN constats c ON c.id = cp.constat_id
       JOIN projets p ON p.id = c.projet_id
       WHERE cp.constat_id = $1 AND p.statut <> 'archive'`,
      [id]
    );
    // synchroniserAnnotationsZones supprimé : les annotations ne sont créées
    // qu'explicitement par l'utilisateur — plus de création automatique vide.

    const constatRes = await pool.query(
      `SELECT c.id
       FROM constats c
       JOIN projets p ON p.id = c.projet_id
       WHERE c.id = $1 AND p.statut <> 'archive'`,
      [id]
    );
    if (constatRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Constat non trouvé' });
    }

    const plansRes = await pool.query(
      `SELECT pl.id, pl.batiment, pl.niveau, pl.designation, pl.cropped_image, pl.plan_situation, pl.render_scale, pl.pdf_width_pt, pl.pdf_height_pt, cp.id AS cp_id
       FROM constat_plans cp
      JOIN plans pl ON cp.plan_id = pl.id
      JOIN constats c ON c.id = cp.constat_id
      JOIN projets p ON p.id = c.projet_id
      WHERE cp.constat_id = $1 AND p.statut <> 'archive'
       ORDER BY pl.page_number`,
      [id]
    );

    const plans = await Promise.all(
      plansRes.rows.map(async (plan) => {
        const annoRes = await pool.query(
          `SELECT ac.*,
            COALESCE(z.typologie, ac.lot) AS lot,
            COALESCE(
              (
                SELECT json_agg(
                  json_build_object(
                    'description_id', d.id,
                    'nom', d.nom,
                    'remarque', ad.remarque,
                    'statut', ad.statut
                  ) ORDER BY d.id
                )
                FROM annotation_descriptions ad
                JOIN descriptions d ON d.id = ad.description_id
                WHERE ad.annotation_constat_id = ac.id
              ),
              '[]'::json
            ) AS descriptions,
            COALESCE(
              json_agg(
                json_build_object(
                  'id',        ph.id,
                  'mime_type', ph.mime_type,
                  'donnees',   encode(ph.donnees, 'base64')
                )
              ) FILTER (WHERE ph.id IS NOT NULL),
              '[]'
            ) AS photos
           FROM annotations_constat ac
           LEFT JOIN zones         z  ON z.id          = ac.zone_id
           LEFT JOIN remarques r  ON r.annotation_id = ac.id
           LEFT JOIN photos    ph ON ph.remarque_id  = r.id
           WHERE ac.constat_plan_id = $1
           GROUP BY ac.id, z.typologie
           ORDER BY ac.numero`,
          [plan.cp_id]
        );
        return {
          ...plan,
          cropped_image: formatCroppedImage(plan.cropped_image),
          annotations: annoRes.rows,
        };
      })
    );

    res.json({ success: true, data: plans });
  } catch (err) {
    console.error('Erreur plans-avec-annotations :', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Zones (logements à tester) ──────────────────────────────────

// Toutes les zones du chantier (ce constat), avec le bâtiment/niveau
// du plan associé, pour permettre les regroupements par bâtiment côté client.
router.get('/:id/zones', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT z.*, pl.batiment, pl.niveau
       FROM zones z
       JOIN plans pl ON pl.id = z.plan_id
      JOIN constat_plans cp ON cp.plan_id = z.plan_id
      JOIN constats c ON c.id = cp.constat_id
      JOIN projets p ON p.id = c.projet_id
      WHERE cp.constat_id = $1 AND p.statut <> 'archive'
       ORDER BY pl.batiment, z.plan_id,
         CASE WHEN z.numero ~ '^\d+$' THEN z.numero::integer END,
         z.numero`,
      [req.params.id]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/:id/plans/:planId/zones', async (req, res) => {
  try {
    const result = await pool.query(
     `SELECT * FROM zones WHERE plan_id = $1
       ORDER BY
         CASE WHEN numero ~ '^\d+$' THEN numero::integer END,
         numero`,
      [req.params.planId]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Zones "projet" (situation) d'un plan — lues directement depuis le champ
// plans.plan_situation. Utilisé par Home.jsx pour distinguer, dans
// l'affichage, les "Zones projet" (définies à la création du projet) des
// "Zones constat" (table `zones`, créées/marquées pendant un constat).
router.get('/:id/plans/:planId/zones-situation', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT plan_situation FROM plans WHERE id = $1',
      [req.params.planId]
    );
    if (!result.rows.length) return res.json({ success: true, data: [] });

    const raw = result.rows[0].plan_situation;
    let data = [];
    if (raw) {
      try { data = typeof raw === 'string' ? JSON.parse(raw) : raw; }
      catch { data = []; }
    }
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Création d'une zone : plafond du BÂTIMENT = constat_batiments.nb_logements_total
// Le numéro de zone doit être unique au sein du bâtiment, tous niveaux confondus.
//
// `mesures` (objet produit par construireMesuresFinales côté front, via
// ZonePopup) est enregistré dans zones.mesures — la colonne lue par le calcul
// du temps de tâche (tempsTacheController). Il remplace l'ancien `accessoires`.
router.post('/:id/plans/:planId/zones', async (req, res) => {
  const client = await pool.connect();
  try {
    const { numero, numero_lot, typologie, x, y, width, height, points, surface, perimetre, mesures } = req.body;
    const { id: constatId, planId } = req.params;
    const trimmedNumero = String(numero || '').trim();
    const trimmedNumeroLot = String(numero_lot || '').trim();
    const valeurReference = trimmedNumero || trimmedNumeroLot;

    if (typologie === 'Salle de bains' && !valeurReference) {
      return res.status(400).json({ success: false, message: 'Le nom du logement / lot est requis pour les salles de bains' });
    }

    await client.query('BEGIN');

    const planRes = await client.query('SELECT batiment FROM plans WHERE id = $1', [planId]);
    if (planRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Plan non trouvé' });
    }
    const batiment = planRes.rows[0].batiment;

    // ── Plafond du bâtiment (constat_batiments.nb_logements_total) ────
    // Seulement si le plan a un bâtiment défini ET configuré
    if (batiment) {
      const batConfigRes = await client.query(
        'SELECT nb_logements_total FROM constat_batiments WHERE constat_id = $1 AND batiment = $2',
        [constatId, batiment]
      );
      if (batConfigRes.rows.length > 0) {
        const nbLogementsTotal = Number(batConfigRes.rows[0].nb_logements_total);
        const zonesBatimentRes = await client.query(
          `SELECT z.numero FROM zones z
           JOIN plans pl ON pl.id = z.plan_id
           JOIN constat_plans cp ON cp.plan_id = pl.id
           WHERE cp.constat_id = $1 AND pl.batiment = $2`,
          [constatId, batiment]
        );
        if (zonesBatimentRes.rows.some((z) => String(z.numero).trim() === trimmedNumero)) {
          await client.query('ROLLBACK');
          return res.status(400).json({ success: false, message: `Le numéro de zone "${trimmedNumero}" existe déjà dans le bâtiment "${batiment}"` });
        }
        if (zonesBatimentRes.rows.length >= nbLogementsTotal) {
          await client.query('ROLLBACK');
          return res.status(400).json({ success: false, message: `Nombre maximum de zones atteint pour le bâtiment "${batiment}" (${nbLogementsTotal})` });
        }
      }
    }

    const numeroFinal = trimmedNumero || valeurReference;
    const numeroLotFinal = trimmedNumeroLot || numeroFinal;

    const result = await client.query(
      'INSERT INTO zones (plan_id, numero, numero_lot, typologie, x, y, width, height, points, surface, perimetre, mesures) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *',
      [planId, numeroFinal, numeroLotFinal, typologie, x ?? null, y ?? null, width ?? null, height ?? null, points ? JSON.stringify(points) : null, surface ?? null, perimetre ?? null, mesures ? JSON.stringify(mesures) : null]
    );
    const nouvelleZone = result.rows[0];

    // Synchroniser plan_situation : ajouter la zone dans le JSON du plan
    // pour qu'elle soit visible dans l'éditeur projet (ProjetFormPlans)
    const planSitRes = await client.query('SELECT plan_situation FROM plans WHERE id = $1', [planId]);
    const rawSit = planSitRes.rows[0]?.plan_situation;
    let zonesSit = [];
    try { zonesSit = rawSit ? (typeof rawSit === 'string' ? JSON.parse(rawSit) : rawSit) : []; } catch { zonesSit = []; }
    const nouvelleEntree = {
      id: nouvelleZone.id,
      numero: zonesSit.length + 1,
      nom: typologie,
      surface: surface ?? null,
      perimetre: perimetre ?? null,
      mesures: mesures ?? {},
      points: points ?? null,
      x: x ?? null, y: y ?? null, width: width ?? null, height: height ?? null,
      zone_constat_id: nouvelleZone.id,
    };
    zonesSit.push(nouvelleEntree);
    await client.query('UPDATE plans SET plan_situation = $1 WHERE id = $2', [JSON.stringify(zonesSit), planId]);

    await client.query('COMMIT');
    res.json({ success: true, data: { ...nouvelleZone, batiment } });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, message: err.message });
  } finally {
    client.release();
  }
});

router.delete('/:id/plans/:planId/zones/:zoneId', async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'DELETE FROM annotations_constat WHERE zone_id = $1',
      [req.params.zoneId]
    );
    await client.query('DELETE FROM zones WHERE id = $1 AND plan_id = $2', [req.params.zoneId, req.params.planId]);

    // Synchroniser plan_situation : retirer la zone du JSON du plan
    const planSitRes = await client.query('SELECT plan_situation FROM plans WHERE id = $1', [req.params.planId]);
    const rawSit = planSitRes.rows[0]?.plan_situation;
    if (rawSit) {
      try {
        let zonesSit = typeof rawSit === 'string' ? JSON.parse(rawSit) : rawSit;
        const zoneIdNum = Number(req.params.zoneId);
        zonesSit = zonesSit.filter(z => z.zone_constat_id !== zoneIdNum && z.id !== zoneIdNum);
        // Renuméroter
        zonesSit = zonesSit.map((z, i) => ({ ...z, numero: i + 1 }));
        await client.query('UPDATE plans SET plan_situation = $1 WHERE id = $2', [JSON.stringify(zonesSit), req.params.planId]);
      } catch { /* plan_situation corrompu, on ignore */ }
    }

    await client.query('COMMIT');
    res.json({ success: true });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, message: err.message });
  } finally {
    client.release();
  }
});

router.put('/:id/plans/:planId/zones/:zoneId', async (req, res) => {
  const client = await pool.connect();
  try {
    const { typologie } = req.body;
    if (!typologie?.trim()) return res.status(400).json({ success: false, message: 'Typologie requise' });
    await client.query('BEGIN');
    const result = await client.query(
      'UPDATE zones SET typologie = $1 WHERE id = $2 AND plan_id = $3 RETURNING *',
      [typologie.trim(), req.params.zoneId, req.params.planId]
    );
    if (result.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Zone non trouvée' });
    }

    // Synchroniser plan_situation : mettre à jour le nom de la zone
    const planSitRes = await client.query('SELECT plan_situation FROM plans WHERE id = $1', [req.params.planId]);
    const rawSit = planSitRes.rows[0]?.plan_situation;
    if (rawSit) {
      try {
        const zoneIdNum = Number(req.params.zoneId);
        let zonesSit = typeof rawSit === 'string' ? JSON.parse(rawSit) : rawSit;
        zonesSit = zonesSit.map(z =>
          (z.zone_constat_id === zoneIdNum || z.id === zoneIdNum) ? { ...z, nom: typologie.trim() } : z
        );
        await client.query('UPDATE plans SET plan_situation = $1 WHERE id = $2', [JSON.stringify(zonesSit), req.params.planId]);
      } catch { /* plan_situation corrompu, on ignore */ }
    }

    await client.query('COMMIT');
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, message: err.message });
  } finally {
    client.release();
  }
});

// Mise à jour du plan_situation d'un plan (zones de situation projet)
router.put('/:id/plans/:planId/situation', async (req, res) => {
  try {
    const { plan_situation } = req.body;
    const result = await pool.query(
      'UPDATE plans SET plan_situation = $1 WHERE id = $2 RETURNING id',
      [plan_situation, req.params.planId]
    );
    if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'Plan non trouvé' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Bâtiments (nombre total de logements par bâtiment, pour ce constat) ──
// Ressaisi à chaque constat : les valeurs ne sont PAS partagées entre
// plusieurs constats d'un même projet.
router.get('/:id/batiments', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM constat_batiments WHERE constat_id = $1 ORDER BY batiment',
      [req.params.id]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Enregistre/modifie le nb de logements d'un bâtiment pour CE constat.
router.post('/:id/batiments', async (req, res) => {
  const client = await pool.connect();
  try {
    const { batiment, nbLogementsTotal } = req.body;
    const { id: constatId } = req.params;
    const valeur = Number(nbLogementsTotal);

    if (!batiment || !nbLogementsTotal || valeur <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Le nom du bâtiment et un nombre de logements valide sont requis',
      });
    }

    await client.query('BEGIN');

    const result = await client.query(
      `INSERT INTO constat_batiments (constat_id, batiment, nb_logements_total)
       VALUES ($1, $2, $3)
       ON CONFLICT (constat_id, batiment)
       DO UPDATE SET nb_logements_total = EXCLUDED.nb_logements_total
       RETURNING *`,
      [constatId, batiment, valeur]
    );

    await client.query('COMMIT');
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, message: err.message });
  } finally {
    client.release();
  }
});

module.exports = router;