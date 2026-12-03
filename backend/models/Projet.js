const pool = require('../config/database');
const { getCroppedImage, getCropData } = require('../helpers/imageHelper');

const PLAN_FIELDS = `
  projet_id, page_number, batiment, niveau, type, designation,
  plan_situation, crop_data, cropped_image, fichier_pdf, nom, fichier, render_scale,
  pdf_width_pt, pdf_height_pt, thumbnail
`;

function buildPlanValues(projetId, plan) {
  const niveauPlan = plan.niveau || 'Non spécifié';
  const nomPlan = plan.designation || plan.originalDesignation || `Plan page ${plan.pageNumber || plan.page_number}`;
  const fichierPlan = plan.originalDesignation || plan.fichier_pdf || plan.fichier || `plan-${plan.pageNumber || plan.page_number}`;
  return [
    projetId,
    plan.pageNumber || plan.page_number,
    plan.batiment,
    niveauPlan,
    plan.type,
    nomPlan,
    plan.planSituation || plan.plan_situation,
    getCropData(plan),
    getCroppedImage(plan),
    fichierPlan,
    nomPlan,
    fichierPlan,
    plan.render_scale || plan.renderScale || null,
    plan.pdfWidthPt  || plan.pdf_width_pt  || null,
    plan.pdfHeightPt || plan.pdf_height_pt || null,
    plan.thumbnail   || null,
  ];
}

// ── Synchronisation zones "projet" (dessinées dans Locaux et plans) ──────
// Ces zones sont saisies via PlanSituationEditor et stockées en JSON dans
// plans.plan_situation : [{ id, numero, nom, surface, x, y, width, height, points }, ...]
//
// On les reproduit dans la table `zones` (la même que celle utilisée quand
// on crée une zone DANS un constat), pour qu'elles comptent immédiatement
// dans les totaux/plafonds par bâtiment, sans attendre qu'un utilisateur
// les "remarque" manuellement dans un constat.
//
// Stratégie : upsert par (plan_id, numero). On ne supprime jamais une ligne
// de `zones` ici, pour ne pas risquer d'effacer une zone créée depuis un
// constat (annotations liées, etc.) — seules les zones absentes du JSON
// project et déjà présentes ne sont pas touchées.
async function synchroniserZonesDepuisSituation(client, planId, planSituationRaw) {
  if (!planSituationRaw) return;

  let zonesSituation;
  try {
    zonesSituation = typeof planSituationRaw === 'string'
      ? JSON.parse(planSituationRaw)
      : planSituationRaw;
  } catch {
    return;
  }
  if (!Array.isArray(zonesSituation) || zonesSituation.length === 0) return;

  for (const z of zonesSituation) {
    const numero = String(z.numero ?? '').trim();
    if (!numero) continue;

    const typologie = (z.nom && String(z.nom).trim()) || `Zone ${numero}`;
    const points   = z.points    ? JSON.stringify(z.points) : null;
    const x         = z.x         ?? null;
    const y         = z.y         ?? null;
    const width     = z.width     ?? null;
    const height    = z.height    ?? null;
    const surface   = z.surface   ?? null;
    const perimetre = z.perimetre ?? null;
    const mesures   = z.mesures   ? JSON.stringify(z.mesures) : null;

    const existant = await client.query(
      'SELECT id FROM zones WHERE plan_id = $1 AND numero = $2',
      [planId, numero]
    );

    if (existant.rows.length > 0) {
      await client.query(
        `UPDATE zones SET typologie = $1, x = $2, y = $3, width = $4, height = $5, points = $6, surface = $7, perimetre = $8, mesures = $9
         WHERE id = $10`,
        [typologie, x, y, width, height, points, surface, perimetre, mesures, existant.rows[0].id]
      );
    } else {
      await client.query(
        `INSERT INTO zones (plan_id, numero, numero_lot, typologie, x, y, width, height, points, surface, perimetre, mesures)
         VALUES ($1, $2, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [planId, numero, typologie, x, y, width, height, points, surface, perimetre, mesures]
      );
    }
  }
}

// Mise à jour d'un plan existant : ne touche à cropped_image que si une
// nouvelle image est fournie (plan._imageModifiee ou plan sans id en base).
async function mettreAJourPlan(client, planId, plan) {
  const niveauPlan = plan.niveau || 'Non spécifié';
  const nomPlan = plan.designation || plan.originalDesignation || '';
  const hasNewImage = 'cropped_image' in plan;
  const planSituation = plan.planSituation || plan.plan_situation;
  const renderScale  = plan.render_scale  || plan.renderScale  || null;
  const pdfWidthPt   = plan.pdfWidthPt   || plan.pdf_width_pt  || null;
  const pdfHeightPt  = plan.pdfHeightPt  || plan.pdf_height_pt || null;
  const thumbnail = plan.thumbnail || null;
  if (hasNewImage) {
    await client.query(
      `UPDATE plans SET batiment=$1, niveau=$2, type=$3, designation=$4,
       plan_situation=$5, crop_data=$6, cropped_image=$7, nom=$8, render_scale=$9,
       pdf_width_pt=COALESCE($10, pdf_width_pt), pdf_height_pt=COALESCE($11, pdf_height_pt),
       thumbnail=COALESCE($12, thumbnail)
       WHERE id=$13`,
      [
        plan.batiment, niveauPlan, plan.type, nomPlan,
        planSituation,
        getCropData(plan), getCroppedImage(plan), nomPlan, renderScale,
        pdfWidthPt, pdfHeightPt, thumbnail, planId,
      ]
    );
  } else {
    await client.query(
      `UPDATE plans SET batiment=$1, niveau=$2, type=$3, designation=$4,
       plan_situation=$5, crop_data=$6, nom=$7, render_scale=COALESCE($8, render_scale),
       pdf_width_pt=COALESCE($9, pdf_width_pt), pdf_height_pt=COALESCE($10, pdf_height_pt)
       WHERE id=$11`,
      [
        plan.batiment, niveauPlan, plan.type, nomPlan,
        planSituation,
        getCropData(plan), nomPlan, renderScale,
        pdfWidthPt, pdfHeightPt, planId,
      ]
    );
  }
  await synchroniserZonesDepuisSituation(client, planId, planSituation);
}

const ProjetModel = {
  async creer(client, data, entreprise_id) {
    const {
      nom, adresse, ville, codePostal, telephone, email,
      nature, phase, surface, nombre_ouvriers,
      dateDebut, dateFin, maitreDoeuvre, maitreDOuvrage, logoMaitreDOuvrage, entreprise, description, statut, lots
    } = data;

    const reference = `PROJ-${Date.now()}`;
    const result = await client.query(
      // rajouter "nombre_ouvriers"
      `INSERT INTO projets (
        nom, reference, adresse, ville, code_postal, telephone, email,
        nature, phase, surface, nombre_ouvriers,
        date_debut, date_fin, maitre_doeuvre, maitre_douvrage, logo_maitre_douvrage, entreprise, description, statut, entreprise_id, lots
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21) RETURNING *`,
      [
        nom, reference, adresse, ville, codePostal, telephone, email,
        nature || 'Construction', phase || 'Réception de supports',
        surface, nombre_ouvriers,
        dateDebut, dateFin, maitreDoeuvre, maitreDOuvrage, logoMaitreDOuvrage, entreprise, description, statut || 'remarques_localisation', entreprise_id,
        JSON.stringify(lots || [])
      ]
    );
    return result.rows[0];
  },

  async insererIntervenants(client, projetId, intervenants, projetNom = '') {
    const inseres = [];
    const emailService = require('../services/emailService');
    for (const i of intervenants) {
      if (i.nom || i.email || i.numero) {
        let utilisateurId = null;
        let compteExiste  = false;
        if (i.email) {
          const u = await client.query(
            'SELECT id, compte_actif FROM utilisateurs WHERE LOWER(email) = LOWER($1)', [i.email]
          );
          if (u.rows.length) {
            utilisateurId = u.rows[0].id;
            compteExiste  = true;
          }
        }
        const r = await client.query(
          'INSERT INTO intervenants (projet_id, nom, email, numero, utilisateur_id) VALUES ($1,$2,$3,$4,$5) RETURNING *',
          [projetId, i.nom || i.email || 'Intervenant', i.email, i.numero, utilisateurId]
        );
        inseres.push(r.rows[0]);

        if (i.email) {
          if (compteExiste) {
            // Notification en base + email assignation
            await client.query(
              'INSERT INTO notifications (utilisateur_id, type, message, projet_id) VALUES ($1,$2,$3,$4)',
              [utilisateurId, 'projet_assigne', `Vous avez été assigné au projet : ${projetNom}`, projetId]
            );
            emailService.sendProjetAssigne({ to: i.email, nom: i.nom || i.email, projetNom }).catch(() => {});
          } else {
            // Pas de compte : email simple d'assignation sans invitation
            emailService.sendProjetAssigne({ to: i.email, nom: i.nom || i.email, projetNom }).catch(() => {});
          }
        }
      }
    }
    return inseres;
  },

  async insererPlans(client, projetId, plans) {
    const inseres = [];
    for (const plan of plans) {
      const r = await client.query(
        `INSERT INTO plans (${PLAN_FIELDS}) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
        buildPlanValues(projetId, plan)
      );
      const planInsere = r.rows[0];
      inseres.push(planInsere);
      await synchroniserZonesDepuisSituation(client, planInsere.id, planInsere.plan_situation);
    }
    return inseres;
  },

  // Synchronise les plans lors d'une mise à jour de projet :
  // - plans avec id numérique existant → UPDATE (sans toucher à l'image si non fournie)
  // - plans sans id (nouveaux) → INSERT
  // - plans en base absents de la liste → DELETE
  async synchroniserPlans(client, projetId, plans) {
    const idsEnvoyes = plans.filter(p => p.id && Number.isInteger(Number(p.id))).map(p => Number(p.id));

    // Supprimer les plans retirés
    const existants = await client.query('SELECT id FROM plans WHERE projet_id = $1', [projetId]);
    for (const row of existants.rows) {
      if (!idsEnvoyes.includes(row.id)) {
        await client.query('DELETE FROM plans WHERE id = $1', [row.id]);
      }
    }

    const result = [];
    for (const plan of plans) {
      const idNum = plan.id && Number.isInteger(Number(plan.id)) ? Number(plan.id) : null;
      if (idNum) {
        await mettreAJourPlan(client, idNum, plan);
        const r = await client.query('SELECT * FROM plans WHERE id = $1', [idNum]);
        result.push(r.rows[0]);
      } else {
        const r = await client.query(
          `INSERT INTO plans (${PLAN_FIELDS}) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
          buildPlanValues(projetId, plan)
        );
        const planInsere = r.rows[0];
        result.push(planInsere);
        await synchroniserZonesDepuisSituation(client, planInsere.id, planInsere.plan_situation);
      }
    }
    return result;
  },

  async obtenirTous(entreprise_id) {
    const result = await pool.query(`
      SELECT p.*,
        COALESCE(STRING_AGG(DISTINCT pl.batiment, ', ') FILTER (WHERE pl.batiment IS NOT NULL AND pl.batiment <> ''), '') AS batiments
      FROM projets p
      LEFT JOIN plans pl ON pl.projet_id = p.id
      WHERE p.entreprise_id = $1
      GROUP BY p.id
      ORDER BY p.created_at DESC
    `, [entreprise_id]);
    return result.rows;
  },

  // SÉCURITÉ : entreprise_id est désormais obligatoire pour empêcher
  // qu'un utilisateur authentifié accède au projet d'une autre entreprise
  // en devinant/énumérant un id (IDOR).
  async obtenirParId(client, id, entreprise_id) {
    const projetResult = await client.query(
      'SELECT * FROM projets WHERE id = $1 AND entreprise_id = $2',
      [id, entreprise_id]
    );
    if (projetResult.rows.length === 0) return null;

    const [intervenantsResult, plansResult] = await Promise.all([
      client.query('SELECT * FROM intervenants WHERE projet_id = $1', [id]),
      client.query('SELECT * FROM plans WHERE projet_id = $1 ORDER BY page_number', [id])
    ]);

    return {
      ...projetResult.rows[0],
      intervenants: intervenantsResult.rows,
      plans: plansResult.rows.map(plan => {
        const imgHQ = plan.cropped_image
          ? (plan.cropped_image.startsWith('data:') ? plan.cropped_image : `data:image/png;base64,${plan.cropped_image}`)
          : null;
        const thumb = plan.thumbnail
          ? (plan.thumbnail.startsWith('data:') ? plan.thumbnail : `data:image/jpeg;base64,${plan.thumbnail}`)
          : imgHQ;
        return {
          ...plan,
          pageNumber:    plan.page_number,
          crop:          plan.crop_data ? JSON.parse(plan.crop_data) : null,
          croppedImage:  imgHQ,
          fullPageImage: imgHQ,
          thumbnail:     thumb,
          planSituation: plan.plan_situation || null,
          renderScale:   plan.render_scale  ? Number(plan.render_scale)  : null,
          pdfWidthPt:    plan.pdf_width_pt   ? Number(plan.pdf_width_pt)  : null,
          pdfHeightPt:   plan.pdf_height_pt  ? Number(plan.pdf_height_pt) : null,
        };
      })
    };
  },

  // SÉCURITÉ : entreprise_id est désormais obligatoire dans la clause WHERE
  // pour empêcher la modification d'un projet appartenant à une autre entreprise.
  async mettreAJour(client, id, data, entreprise_id) {
    const {
      nom, adresse, ville, codePostal, telephone, email,
      nature, phase, surface, nombre_ouvriers,
      dateDebut, dateFin, maitreDoeuvre, maitreDOuvrage, logoMaitreDOuvrage, entreprise, description, statut, lots
    } = data;

    const result = await client.query(
      `UPDATE projets SET
       nom=$1, adresse=$2, ville=$3, code_postal=$4, telephone=$5, email=$6,
       nature=$7, phase=$8, surface=$9, nombre_ouvriers=$10,
      date_debut=$11, date_fin=$12, maitre_doeuvre=$13, maitre_douvrage=$14, logo_maitre_douvrage=$15,
      entreprise=$16, description=$17, statut=$18, lots=$19, updated_at=CURRENT_TIMESTAMP
      WHERE id=$20 AND entreprise_id=$21 RETURNING *`,
      [nom, adresse, ville, codePostal, telephone, email, nature, phase,
       surface, nombre_ouvriers, dateDebut, dateFin,
      maitreDoeuvre, maitreDOuvrage, logoMaitreDOuvrage, entreprise, description, statut || 'remarques_localisation',
      JSON.stringify(lots || []), id, entreprise_id]
    );
    return result.rows[0] || null;
  },

  // SÉCURITÉ : entreprise_id est désormais obligatoire dans la clause WHERE
  // pour empêcher la suppression d'un projet appartenant à une autre entreprise.
  async supprimer(id, entreprise_id) {
    const result = await pool.query(
      'DELETE FROM projets WHERE id = $1 AND entreprise_id = $2 RETURNING *',
      [id, entreprise_id]
    );
    return result.rows[0] || null;
  },

  // Vérifie qu'un projet appartient bien à l'entreprise donnée, sans en
  // récupérer tout le contenu. Utile avant une opération annexe (ex: ajout
  // d'un plan) qui ne passe pas par mettreAJour/obtenirParId.
  async appartientAEntreprise(client, id, entreprise_id) {
    const result = await client.query(
      'SELECT 1 FROM projets WHERE id = $1 AND entreprise_id = $2',
      [id, entreprise_id]
    );
    return result.rows.length > 0;
  }
};

module.exports = ProjetModel;