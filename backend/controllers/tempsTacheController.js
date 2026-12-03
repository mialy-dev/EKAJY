const {
  getCoefficients,
  getNombreOuvriersProjet,
  getZonesParProjet,
} = require('../models/rendementModel');

// Normalise pour comparaison : minuscules, accents supprimés, ponctuation/tirets/espaces uniformisés
function normaliser(str) {
  return (str || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // retire les accents
    .replace(/[^a-z0-9]+/g, ' ') // retire virgules, +, &, tirets, etc.
    .replace(/\s+/g, ' ')
    .trim();
}

// Version « collée » d'un nom : "surface_Drain" / "surfaceDrain" → "surfacedrain".
function compacter(str) {
  return normaliser(str).replace(/ /g, '');
}

// Parse un nombre qui peut arriver en format FR ("5,50", "1 200,5"), en string simple ("5.50")
// ou en number déjà natif. Renvoie NaN si la valeur est vide ou non numérique.
function parseNombreFR(valeur) {
  if (valeur === null || valeur === undefined || valeur === '') return NaN;
  if (typeof valeur === 'number') return valeur;
  if (typeof valeur === 'boolean') return NaN;
  const s = String(valeur).trim().replace(/\s/g, '').replace(',', '.');
  if (s === '') return NaN;
  return Number(s);
}

// ── Coefficients par défaut des accessoires ─────────────────────────────────
// Utilisés si mesure.coefficient n'est pas envoyé (ou est vide / nul) par le frontend.
// Source : tableau Excel fourni.
const COEFFICIENTS_MESURES_FALLBACK = {
  // Accessoires communs terrasses (lignes 1-5)
  releveEquerre:      5.5,  // ml × 5,50
  evacuation:         2.5,  // ml × 2,50
  jd:                15,    // ml × 15,00
  solinRivnet:       10,    // ml × 10,00
  regard:            10,    // u  × 10,00  (terrasses standard ; jardin = 6, voir ci-dessous)
  // Drain, filtre, terre (ligne 8) — les 3 sous-accessoires de « drain filtre terre »
  surfaceDrain:      10,    // m² × 10       « Surface drain et filtre au sol »
  surfaceDrainFiltre: 10,   // ml × H × 10   « Remontée drain et filtre »
  terreVegetale:     25,    // m² × H × 25   « Terre végétale »
  // SEL (lignes 9-13)
  faience:            4.5,  // ml × H × 4,50
  // Couvertine (ligne 15)
  mlCouvertine:      35,    // ml × 35
  // Protection lourde / dalle béton sur plot (ligne 14)
  protectionLourde:  25,    // m² × 25
};

// Coefficients qui dépendent de la TYPOLOGIE de la zone. Prioritaires sur tout le reste
// (coefficient envoyé par le front compris).
//   - test : reçoit le libellé canonique normalisé de la typologie
//   - coefficients : { cleAccessoire: coefficient }
const COEFFICIENTS_MESURES_PAR_TYPOLOGIE = [
  { test: (typoNorm) => typoNorm.includes('jardin'), coefficients: { regard: 6 } },
  // Local ECS & AEP : Relevé/Équerre à 3,50 au lieu du coefficient par défaut (5,50) —
  // c'est le seul accessoire compté pour cette typologie, la surface courante étant
  // portée par le coefficient de la typologie elle-même (4,50, cf. ALIAS_COEFFICIENT
  // et la table `rendement_coefficients`).
  { test: (typoNorm) => typoNorm.includes('ecs') || typoNorm.includes('aep'), coefficients: { releveEquerre: 3.5 } },
];

// Clés dont la valeur est multipliée par la hauteur de la zone
const CLES_AVEC_FACTEUR_HAUTEUR = new Set(['surfaceDrainFiltre', 'terreVegetale', 'faience']);

// Accessoires ajoutés automatiquement selon la typologie (libellé canonique normalisé), sauf
// s'ils sont déjà présents dans les mesures de la zone. Uniquement ceux calculables sans saisie
// supplémentaire : la terre végétale n'a besoin que de la surface de la zone et de sa hauteur.
const ACCESSOIRES_IMPLICITES_PAR_TYPOLOGIE = {
  'drain filtre terre': ['terreVegetale'],
};

// Clés dont le m² est TOUJOURS la surface de la zone (saisie sur la typologie) :
// l'utilisateur ne saisit que la hauteur. Terre végétale = (surface zone × hauteur) × 25.
const CLES_SURFACE_ZONE = new Set(['terreVegetale']);

// Variantes de noms de clés acceptées pour les mesures/accessoires (comparées « collées »,
// sans accents ni séparateurs : "Surface_Drain" → "surfacedrain").
const ALIAS_CLES_MESURES = {
  // Relevé / équerre
  releveequerre: 'releveEquerre',
  // Regard
  regard: 'regard',
  // Drain, filtre, terre — surface au sol
  surfacedrain: 'surfaceDrain',
  surfacedrainsol: 'surfaceDrain',
  surfacedrainfiltresol: 'surfaceDrain',
  surfacedrainetfiltreausol: 'surfaceDrain',
  drainfiltresol: 'surfaceDrain',
  drainetfiltreausol: 'surfaceDrain',
  // Drain, filtre, terre — remontée
  surfacedrainfiltre: 'surfaceDrainFiltre',
  remonteedrain: 'surfaceDrainFiltre',
  remonteedrainfiltre: 'surfaceDrainFiltre',
  remonteedrainetfiltre: 'surfaceDrainFiltre',
  remontee: 'surfaceDrainFiltre',
  // Drain, filtre, terre — terre végétale
  terrevegetale: 'terreVegetale',
  terre: 'terreVegetale',
  // Couvertine
  mlcouvertine: 'mlCouvertine',
  couvertine: 'mlCouvertine',
  // Protection lourde
  protectionlourde: 'protectionLourde',
};

// Renvoie la clé canonique (celle des tables de coefficients) pour une clé reçue du front.
function resoudreCleMesure(cle) {
  const c = compacter(cle);
  if (ALIAS_CLES_MESURES[c]) return ALIAS_CLES_MESURES[c];
  if (c.includes('couvertine')) return 'mlCouvertine';
  if (c.includes('vegetale')) return 'terreVegetale';
  if (c.includes('remontee')) return 'surfaceDrainFiltre';
  if (c.includes('drain') && c.includes('sol')) return 'surfaceDrain';
  return cle; // clé déjà canonique (jd, evacuation, solinRivnet, faience…) ou inconnue
}

function aFallback(cleCanonique) {
  return Object.prototype.hasOwnProperty.call(COEFFICIENTS_MESURES_FALLBACK, cleCanonique);
}

function coefficientImposeParTypologie(typoNorm, cleCanonique) {
  for (const regle of COEFFICIENTS_MESURES_PAR_TYPOLOGIE) {
    if (regle.test(typoNorm) && Object.prototype.hasOwnProperty.call(regle.coefficients, cleCanonique)) {
      return regle.coefficients[cleCanonique];
    }
  }
  return null;
}

// Première valeur strictement positive parmi les candidats (formats FR acceptés), sinon null.
function premiereHauteurValide(...candidats) {
  for (const c of candidats) {
    const n = parseNombreFR(c);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

// Clés qui ne sont pas des accessoires (traitées à part)
const CLES_NON_ACCESSOIRES = new Set(['surfacecourante', 'hauteur']);
// Un objet qui contient une de ces propriétés est une mesure « feuille » ;
// sinon c'est un groupe (ex. drainFiltreTerre: { surfaceDrain: {...}, terreVegetale: {...} })
// dont on descend lire les sous-accessoires.
const MARQUEURS_FEUILLE = ['value', 'valeur', 'unite', 'coefficient'];

// Aplatit `mesures` en une liste de { cle, mesure }, en descendant dans les groupes.
function aplatirMesures(objet, sortie = [], profondeur = 0) {
  if (!objet || typeof objet !== 'object' || profondeur > 3) return sortie;
  for (const [cle, mesure] of Object.entries(objet)) {
    if (mesure === null || mesure === undefined) continue;
    if (CLES_NON_ACCESSOIRES.has(compacter(cle))) continue;

    const estObjet = typeof mesure === 'object' && !Array.isArray(mesure);
    const aEnfantsObjets = estObjet && Object.values(mesure).some(v => v && typeof v === 'object');
    // Feuille = valeur brute, ou objet portant value/valeur/unite/coefficient,
    // ou objet ne portant qu'une hauteur (ex. terreVegetale: { hauteur: 0.3 }).
    const estFeuille = !estObjet
      || MARQUEURS_FEUILLE.some(m => m in mesure)
      || ('hauteur' in mesure && !aEnfantsObjets);
    if (estFeuille) sortie.push({ cle, mesure });
    else aplatirMesures(mesure, sortie, profondeur + 1);
  }
  return sortie;
}

// Calcule la contribution d'un accessoire. Renvoie { detail } si compté, { ignore } sinon.
function calculerAccessoire({ cle, mesure }, ctx) {
  const objet = typeof mesure === 'object' && !Array.isArray(mesure) ? mesure : null;
  const unite = objet ? objet.unite ?? null : null;
  const cleCanonique = resoudreCleMesure(cle);

  // ── Valeur ──
  const valeurBrute = objet ? (objet.value ?? objet.valeur) : mesure;
  let value = parseNombreFR(valeurBrute);
  let sourceValeur = 'saisie';
  if (CLES_SURFACE_ZONE.has(cleCanonique)) {
    // Valeur explicitement à 0 = accessoire désactivé. Sinon, la quantité est la surface de la zone.
    if (Number.isFinite(value) && value <= 0) {
      return { ignore: { cle, cleCanonique, raison: 'valeur à 0 (accessoire désactivé)' } };
    }
    value = Number(ctx.surface);
    sourceValeur = 'surface de la zone';
  } else if (!Number.isFinite(value)) {
    if (unite === 'm²') { value = Number(ctx.surface); sourceValeur = 'surface de la zone'; }
    else if (unite === 'ml') { value = Number(ctx.perimetre); sourceValeur = 'périmètre de la zone'; }
  }
  if (!Number.isFinite(value)) {
    return { ignore: { cle, cleCanonique, raison: 'valeur absente ou non numérique' } };
  }

  // ── Coefficient : typologie > coefficient envoyé par le front > défaut ──
  let coeff = null;
  let sourceCoeff = null;

  const impose = coefficientImposeParTypologie(ctx.typoNorm, cleCanonique);
  if (impose !== null) {
    coeff = impose;
    sourceCoeff = 'typologie';
  } else {
    // null, '' ou 0 envoyés par le front = « pas de coefficient » → on retombe sur le défaut
    const envoye = objet ? parseNombreFR(objet.coefficient) : NaN;
    if (Number.isFinite(envoye) && envoye > 0) {
      coeff = envoye;
      sourceCoeff = 'front';
    } else if (aFallback(cleCanonique)) {
      coeff = COEFFICIENTS_MESURES_FALLBACK[cleCanonique];
      sourceCoeff = 'defaut';
    }
  }
  if (coeff === null) {
    return { ignore: { cle, cleCanonique, raison: 'aucun coefficient connu pour cette clé (ni envoyé, ni par défaut)' } };
  }

  const avecHauteur = CLES_AVEC_FACTEUR_HAUTEUR.has(cleCanonique);

  // Hauteur propre à chaque accessoire (terre végétale, remontée, faïence…), par priorité :
  // 1. saisie dans la page Temps de tâche, 2. hauteur portée par l'accessoire lui-même,
  // 3. hauteur générale de la zone (ou 1 m par défaut).
  let facteurHauteur = 1;
  let sourceHauteur = null;
  if (avecHauteur) {
    const saisie = premiereHauteurValide(ctx.surchargesParCle[cleCanonique]);
    const propre = objet ? premiereHauteurValide(objet.hauteur?.value, objet.hauteur) : null;
    if (saisie !== null) { facteurHauteur = saisie; sourceHauteur = 'saisie page'; }
    else if (propre !== null) { facteurHauteur = propre; sourceHauteur = 'accessoire'; }
    else { facteurHauteur = ctx.hauteur; sourceHauteur = ctx.sourceHauteurZone; }
  }
  const montant = value * coeff * facteurHauteur;

  return {
    detail: {
      cle,
      cleCanonique,
      valeur: value,
      unite,
      sourceValeur,
      coefficient: coeff,
      sourceCoefficient: sourceCoeff,
      avecHauteur,
      facteurHauteur,
      sourceHauteur,
      montant: Number(montant.toFixed(4)),
    },
  };
}

const ALIAS_COEFFICIENT = {
  // ── Terrasses accessibles ──────────────────────────────────────────────────
  'toiture terrasse accessible':                    'terrasse accessible isolee',
  'toiture terrasse accessible isolee':             'terrasse accessible isolee',
  'terrasse accessible':                            'terrasse accessible isolee',
  'terrasse accessible isolee sous dalle sur plot': 'terrasse accessible isolee sous dalle sur plot',
  'terrasse accessible non isolee':                 'terrasse accessible non isolee',
  'terrasse acc non isolee rdc':                    'terrasse acc non isolee rdc',
  'terrasse accessible non isolee rdc':             'terrasse acc non isolee rdc',

  // ── Terrasses inaccessibles ────────────────────────────────────────────────
  'toiture terrasse inaccessible':                  'terrasse inaccessible',
  'toiture terrasse inaccessible non isolee':       'terrasse inaccessible',
  'toiture terrasse inaccessible isolee':           'terrasse inaccessible',
  'terrasse inaccessible':                          'terrasse inaccessible',
  'terrasse inaccessible isolee':                   'terrasse inaccessible',
  'terrasse inaccessible non isolee':               'terrasse inaccessible',
  // libellé générique sans précision → inaccessible par défaut
  'toiture':                                        'terrasse inaccessible',

  // ── Terrasses multifonction / RVT ──────────────────────────────────────────
  'terrasse multifonction non isolee':              'terrasse multifonction non isolee',
  'terrasse multifonction non isolee rdc':          'terrasse multifonction non isolee rdc',
  'terrasse non isolee sous rvt':                   'terrasse non isolee sous rvt',

  // ── Terrasse jardin ────────────────────────────────────────────────────────
  'terrasse jardin':                                'terrasse jardin',
  'terrasses et jardin':                            'terrasses et jardin',
  'jardin':                                         'terrasse jardin',
  // "Terrasse végétalisée" (nouveau libellé, cf. ZONE_SUGGESTIONS côté frontend) :
  // mêmes coefficients que "Terrasse jardin". Ne pas confondre avec l'ancien
  // libellé "Étanchéité végétalisée" ci-dessous, conservé séparément.
  'terrasse vegetalisee':                           'terrasse jardin',

  // ── SEL Salle de bains (toutes variantes) ─────────────────────────────────
  'salle de bains':                                 'sel sdb',
  'sel sdb':                                        'sel sdb',
  'sel salle de bains':                             'sel sdb',
  'sel interieur':                                  'sel sdb',
  'sel int':                                        'sel sdb',
  'sel int pene':                                   'sel int pene',   // SEL INT + PÉNÉ → libellé propre
  'sel interieur avec penetration':                 'sel int pene',
  'sel interieur penetration':                      'sel int pene',
  'interieur avec penetration':                     'sel int pene',
  'interieur penetration':                          'sel int pene',
  'salle de bains avec penetration':                'sel int pene',
  'sdb avec penetration':                           'sel int pene',
  'sdb penetration':                                'sel int pene',

  // ── SEL Coursives ──────────────────────────────────────────────────────────
  'sel coursive':                                   'sel coursives',
  'coursive':                                       'sel coursives',
  'coursives':                                      'sel coursives',

  // ── SEL Varangues ──────────────────────────────────────────────────────────
  'sel varangue':                                   'sel varangues',
  'varangue':                                       'sel varangues',
  'varangues':                                      'sel varangues',

  // ── SEL Extérieur / Casquette ──────────────────────────────────────────────
  'sel ext':                                        'sel ext',
  'sel exterieur':                                  'sel ext',
  'sel casquette':                                  'sel casquette',
  'sel non circulable casquette':                   'sel casquette',
  'casquette':                                      'sel casquette',

  // ── Équerre (ligne 12 Excel) ──────────────────────────────────────────────
  'equerre':                                        'equerre',
  'sel equerre':                                    'equerre',

  // ── Protection lourde / dalle béton ──────────────────────────────────────
  'protection lourde':                              'protection lourde dalle beton sur plot',
  'dalle beton sur plot':                           'protection lourde dalle beton sur plot',
  'protection lourde dalle beton sur plot':         'protection lourde dalle beton sur plot',

  // ── SEL circulable / non circulable ───────────────────────────────────────
  'sel circulable':                                 'etancheite circulable',
  'etancheite circulable':                          'etancheite circulable',
  'sel non circulable':                             'etancheite non circulable',
  'etancheite non circulable':                      'etancheite non circulable',
  'etancheite vegetalisee':                         'etancheite non circulable',

  // ── Local ECS / AEP ───────────────────────────────────────────────────────
  'local ecs aep':                                  'local ecs aep',
  'local ecs':                                      'local ecs aep',
  'local aep':                                      'local ecs aep',
  'local technique':                                'local ecs aep',

  // ── Drain / filtre / terre ────────────────────────────────────────────────
  'drain filtre terre':                             'drain filtre terre',
  'drain filtre terre vegetale':                    'drain filtre terre',
  'drain filtre et terre':                          'drain filtre terre',
  'drain filtre et terre vegetale':                 'drain filtre terre',
  'drain et filtre terre vegetale':                 'drain filtre terre',
  'drain et filtre':                                'drain filtre terre',
  'drain filtre':                                   'drain filtre terre',

  // ── Pénétration ───────────────────────────────────────────────────────────
  'penetration':                                    'penetration',
  'pene':                                           'penetration',

  // ── Couvertine ────────────────────────────────────────────────────────────
  'couvertine':                                     'couvertine',
  'ml couvertine':                                  'couvertine',
};

async function calculerTempsTache(req, res) {
  try {
    const { projet_id } = req.params;
    let hauteurs = {};
    try { hauteurs = JSON.parse(req.query.hauteurs || '{}'); } catch { hauteurs = {}; }
    if (!hauteurs || typeof hauteurs !== 'object') hauteurs = {};
    // Format attendu : { [zone_id]: { terreVegetale: "0.3", surfaceDrainFiltre: "0.5", faience: "1", zone: "1" } }
    // (l'ancien format { [zone_id]: "1" } reste accepté et vaut « hauteur de la zone »).

    if (!projet_id) {
      return res.status(400).json({ error: 'projet_id manquant.' });
    }

    const nombreOuvriers = (await getNombreOuvriersProjet(projet_id)) || 2;

    const zones = await getZonesParProjet(projet_id);
    if (zones.length === 0) {
      return res.json({
        data: { projet_id, nombreOuvriers, totalJours: 0, resultats: [], erreurs: [], avertissements: [] },
      });
    }

    const coefficients = await getCoefficients();
    const coefficientsNormalises = Object.fromEntries(
      coefficients.map(coefficient => [normaliser(coefficient.libelle), coefficient])
    );

    const resultats = [];
    const erreurs = [];
    // Accessoires présents dans les mesures mais NON comptés (clé inconnue, valeur vide…).
    const avertissements = [];

    for (const zone of zones) {
      const { id: zone_id, typologie, surface } = zone;

      if (surface == null) {
        erreurs.push({ zone_id, typologie, message: 'Surface non renseignée pour cette zone.' });
        continue;
      }

      const typologieNorm = normaliser(typologie);
      const coefficient = coefficientsNormalises[typologieNorm]
        || coefficientsNormalises[ALIAS_COEFFICIENT[typologieNorm]];

      if (!coefficient) {
        erreurs.push({ zone_id, typologie, message: `Aucun coefficient trouvé pour "${typologie}".` });
        continue;
      }

      let mesures = zone.mesures || {};
      if (typeof mesures === 'string') {
        try { mesures = JSON.parse(mesures); } catch { mesures = {}; }
      }
      if (!mesures || typeof mesures !== 'object') mesures = {};

      // Hauteur générale de la zone (sert de valeur par défaut aux accessoires qui n'ont pas la leur)
      const surchargesZone = hauteurs[zone_id];
      const surchargesParCle = surchargesZone && typeof surchargesZone === 'object' ? surchargesZone : {};
      const surchargeGlobale = surchargesZone && typeof surchargesZone === 'object' ? surchargesZone.zone : surchargesZone;
      const hauteurZoneSaisie = premiereHauteurValide(surchargeGlobale, mesures.hauteur?.value, mesures.hauteur);
      const hauteur = hauteurZoneSaisie ?? 1;
      const sourceHauteurZone = hauteurZoneSaisie !== null ? 'hauteur de la zone' : 'défaut (1 m)';

      const valeur = Number(surface);

      // Contexte de calcul des accessoires
      const typoCanoniqueNorm = normaliser(coefficient.libelle);
      const ctx = {
        surface: valeur,
        perimetre: zone.perimetre,
        hauteur,
        sourceHauteurZone,
        surchargesParCle,
        typoNorm: typoCanoniqueNorm,
      };

      const accessoires = [];
      const accessoiresIgnores = [];
      const entrees = aplatirMesures(mesures);

      // Accessoires qui vont automatiquement avec la typologie (ex. terre végétale pour « drain filtre terre »)
      const clesPresentes = new Set(entrees.map(e => resoudreCleMesure(e.cle)));
      const implicites = (ACCESSOIRES_IMPLICITES_PAR_TYPOLOGIE[typoCanoniqueNorm] || [])
        .filter(cle => !clesPresentes.has(cle))
        .map(cle => ({ cle, mesure: { unite: 'm²' }, implicite: true }));

      [...entrees, ...implicites].forEach(entree => {
        const { detail, ignore } = calculerAccessoire(entree, ctx);
        if (detail) accessoires.push(entree.implicite ? { ...detail, implicite: true } : detail);
        else if (ignore) {
          accessoiresIgnores.push(ignore);
          avertissements.push({
            zone_id,
            typologie,
            cle: ignore.cle,
            message: `Accessoire "${ignore.cle}" non compté : ${ignore.raison}.`,
          });
          console.warn(`[temps-tache] zone ${zone_id} (${typologie}) — accessoire "${ignore.cle}" ignoré : ${ignore.raison}`);
        }
      });

      const montantSurfaceCourante = valeur * coefficient.coefficient;
      const montantAccessoires = accessoires.reduce((sum, a) => sum + a.montant, 0);
      const montant = montantSurfaceCourante + montantAccessoires;
      const heure = montant / 22;
      const heureEquipe = heure / coefficient.coefficientEquipe;
      const jourEquipe = heureEquipe / 8;

      resultats.push({
        zone_id,
        typologie,
        typologieCanonique: coefficient.libelle,
        batiment: zone.batiment || null,
        surface: valeur,
        unite: coefficient.unite,
        coefficient: coefficient.coefficient,
        coefficientEquipe: coefficient.coefficientEquipe,
        hauteurRequise: coefficient.hauteurRequise,
        // true si la zone a au moins un accessoire multiplié par la hauteur
        necessiteHauteur: Boolean(coefficient.hauteurRequise) || accessoires.some(a => a.avecHauteur),
        hauteur,
        mesures,
        montantSurfaceCourante: Number(montantSurfaceCourante.toFixed(4)),
        montantAccessoires: Number(montantAccessoires.toFixed(4)),
        accessoires,
        accessoiresIgnores,
        montant: Number(montant.toFixed(4)),
        heure: Number(heure.toFixed(4)),
        heureEquipe: Number(heureEquipe.toFixed(4)),
        jourEquipe: Number(jourEquipe.toFixed(4)),
        nombreOuvriers,
        tempsJours: Number(jourEquipe.toFixed(4)),
      });
    }

    const totalMontant = resultats.reduce((sum, r) => sum + r.montant, 0);
    const totalHeure = resultats.reduce((sum, r) => sum + r.heure, 0);
    const totalHeureEquipe = resultats.reduce((sum, r) => sum + r.heureEquipe, 0);
    const totalJourEquipe = Math.max(1, resultats.reduce((sum, r) => sum + r.jourEquipe, 0));

    return res.json({
      data: {
        projet_id,
        nombreOuvriers,
        totalMontant: Number(totalMontant.toFixed(2)),
        totalHeure: Number(totalHeure.toFixed(2)),
        totalHeureEquipe: Number(totalHeureEquipe.toFixed(2)),
        totalJourEquipe: Number(totalJourEquipe.toFixed(2)),
        totalJours: Number(totalJourEquipe.toFixed(2)),
        resultats,
        erreurs,
        avertissements,
      },
    });
  } catch (err) {
    console.error('Erreur calcul temps-tache:', err);
    return res.status(500).json({ error: 'Erreur serveur lors du calcul du temps de tâche.' });
  }
}

module.exports = { calculerTempsTache };