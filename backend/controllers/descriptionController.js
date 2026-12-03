const pool = require('../config/database');

const VALID_STATUTS = ['NR', 'RAR', 'R'];

const TYPOLOGIE_CATEGORIE_MAP = {
  'Toiture-terrasse accessible': 1,
  'Toiture-terrasse inaccessible': 1,
  'Terrasse (accessible / inaccessible)': 1,
  'Terrasse inaccessible': 1,
  'Terrasse accessible isolée': 1,
  'Terrasse accessible non isolée': 1,
  'Varangue': 1,
  'Coursive': 1,
  'Balcon': 1,
  'SEL coursive': 1,
  'SEL varangue': 1,
  'SEL balcon': 1,
  'SEL circulable': 1,
  'SEL non circulable (casquette)': 1,

  'Salle de bains': 2,
  'SEL': 2,

  'Terrasse-jardin': 3,
  'Étanchéité végétalisée': 3,
};

function normalizeStatut(statut) {
  return String(statut ?? '').trim().toUpperCase();
}

function getDescriptionId(item) {
  const rawId = item?.description_id ?? item?.id;
  const parsedId = Number(rawId);

  return Number.isFinite(parsedId) ? parsedId : null;
}

function getCategorieIdForTypologie(typologie) {
  if (!typologie || typeof typologie !== 'string') return 1;

  const clean = typologie.trim();
  if (TYPOLOGIE_CATEGORIE_MAP[clean]) {
    return TYPOLOGIE_CATEGORIE_MAP[clean];
  }

  const lower = clean.toLowerCase();

  if (/(enterr|jardin|végétal|vegetal)/.test(lower)) {
    return 3;
  }

  if (/(interieur|intérieur|bain|sdb|^sel$)/.test(lower)) {
    return 2;
  }

  if (/(exterieur|extérieur|toiture|varangue|coursive|balcon|casquette)/.test(lower)) {
    return 1;
  }

  return 1;
}

function calculerStatutGlobal(statuts) {
  if (!Array.isArray(statuts) || statuts.length === 0) return 'NR';

  const cleanStatuts = statuts.map(normalizeStatut);
  if (cleanStatuts.some(s => s === 'NR')) return 'NR';
  if (cleanStatuts.some(s => s === 'RAR')) return 'RAR';
  if (cleanStatuts.every(s => s === 'R')) return 'R';

  return 'NR';
}

async function updateStatutReceptionForAnnotation(client, annotationConstatId, statuts) {
  const nouveauStatutReception = calculerStatutGlobal(statuts);

  await (client || pool).query(
    `UPDATE annotations_constat
     SET statut_reception = $1, updated_at = NOW()
     WHERE id = $2`,
    [nouveauStatutReception, annotationConstatId]
  );

  return nouveauStatutReception;
}

async function getDescriptionsByCategorie(categorieId) {
  const { rows } = await pool.query(
    `SELECT d.id AS description_id, d.nom, cd.ordre
     FROM categorie_descriptions cd
     JOIN descriptions d ON d.id = cd.description_id
     WHERE cd.categorie_id = $1
     ORDER BY cd.ordre, d.id`,
    [categorieId]
  );

  return rows;
}

function normalizeDescriptionStatuts(list = []) {
  return list.map(item => {
    const rawStatut = normalizeStatut(item?.statut || 'NR');
    const descriptionId = getDescriptionId(item);

    return {
      description_id: descriptionId,
      statut: VALID_STATUTS.includes(rawStatut) ? rawStatut : 'NR',
      remarque: typeof item?.remarque === 'string' && item.remarque.trim()
        && VALID_STATUTS.includes(rawStatut) && rawStatut === 'RAR'
        ? item.remarque.trim()
        : null
    };
  });
}

exports.updateDescriptionStatut = async (req, res) => {
  try {
    const { id } = req.params;
    const { annotation_constat_id, statut } = req.body;

    if (!annotation_constat_id) {
      return res.status(400).json({
        success: false,
        message: "L'identifiant de l'annotation est requis pour mettre à jour le statut"
      });
    }

    if (!VALID_STATUTS.includes(statut)) {
      return res.status(400).json({ success: false, message: "Le statut doit être 'NR', 'RAR' ou 'R'" });
    }

    const updateRes = await pool.query(
      `UPDATE annotation_descriptions
       SET statut = $1, updated_at = NOW()
       WHERE description_id = $2 AND annotation_constat_id = $3
       RETURNING *`,
      [statut, id, annotation_constat_id]
    );

    if (updateRes.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Relation description/annotation introuvable pour ce statut'
      });
    }

    const globalRes = await pool.query(
      `SELECT statut
       FROM annotation_descriptions
       WHERE annotation_constat_id = $1`,
      [annotation_constat_id]
    );

    const nouveauStatutReception = await updateStatutReceptionForAnnotation(
      pool,
      Number(annotation_constat_id),
      globalRes.rows.map(row => row.statut)
    );

    return res.json({
      success: true,
      data: {
        annotation_constat_id: Number(annotation_constat_id),
        description_id: Number(id),
        statut,
        statut_reception: nouveauStatutReception,
        row: updateRes.rows[0]
      }
    });
  } catch (err) {
    console.error('Erreur updateDescriptionStatut:', err.message);
    return res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
};


exports.getDescriptionsPourAnnotation = async (req, res) => {
  try {
    const annoId = req.params.annoId || req.params.id;
    if (!annoId) {
      return res.status(400).json({ success: false, message: "L'identifiant de l'annotation est requis" });
    }

    const annoRes = await pool.query(
            `SELECT a.id, a.statut, a.statut_reception, a.zone_id, a.constat_plan_id, a.lot,
              a.descriptions_personnalisees,
              z.numero AS zone_numero, z.typologie AS zone_typologie,
              z.numero_lot AS zone_numero_lot
       FROM annotations_constat a
       LEFT JOIN zones z ON z.id = a.zone_id
       WHERE a.id = $1`,
      [annoId]
    );

    if (annoRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Annotation non trouvée' });
    }

    const annotation = annoRes.rows[0];
    const typologie = annotation.zone_typologie || annotation.lot || '';
    const categorieId = getCategorieIdForTypologie(typologie);
    const descriptionsDeCategorie = await getDescriptionsByCategorie(categorieId);

    const statutsMap = new Map();
    const savedRes = await pool.query(
      `SELECT description_id, statut, remarque
       FROM annotation_descriptions
       WHERE annotation_constat_id = $1`,
      [annoId]
    );

    savedRes.rows.forEach(row => statutsMap.set(Number(row.description_id), row));

    const grille = descriptionsDeCategorie.map(item => ({
      description_id: item.description_id,
      nom: item.nom,
      statut: statutsMap.get(Number(item.description_id))?.statut || 'NR',
      remarque: statutsMap.get(Number(item.description_id))?.remarque ?? null,
      selectionnee: !annotation.descriptions_personnalisees || statutsMap.has(Number(item.description_id))
    }));

    const statutGlobalCalcule = calculerStatutGlobal(grille.filter(g => g.selectionnee).map(g => g.statut));
    const statutReceptionFinal = annotation.statut_reception || statutGlobalCalcule;

    return res.json({
      success: true,
      data: {
        annotation_id: Number(annoId),
        zone_id: annotation.zone_id,
        zone_numero: annotation.zone_numero,
        typologie,
        categorie_id: categorieId,
        statut_reception: statutReceptionFinal,
        descriptions: grille
      }
    });
  } catch (err) {
    console.error('Erreur getDescriptionsPourAnnotation:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.sauvegarderDescriptionsAnnotation = async (req, res) => {
  const client = await pool.connect();

  try {
    const annoId = req.params.annoId || req.params.id;
    const { descriptions, nouvellesDescriptions = [] } = req.body;

    if (!annoId) {
      return res.status(400).json({ success: false, message: "Identifiant d'annotation requis" });
    }

    if (!Array.isArray(descriptions)) {
      return res.status(400).json({ success: false, message: 'Le tableau des descriptions sélectionnées est requis' });
    }
    if (!Array.isArray(nouvellesDescriptions)) {
      return res.status(400).json({ success: false, message: 'La liste des nouvelles descriptions est invalide' });
    }

    await client.query('BEGIN');

    const annoCheck = await client.query(
      `SELECT a.id, a.constat_plan_id, cp.constat_id, z.typologie, a.lot
       FROM annotations_constat a
       JOIN constat_plans cp ON cp.id = a.constat_plan_id
       LEFT JOIN zones z ON z.id = a.zone_id
       WHERE a.id = $1`,
      [annoId]
    );

    if (annoCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Annotation non trouvée' });
    }

    const annotation = annoCheck.rows[0];
    const categorieId = getCategorieIdForTypologie(annotation.typologie || annotation.lot || '');
    const descriptionsNormalisees = normalizeDescriptionStatuts(descriptions);

    for (const nouvelle of nouvellesDescriptions) {
      const nom = typeof nouvelle?.nom === 'string' ? nouvelle.nom.trim() : '';
      if (!nom || nom.length > 255) {
        await client.query('ROLLBACK');
        return res.status(400).json({ success: false, message: 'Chaque nouvelle description doit contenir entre 1 et 255 caractères' });
      }

      const descriptionRes = await client.query(
        `INSERT INTO descriptions (nom)
         VALUES ($1)
         ON CONFLICT (nom) DO UPDATE SET nom = EXCLUDED.nom
         RETURNING id`,
        [nom]
      );
      const descriptionId = Number(descriptionRes.rows[0].id);

      await client.query(
        `INSERT INTO categorie_descriptions (categorie_id, description_id, ordre)
         SELECT $1, $2, COALESCE(MAX(ordre), 0) + 1
         FROM categorie_descriptions
         WHERE categorie_id = $1
         ON CONFLICT (categorie_id, description_id) DO NOTHING`,
        [categorieId, descriptionId]
      );

      const rawStatut = normalizeStatut(nouvelle.statut || 'NR');
      descriptionsNormalisees.push({
        description_id: descriptionId,
        statut: VALID_STATUTS.includes(rawStatut) ? rawStatut : 'NR',
        remarque: rawStatut === 'RAR' && typeof nouvelle.remarque === 'string' && nouvelle.remarque.trim()
          ? nouvelle.remarque.trim()
          : null
      });
    }

    const descriptionsUniques = [...new Map(descriptionsNormalisees.map(item => [item.description_id, item])).values()];
    const ids = descriptionsUniques.map(d => d.description_id).filter(Boolean);

    if (ids.length !== descriptionsUniques.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'Chaque description doit avoir un identifiant valide' });
    }

    const allowedRes = await client.query(
      `SELECT description_id
       FROM categorie_descriptions
       WHERE categorie_id = $1 AND description_id = ANY($2::int[])`,
      [categorieId, ids]
    );

    if (allowedRes.rows.length !== ids.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'Une ou plusieurs descriptions ne correspondent pas à la catégorie de la zone' });
    }

    const nouveauStatutReception = calculerStatutGlobal(descriptionsUniques.map(d => d.statut));

    await client.query(
      `DELETE FROM annotation_descriptions
       WHERE annotation_constat_id = $1
         AND NOT (description_id = ANY($2::int[]))`,
      [annoId, ids]
    );

    for (const item of descriptionsUniques) {
      await client.query(
        `INSERT INTO annotation_descriptions (annotation_constat_id, description_id, statut, remarque, updated_at)
         VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (annotation_constat_id, description_id)
         DO UPDATE SET statut = EXCLUDED.statut, remarque = EXCLUDED.remarque, updated_at = NOW()`,
        [annoId, item.description_id, item.statut, item.remarque]
      );
    }

    const updateResult = await client.query(
      `UPDATE annotations_constat
        SET statut_reception = $1, descriptions_personnalisees = TRUE, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [nouveauStatutReception, annoId]
    );

    if (annotation.constat_id) {
      await client.query('UPDATE constats SET updated_at = NOW() WHERE id = $1', [annotation.constat_id]);
    }

    await client.query('COMMIT');

    return res.json({
      success: true,
      message: 'Grille de réception et statut mis à jour avec succès',
      data: {
        annotation_id: Number(annoId),
        statut_reception: nouveauStatutReception,
        descriptions: descriptionsUniques,
        annotation: updateResult.rows[0]
      }
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Erreur sauvegarderDescriptionsAnnotation:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  } finally {
    client.release();
  }
};

exports.getCategorieIdForTypologie = getCategorieIdForTypologie;
exports.calculerStatutGlobal = calculerStatutGlobal;
exports.TYPOLOGIE_CATEGORIE_MAP = TYPOLOGIE_CATEGORIE_MAP;
