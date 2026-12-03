// Source unique des typologies et de leurs mesures/accessoires, partagée entre
// ProjetFormPlans.jsx (zones de situation, plan projet) et ZoneLayer.jsx
// (zones de constat) — pour que les deux affichent exactement les mêmes
// typologies et calculent les accessoires de la même façon à partir de la
// géométrie (surface/périmètre) et de l'échelle du plan.

export const ZONE_SUGGESTIONS = [
  "Toiture-terrasse accessible",
  "Toiture-terrasse inaccessible",
  "Salle de bains",
  "Varangue",
  "Coursive",
  "SEL extérieur",
  "Terrasse-jardin",
  "Terrasse végétalisée",
  "Drain filtre terre",
  "Protection lourde (dalle béton sur plot)",
  "Local ECS & AEP",
  "Couvertine",
];

// Dans quel(s) type(s) de PV chaque typologie est proposée en suggestion
// (utilisé côté constat, cf. ZoneLayer.jsx / Home.jsx). N'a pas d'équivalent
// côté ProjetFormPlans (qui n'a pas de notion de PV).
export const PV_PAR_TYPOLOGIE = {
  "Toiture-terrasse accessible":                     ["PV de mise en eau"],
  "Toiture-terrasse inaccessible":                    ["PV de mise en eau"],
  "Salle de bains":                                   ["PV de mise en eau", "PV fumigène", "PV d'autocontrôle"],
  "Varangue":                                         ["PV fumigène"],
  "Coursive":                                         ["PV fumigène"],
  "SEL extérieur":                                    ["PV d'autocontrôle"],
  "Terrasse-jardin":                                  ["PV d'autocontrôle"],
  "Terrasse végétalisée":                             ["PV d'autocontrôle"],
  "Drain filtre terre":                               ["PV d'autocontrôle"],
  "Protection lourde (dalle béton sur plot)":         ["PV d'autocontrôle"],
  "Local ECS & AEP":                                  ["PV de mise en eau"],
  "Couvertine":                                       ["PV d'autocontrôle"],
};

// Format d'une mesure : [clé, libellé, unité, coefficient affiché, clé de l'accessoire parent?]
// Le 5ᵉ élément (facultatif) désigne une HAUTEUR rattachée à un accessoire : elle n'est pas
// enregistrée comme mesure à part, mais dans la propriété `hauteur` de l'accessoire parent
// (le calcul du temps de tâche la lit à cet endroit). Elle disparaît avec son parent.
//
// Sous-accessoires de « drain filtre terre » (Excel, ligne 8) :
//   - Surface drain et filtre au sol : m² × 10
//   - Remontée drain et filtre       : ml × hauteur remontée × 10
//   - Terre végétale                 : (m² × hauteur terre végétale) × 25
const MESURES_DRAIN_FILTRE_TERRE = [
  ['surfaceDrain', 'Surface drain et filtre au sol', 'm²', '10,00'],
  ['surfaceDrainFiltre', 'Remontée drain et filtre', 'ml', '10,00'],
  ['hauteurRemontee', 'Hauteur remontée', 'm', 'saisie manuelle', 'surfaceDrainFiltre'],
  ['terreVegetale', 'Terre végétale', 'm²', '25,00'],
  ['hauteurTerreVegetale', 'Hauteur terre végétale', 'm', 'saisie manuelle', 'terreVegetale'],
];

// Pour les terrasses jardin / étanchéité végétalisée : mêmes accessoires, sans la « surface drain
// et filtre au sol » (elle n'existait pas sur ces typologies, on ne change pas leurs totaux).
const MESURES_DRAIN_TERRE_SANS_SURFACE = MESURES_DRAIN_FILTRE_TERRE.filter(([cle]) => cle !== 'surfaceDrain');

export const MESURES_PAR_TYPOLOGIE = [
  // Terrasse jardin ET Terrasse végétalisée : mêmes accessoires (surface
  // courante coeff. 8,00, Relevé/Équerre coeff. 6,00, drain/filtre/terre
  // végétale…). Testé AVANT le pattern générique "terrasse" ci-dessous, sinon
  // il serait intercepté par lui puisque les deux libellés contiennent le mot
  // "terrasse" (bug corrigé).
  { match: /terrasse[\s-]?jardin|terrasse.*vegetalis/i, mesures: [
    ['surfaceCourante', 'Surface courante', 'm²', '8,00'],
    ['releveEquerre', 'Relevé / Équerre', 'ml', '6,00'],
    ['evacuation', 'Évacuation', 'u', '2,50'],
    ['jd', 'JD', 'ml', '15,00'],
    ['solinRivnet', 'Solin / Rivnet', 'ml', '10,00'],
    ['regard', 'Regard', 'u', '6,00'],
    ...MESURES_DRAIN_TERRE_SANS_SURFACE,
  ]},
  { match: /terrasse|toiture terrasse/i, mesures: [
    ['surfaceCourante', 'Surface courante', 'm²', '10,50'],
    ['releveEquerre', 'Relevé / Équerre', 'ml', '5,50'],
    ['evacuation', 'Évacuation', 'u', '2,50'],
    ['jd', 'JD', 'ml', '15,00'],
    ['solinRivnet', 'Solin / Rivnet', 'ml', '10,00'],
  ]},
  // Ancien libellé "Étanchéité végétalisée" (conservé pour les zones déjà
  // enregistrées sous ce nom, même s'il n'apparaît plus dans les suggestions).
  // Il ne contient pas "terrasse", donc n'est jamais intercepté par le pattern
  // jardin/végétalisée ci-dessus. Coefficient de surface courante propre à son
  // libellé en base (10,50, cf. ALIAS_COEFFICIENT côté backend), pas celui de
  // "Terrasse jardin" (8,00).
  { match: /vegetalis/i, mesures: [
    ['surfaceCourante', 'Surface courante', 'm²', '10,50'],
    ['releveEquerre', 'Relevé / Équerre', 'ml', '5,50'],
    ['evacuation', 'Évacuation', 'u', '2,50'],
    ['jd', 'JD', 'ml', '15,00'],
    ['solinRivnet', 'Solin / Rivnet', 'ml', '10,00'],
    ...MESURES_DRAIN_TERRE_SANS_SURFACE,
  ]},
  { match: /drain|filtre|terre/i, mesures: MESURES_DRAIN_FILTRE_TERRE },
  // Local ECS & AEP : surface courante × 4,50, et un seul accessoire —
  // Relevé/Équerre × 3,50 (coefficient propre à cette typologie, imposé côté
  // backend par COEFFICIENTS_MESURES_PAR_TYPOLOGIE, quelle que soit la valeur
  // envoyée ici).
  { match: /ecs|aep/i, mesures: [
    ['surfaceCourante', 'Surface courante', 'm²', '4,50'],
    ['releveEquerre', 'Relevé / Équerre', 'ml', '3,50'],
  ]},
  { match: /sel.*(int|sdb)|salle de bains/i, mesures: [
    ['surfaceCourante', 'Surface courante', 'm²', '4,50'],
    ['releveEquerre', 'Relevé / Équerre', 'ml', '3,50'],
    ['evacuation', 'Évacuation', 'u', '2,50'],
    ['jd', 'JD', 'ml', '15,00'],
    ['faience', 'Faïence', 'ml', '4,50'],
    ['hauteur', 'Hauteur faïence', 'm', 'saisie manuelle'],
  ]},
  // 'varangue' et 'coursive' : ces zones (bien réelles en base) ne
  // matchaient aucun pattern auparavant et n'obtenaient donc aucune mesure.
  { match: /sel|equerre|penetration|varangue|coursive/i, mesures: [
    ['surfaceCourante', 'Surface courante', 'm²', '4,50'],
    ['releveEquerre', 'Relevé / Équerre', 'ml', '3,50'],
    ['evacuation', 'Évacuation', 'u', '2,50'],
    ['jd', 'JD', 'ml', '15,00'],
  ]},
  // Protection lourde / dalle béton sur plot : uniquement la surface courante
  // × 25, sans accessoire additionnel par défaut (l'utilisateur peut toujours
  // en ajouter un manuellement via le menu déroulant "+ Ajouter un accessoire").
  { match: /protection lourde|dalle beton/i, mesures: [
    ['surfaceCourante', 'Surface courante', 'm²', '25,00'],
  ]},
  { match: /couvertine/i, mesures: [
    ['mlCouvertine', 'Couvertine', 'ml', '35,00'],
  ]},
];

// Normalise le nom de zone avant comparaison aux patterns ci-dessus : minuscules et
// suppression des accents. FIX: sans cela, un nom accentué (ex. "Terrasse végétalisée",
// "Étanchéité") ne matchait aucun pattern écrit sans accent, ou matchait un pattern qui
// contenait lui-même un accent en dur — les deux cas empêchaient silencieusement
// l'affichage des mesures.
export function normaliserTypologieFront(str) {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function mesuresPourTypologie(nom) {
  const nomNorm = normaliserTypologieFront(nom);
  return MESURES_PAR_TYPOLOGIE.find(({ match }) => match.test(nomNorm))?.mesures || [];
}

// Mesures actives : ni retirées, ni rattachées à un accessoire parent retiré.
export function mesuresActives(nom, retirees) {
  return mesuresPourTypologie(nom).filter(
    ([cle, , , , parent]) => !retirees.includes(cle) && !(parent && retirees.includes(parent))
  );
}

// Accessoire "Couvertine" ajoutable manuellement à n'importe quelle typologie,
// même si elle ne le prévoit pas nativement (cf. bouton "+ Ajouter un accessoire").
export const COUVERTINE_ACCESSOIRE = ['mlCouvertine', 'Couvertine', 'ml', '35,00'];

// mesuresActives + Couvertine ajoutée manuellement — ne duplique pas si la
// typologie possède déjà nativement la couvertine (ex. typologie "Couvertine").
export function mesuresActivesAvecCouvertine(nom, retirees, couvertineActive) {
  const actives = mesuresActives(nom, retirees);
  if (couvertineActive && !actives.some(([cle]) => cle === 'mlCouvertine')) {
    return [...actives, COUVERTINE_ACCESSOIRE];
  }
  return actives;
}

export function valeurMesurePrecalculee(unite, geo) {
  if (unite === 'ml') return geo?.perimetre ?? '';
  if (unite === 'm²') return geo?.surface ?? '';
  return '';
}

// Construit l'objet `mesures` final tel qu'attendu par le backend
// (tempsTacheController.js / aplatirMesures) à partir :
//  - du nom de typologie saisi (détermine la liste d'accessoires),
//  - de la géométrie calculée (surface/périmètre, pour préremplir m²/ml),
//  - des valeurs saisies manuellement par l'utilisateur (mesuresSaisies, clé → valeur),
//  - des accessoires retirés par l'utilisateur,
//  - de l'état de la Couvertine ajoutée manuellement.
// Utilisé à la fois par PlanSituationEditor (ProjetFormPlans.jsx) et par
// ZonePopup (ZoneLayer.jsx) pour garantir un format identique.
export function construireMesuresFinales(nomTypologie, geo, mesuresSaisies, mesuresRetirees, couvertineActive) {
  const actives = mesuresActivesAvecCouvertine(nomTypologie, mesuresRetirees, couvertineActive);

  // 1. Les mesures / accessoires eux-mêmes
  const mesuresFinales = Object.fromEntries(
    actives
      .filter(([, , , , parent]) => !parent)
      .map(([cle, label, unite, coefficient]) => [cle, {
        label,
        unite,
        coefficient,
        value: mesuresSaisies[cle] ?? valeurMesurePrecalculee(unite, geo),
      }])
  );

  // 2. Les hauteurs rattachées à un accessoire (remontée, terre végétale) sont stockées
  //    sur l'accessoire lui-même : { terreVegetale: { …, hauteur: "0,30" } }
  actives
    .filter(([, , , , parent]) => parent)
    .forEach(([cle, , , , parent]) => {
      const h = mesuresSaisies[cle];
      if (mesuresFinales[parent] && h !== undefined && String(h).trim() !== '') {
        mesuresFinales[parent].hauteur = h;
      }
    });

  return mesuresFinales;
}