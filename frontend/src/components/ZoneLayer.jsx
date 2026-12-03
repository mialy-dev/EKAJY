import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "../styles/ZoneLayer.css";
import {
  ZONE_SUGGESTIONS,
  PV_PAR_TYPOLOGIE,
  mesuresPourTypologie,
  mesuresActivesAvecCouvertine,
  valeurMesurePrecalculee,
  construireMesuresFinales,
  normaliserTypologieFront,
} from "../utils/mesuresTypologies";

// Typologies alignées EXACTEMENT sur ZONE_SUGGESTIONS (source unique partagée
// avec ProjetFormPlans.jsx, cf. utils/mesuresTypologies.js) pour que la
// saisie d'une zone en constat (ici) et celle d'une zone de situation
// (ProjetFormPlans) proposent les mêmes noms de typologie ET calculent les
// mêmes accessoires à partir de la géométrie (surface/périmètre) et de
// l'échelle. `pv` détermine dans quels types de PV chaque typologie est
// proposée en suggestion (getAllowedTypologies ci-dessous).
const ALL_TYPOLOGIES = ZONE_SUGGESTIONS.map((value) => ({
  value,
  label: value,
  pv: PV_PAR_TYPOLOGIE[value] || ["PV d'autocontrôle"],
}));

const MIN_SIZE = 2;
const CLOSE_RADIUS = 2; // % distance pour fermer la polyligne

// Marge (px) laissée entre le popup et les bords de la fenêtre.
const POPUP_MARGE = 8;

// Calcule la surface (m²) et le périmètre (ml) d'un polygone défini en %
// du conteneur SVG.
//
// ⚡ FIX (aligné sur PlanSituationEditor / usePdfCrop) : le calcul se base en
// priorité sur pdfWidthPt/pdfHeightPt (dimensions RÉELLES du PDF source à
// scale=1, indépendantes de tout recadrage/rotation/rastérisation) plutôt
// que sur renderScale seul. C'est indispensable après une rotation à
// 90°/270°, qui échange la largeur et la hauteur natives de l'image sans que
// renderScale (un simple facteur scalaire) ne puisse refléter cet échange :
// utiliser renderScale seul donne alors un facteur X/Y inversé et une
// surface faussée. Quand pdfWidthPt/pdfHeightPt ne sont pas disponibles
// (anciens plans), on retombe sur imgNatW/imgNatH/renderScale comme avant.
//
// Les coordonnées % sont relatives au conteneur d'affichage (= taille écran
// de l'image affichée), mais n'interviennent pas dans le résultat final : le
// facteur de conversion ne dépend que de imgNatW/imgNatH (ou pdfWidthPt/Ht)
// et de l'échelle du plan, jamais de la taille d'affichage à l'écran (zoom,
// redimensionnement de fenêtre, etc. n'influencent donc pas le calcul).
const PDF_PT_TO_M = 0.0254 / 72;

function calculerGeometrie(points, imgNatW, imgNatH, echelle, renderScale = 1, pdfWidthPt = null, pdfHeightPt = null) {
  if (!points || points.length < 3 || !imgNatW || !imgNatH || !echelle) return null;
  const rs = renderScale || 1;
  // pdfW/pdfH = dimensions du PDF source en points (scale=1). Priorité aux
  // valeurs explicitement stockées ; sinon on les déduit de la résolution
  // native de l'image affichée et du renderScale utilisé pour la rastériser.
  const pdfW = pdfWidthPt  || (rs > 0 ? imgNatW / rs : imgNatW);
  const pdfH = pdfHeightPt || (rs > 0 ? imgNatH / rs : imgNatH);
  const fx = (pdfW * PDF_PT_TO_M * echelle) / 100;
  const fy = (pdfH * PDF_PT_TO_M * echelle) / 100;
  const pts = points.map(p => ({ x: p.x * fx, y: p.y * fy }));
  // Surface via formule de Shoelace
  let aire = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    aire += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  const surface = Math.abs(aire) / 2;
  // Périmètre
  let perimetre = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    const dx = pts[j].x - pts[i].x, dy = pts[j].y - pts[i].y;
    perimetre += Math.sqrt(dx * dx + dy * dy);
  }
  return { surface: Math.round(surface * 100) / 100, perimetre: Math.round(perimetre * 100) / 100 };
}

// Rectangle écran de la zone d'affichage du plan (même logique que toPercent
// dans ZoneLayer : l'<img> si elle est trouvée dans le conteneur, sinon le
// conteneur lui-même). getBoundingClientRect tient compte du zoom/pan du plan.
function getAnchorRect(anchorRef) {
  const container = anchorRef?.current;
  if (!container) return null;
  const img = container.querySelector('img');
  return (img || container).getBoundingClientRect();
}

function ZonePopup({
  draft,
  constatTitre,
  totalZonesCreees,
  nbZonesMax,
  zonesExistantes = [],
  typologiesExistantes = [],
  imgRef,
  anchorRef,
  renderScale = 1,
  pdfWidthPt = null,
  pdfHeightPt = null,
  echelleGlobale = '',
  onConfirm,
  onCancel,
  onNewTypologie,
}) {
  const getAllowedTypologies = () => {
    const filtered = ALL_TYPOLOGIES.filter((t) => t.pv.includes(constatTitre));
    return filtered.length > 0 ? filtered : ALL_TYPOLOGIES;
  };

  // Fusionne la liste standard (filtrée par pv) + les typologies custom déjà créées en base
  const baseTypologies = getAllowedTypologies().map((t) => t.value);
  const combinedTypologies = [
    ...baseTypologies,
    ...typologiesExistantes.filter((t) => t && !baseTypologies.includes(t)),
  ];

  const [typologie, setTypologie] = useState(combinedTypologies[0] || "");
  const [numeroLot, setNumeroLot] = useState("");
  const calcGeo = (echelleVal) => {
    const num = parseFloat(String(echelleVal).replace(',', '.'));
    if (!draft?.points || isNaN(num) || num <= 0) return null;
    const el = imgRef?.current;
    if (!el) return null;
    const imgNatW = el.naturalWidth;
    const imgNatH = el.naturalHeight;
    if (!imgNatW || !imgNatH) return null;
    return calculerGeometrie(draft.points, imgNatW, imgNatH, num, renderScale, pdfWidthPt, pdfHeightPt);
  };

  const [echelle, setEchelle] = useState(echelleGlobale || '');
  const [geo, setGeo] = useState(null);

  // Mesures/accessoires calculés automatiquement à partir de la typologie et
  // de la géométrie (surface/périmètre) — même système que PlanSituationEditor
  // dans ProjetFormPlans.jsx (cf. utils/mesuresTypologies.js), pour que les
  // zones créées en constat alimentent le temps de tâche exactement comme
  // celles créées sur le plan projet.
  const [mesures, setMesures] = useState({});
  const [mesuresRetirees, setMesuresRetirees] = useState([]);
  // Couvertine ajoutée manuellement via le menu déroulant, disponible pour
  // n'importe quelle typologie (voir COUVERTINE_ACCESSOIRE côté module partagé).
  const [couvertineActive, setCouvertineActive] = useState(false);

  // ── Typologie personnalisée : reprise des coefficients d'une typologie
  // existante ───────────────────────────────────────────────────────────
  // Une typologie saisie librement (ex. « jardin ») qui ne correspond à aucun
  // motif de MESURES_PAR_TYPOLOGIE n'aurait aucun accessoire. On lui associe
  // donc une typologie de RÉFÉRENCE (parmi ZONE_SUGGESTIONS) dont on reprend
  // les accessoires et les coefficients. La référence est présélectionnée
  // automatiquement quand UNE SEULE typologie existante contient le texte
  // saisi (ex. « jardin » → « Terrasse-jardin »), sinon l'utilisateur choisit.
  //   refChoisie : null = pas de choix manuel (on prend l'auto-détection),
  //                ''   = « aucune » choisi explicitement.
  const [refChoisie, setRefChoisie] = useState(null);
  const typoNorm = normaliserTypologieFront(typologie).trim();
  const estPersonnalisee =
    typologie.trim() !== '' &&
    !ZONE_SUGGESTIONS.some((s) => s.toLowerCase() === typologie.trim().toLowerCase());
  const correspondanceNaturelle = mesuresPourTypologie(typologie).length > 0;
  const besoinReference = estPersonnalisee && !correspondanceNaturelle;
  const candidatsAuto = typoNorm.length >= 3
    ? ZONE_SUGGESTIONS.filter((s) => normaliserTypologieFront(s).includes(typoNorm))
    : [];
  const refAuto = candidatsAuto.length === 1 ? candidatsAuto[0] : '';
  const typologieReference = besoinReference
    ? (refChoisie !== null ? refChoisie : refAuto)
    : '';
  // Typologie dont on lit les accessoires/coefficients : la référence si
  // elle existe, sinon la typologie saisie elle-même (comportement d'avant).
  const typologieMesures = typologieReference || typologie;

  // Changer le texte de la typologie annule un choix manuel de référence
  // (il portait sur l'ancien texte).
  const changerTypologie = (v) => { setTypologie(v); setRefChoisie(null); };

  useEffect(() => {
    if (echelleGlobale) setGeo(calcGeo(echelleGlobale));
  }, []);

  const [showLotSuggestions, setShowLotSuggestions] = useState(false);
  const [showTypoSuggestions, setShowTypoSuggestions] = useState(false);
  const [prevConstatTitre, setPrevConstatTitre] = useState(constatTitre);

  if (constatTitre !== prevConstatTitre) {
    setPrevConstatTitre(constatTitre);
    setTypologie(combinedTypologies[0] || "");
  }

  // ── Positionnement du popup ─────────────────────────────────────────
  // FIX affichage : le popup est rendu dans un portail (document.body) en
  // position `fixed`, donc HORS du conteneur du plan qui reçoit le
  // transform: scale(zoom). Avant, il était enfant de la couche zones et
  // subissait le même zoom que le plan (texte/champs agrandis → éléments qui
  // se chevauchent). Comme le popup de PlanSituationEditor, il garde
  // maintenant une taille constante quel que soit le zoom.
  //
  // Le point d'ancrage (à droite de la zone tracée, en coordonnées écran) est
  // calculé UNE SEULE FOIS à l'ouverture : si l'utilisateur zoome/déplace le
  // plan ensuite, le popup ne bouge pas.
  const popupRef = useRef(null);
  const [anchor] = useState(() => {
    const rect = getAnchorRect(anchorRef);
    if (!rect) return { x: Math.round(window.innerWidth / 2 - 140), y: 80 };
    return {
      x: rect.left + ((draft.x + draft.width) / 100) * rect.width + POPUP_MARGE,
      y: rect.top + (draft.y / 100) * rect.height,
    };
  });
  const [pos, setPos] = useState({ left: anchor.x, top: anchor.y, maxHeight: null });

  // Recale le popup dans la fenêtre après chaque rendu (sa hauteur varie avec
  // la typologie choisie : nombre de lignes de « Métrés et coefficients »).
  // Ne fait un setState que si la position change réellement (pas de boucle).
  useLayoutEffect(() => {
    const el = popupRef.current;
    if (!el) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const dispo = vh - 2 * POPUP_MARGE;
    const w = el.offsetWidth;
    const hNaturelle = el.scrollHeight;
    const tropHaut = hNaturelle > dispo;
    const h = tropHaut ? dispo : hNaturelle;
    const left = Math.max(POPUP_MARGE, Math.min(anchor.x, vw - w - POPUP_MARGE));
    const top  = Math.max(POPUP_MARGE, Math.min(anchor.y, vh - h - POPUP_MARGE));
    const maxHeight = tropHaut ? dispo : null;
    setPos((prev) =>
      prev.left === left && prev.top === top && prev.maxHeight === maxHeight
        ? prev
        : { left, top, maxHeight }
    );
  });

  const handleEchelle = (val) => {
    setEchelle(val);
    setGeo(calcGeo(val));
  };

  const lotSuggestions = (zonesExistantes || [])
    .map((z) => String(z.numero || z.nom || "").trim())
    .filter((v, i, arr) => v && arr.indexOf(v) === i)
    .filter((v) => !numeroLot || v.toLowerCase().includes(numeroLot.toLowerCase()))
    .slice(0, 8);

  const typoSuggestions = combinedTypologies
    .filter((v, i, arr) => v && arr.indexOf(v) === i)
    .filter((v) => !typologie || v.toLowerCase().includes(typologie.toLowerCase()))
    .slice(0, 8);

  const isNewTypologie =
    typologie.trim() &&
    !combinedTypologies.some((t) => t.toLowerCase() === typologie.trim().toLowerCase());

  const handleConfirm = () => {
    const typoTrim = typologie.trim();
    if (!typoTrim) {
      document.getElementById("zone-popup-typo")?.focus();
      return;
    }
    if (typoTrim === "Salle de bains" && !numeroLot.trim()) {
      document.getElementById("zone-popup-lot")?.focus();
      return;
    }
    const mesuresFinales = construireMesuresFinales(typologieReference || typoTrim, geo, mesures, mesuresRetirees, couvertineActive);
    if (isNewTypologie) onNewTypologie?.(typoTrim);
    // 6ᵉ argument : typologie dont on a repris les coefficients (null si la
    // typologie est standard ou si aucune référence n'a été choisie).
    onConfirm(typoTrim, numeroLot.trim(), geo?.surface || 0, geo?.perimetre || 0, mesuresFinales, typologieReference || null);
  };

  // Mesures actives pour la typologie en cours de saisie (+ Couvertine si
  // ajoutée manuellement) et options restantes pour le menu "+ Ajouter un
  // accessoire" — identique à PlanSituationEditor.
  const actives = mesuresActivesAvecCouvertine(typologieMesures, mesuresRetirees, couvertineActive);
  const optionsAjout = [
    ...mesuresPourTypologie(typologieMesures)
      .filter(([cle]) => mesuresRetirees.includes(cle) && cle !== 'surfaceCourante')
      .map(([cle, label]) => ({ cle, label })),
    ...(!actives.some(([cle]) => cle === 'mlCouvertine')
      ? [{ cle: 'mlCouvertine', label: 'Couvertine' }]
      : []),
  ];

  // Le popup est rendu dans un portail, mais React fait quand même remonter
  // ses événements jusqu'aux parents dans l'arbre React (couche zones,
  // PlanViewer : pan, clic sur le plan, zoom molette…). On les arrête ici
  // pour qu'un clic/glissement/molette dans le popup n'agisse pas sur le plan.
  const stop = (e) => e.stopPropagation();

  return createPortal(
    <div
      ref={popupRef}
      className="zone-popup"
      onMouseDown={stop}
      onMouseUp={stop}
      onMouseMove={stop}
      onClick={stop}
      onDoubleClick={stop}
      onWheel={stop}
      style={{
        position: "fixed",
        left: pos.left,
        top: pos.top,
        zIndex: 1000,
        maxHeight: pos.maxHeight ?? undefined,
        overflowY: pos.maxHeight ? "auto" : undefined,
      }}
    >
      {nbZonesMax != null && (
        <div className="zone-popup-compteur">
          {totalZonesCreees}/{nbZonesMax} zones utilisées (chantier)
        </div>
      )}

      {/* Typologie — autocomplétion + saisie libre */}
      <div className="zone-popup-field">
        <input
          id="zone-popup-typo"
          className="zone-popup-input"
          placeholder="Typologie *"
          value={typologie}
          autoFocus
          autoComplete="off"
          onChange={(e) => { changerTypologie(e.target.value); setShowTypoSuggestions(true); }}
          onFocus={() => setShowTypoSuggestions(true)}
          onBlur={() => setTimeout(() => setShowTypoSuggestions(false), 150)}
          onKeyDown={(e) => { if (e.key === "Enter") handleConfirm(); if (e.key === "Escape") onCancel(); }}
        />
        {showTypoSuggestions && typoSuggestions.length > 0 && (
          <ul className="zone-popup-suggestions">
            {typoSuggestions.map((s) => (
              <li
                key={s}
                className="zone-popup-suggestion-item"
                onMouseDown={() => { changerTypologie(s); setShowTypoSuggestions(false); }}
              >
                {s}
              </li>
            ))}
          </ul>
        )}
        {isNewTypologie && (
          <div className="zone-popup-new-hint">
            ＋ Nouvelle typologie « {typologie.trim()} »
          </div>
        )}
        {besoinReference && (
          <div style={{ marginTop: 6 }}>
            <div style={{ fontSize: 11, color: '#475569', marginBottom: 3 }}>
              Utiliser les coefficients de :
            </div>
            <select
              value={typologieReference}
              onChange={(e) => setRefChoisie(e.target.value)}
              style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #cbd5e1', borderRadius: 4, padding: '4px 6px', fontSize: 11, background: '#fff' }}
            >
              <option value="">— Aucune (pas d'accessoires) —</option>
              {ZONE_SUGGESTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        )}
      </div>

      {/* Numéro lot / logement */}
      <div className="zone-popup-field">
        <input
          id="zone-popup-lot"
          className="zone-popup-input"
          placeholder={typologie === "Salle de bains" ? "Numero lot / logement *" : "Numero lot / logement (optionnel)"}
          value={numeroLot}
          autoComplete="off"
          onChange={(e) => { setNumeroLot(e.target.value); setShowLotSuggestions(true); }}
          onFocus={() => setShowLotSuggestions(true)}
          onBlur={() => setTimeout(() => setShowLotSuggestions(false), 150)}
          onKeyDown={(e) => { if (e.key === "Enter") handleConfirm(); if (e.key === "Escape") onCancel(); }}
        />
        {showLotSuggestions && lotSuggestions.length > 0 && (
          <ul className="zone-popup-suggestions">
            {lotSuggestions.map((s) => (
              <li
                key={s}
                className="zone-popup-suggestion-item"
                onMouseDown={() => { setNumeroLot(s); setShowLotSuggestions(false); }}
              >
                {s}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Échelle du plan — c'est CETTE saisie qui déclenche le calcul de la
          surface/périmètre ci-dessous, puis le préremplissage automatique
          des accessoires (m²/ml) dans le panneau "Métrés et coefficients". */}
      <div className="zone-popup-field">
        <input
          className="zone-popup-input"
          type="text"
          inputMode="decimal"
          placeholder="Échelle (ex: 100 pour 1:100)"
          value={echelle}
          autoComplete="off"
          onChange={(e) => handleEchelle(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") handleConfirm(); if (e.key === "Escape") onCancel(); }}
        />
        {geo && (
          <div className="zone-popup-geo">
            <span>Surface : <strong>{geo.surface} m²</strong></span>
            <span>Périmètre : <strong>{geo.perimetre} ml</strong></span>
          </div>
        )}
      </div>

      {/* Métrés et coefficients — accessoires déterminés automatiquement par
          la typologie choisie ci-dessus (voir MESURES_PAR_TYPOLOGIE dans
          utils/mesuresTypologies.js), avec les champs m²/ml préremplis dès
          que l'échelle est saisie. Remplace l'ancien bloc "Accessoires" en
          saisie libre, qui n'était pas relié au calcul du temps de tâche. */}
      {(actives.length > 0 || optionsAjout.length > 0) && (
        <div className="zone-popup-field">
          <div style={{ padding: '8px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 6 }}>
            {actives.length > 0 && (
              <>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 6 }}>Métrés et coefficients</div>
                {actives.map(([cle, label, unite, coefficient, parent]) => (
                  <div key={cle} style={{ display: 'grid', gridTemplateColumns: '1fr 62px 74px 20px', gap: 5, alignItems: 'center', marginBottom: 4 }}>
                    <label style={{ fontSize: 11, color: '#334155', paddingLeft: parent ? 12 : 0 }}>{label}{cle === 'surfaceCourante' ? ' *' : ''}</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={mesures[cle] ?? (unite === 'ml' || unite === 'm²' ? valeurMesurePrecalculee(unite, geo) : '')}
                      readOnly={unite === 'ml' || unite === 'm²'}
                      onChange={e => setMesures(prev => ({ ...prev, [cle]: e.target.value }))}
                      placeholder={parent || cle === 'hauteur' ? 'À saisir' : 'Valeur'}
                      title={unite === 'ml' || unite === 'm²' ? 'Valeur calculée automatiquement depuis la zone' : 'Valeur à saisir manuellement'}
                      style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #cbd5e1', borderRadius: 4, padding: '4px 5px', fontSize: 11 }}
                    />
                    <span style={{ fontSize: 10, color: '#64748b', textAlign: 'right' }}>{parent ? unite : `${unite} · coeff. ${coefficient}`}</span>
                    {cle === 'surfaceCourante' || parent ? <span /> : (
                      <button
                        type="button"
                        title="Retirer cet accessoire"
                        onClick={() => {
                          const estNatif = mesuresPourTypologie(typologieMesures).some(([c]) => c === cle);
                          if (cle === 'mlCouvertine' && !estNatif) setCouvertineActive(false);
                          else setMesuresRetirees(prev => [...prev, cle]);
                        }}
                        style={{ border: 'none', background: 'none', color: '#dc2626', cursor: 'pointer', fontSize: 14, padding: 0 }}
                      >×</button>
                    )}
                  </div>
                ))}
              </>
            )}
            {optionsAjout.length > 0 && (
              <select
                value=""
                onChange={(e) => {
                  if (!e.target.value) return;
                  const estNatif = mesuresPourTypologie(typologieMesures).some(([c]) => c === e.target.value);
                  if (e.target.value === 'mlCouvertine' && !estNatif) setCouvertineActive(true);
                  else setMesuresRetirees(prev => prev.filter(cle => cle !== e.target.value));
                }}
                style={{ marginTop: 4, border: '1px solid #cbd5e1', borderRadius: 4, padding: '4px 6px', fontSize: 11, background: '#fff' }}
              >
                <option value="">+ Ajouter un accessoire</option>
                {optionsAjout.map(({ cle, label }) => <option key={cle} value={cle}>{label}</option>)}
              </select>
            )}
          </div>
        </div>
      )}

      <div className="zone-popup-btns">
        <button type="button" className="zone-popup-ok" onClick={handleConfirm}>OK</button>
        <button type="button" className="zone-popup-ann" onClick={onCancel}>✕</button>
      </div>
    </div>,
    document.body
  );
}

export function ZoneLayer({
  zones = [],
  zonesSituation = [],
  annotations = [],
  planActif,
  modeActif,
  constatTitre,
  totalZonesCreees = 0,
  nbZonesMax,
  zonesExistantes = [],
  typologiesExistantes = [],
  renderScale = 1,
  pdfWidthPt = null,
  pdfHeightPt = null,
  imgRef = null,
  echelleGlobale = '',
  onCreateZone,
  onDeleteZone,
  onCreateAnnotation,
  onClickSituationZone,
  onDeleteSituationZone,
  onNewTypologie,
}) {
  const containerRef = useRef(null);
  const [points,       setPoints]       = useState([]);
  const [mousePos,     setMousePos]     = useState(null);
  const [pendingDraft, setPendingDraft] = useState(null);

  const [hoveredSitId,  setHoveredSitId]  = useState(null);
  const [hoveredZoneId, setHoveredZoneId] = useState(null);
  // centroïde % de la zone survolée (pour positionner le tooltip à côté)
  const [tooltipAnchor, setTooltipAnchor] = useState({ x: 0, y: 0 });

  const zoneMaxAtteint = nbZonesMax != null && totalZonesCreees >= nbZonesMax;

  // toPercent se base sur les dimensions réelles de l'<img> affichée (si
  // trouvée dans le conteneur), pas sur le conteneur lui-même. Nécessaire
  // quand l'image est en object-fit: contain / centrée et ne remplit donc
  // pas exactement le conteneur (letterboxing) : sans ça, les clics seraient
  // mal positionnés.
  const toPercent = (clientX, clientY) => {
    const img = containerRef.current?.querySelector('img');
    const rect = (img || containerRef.current).getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(100, ((clientX - rect.left)  / rect.width)  * 100)),
      y: Math.max(0, Math.min(100, ((clientY - rect.top)   / rect.height) * 100)),
    };
  };

  const polyBoundingBox = (pts) => {
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
  };

  const handleClick = (e) => {
    if (modeActif !== "zone") return;
    if (e.target.closest(".zone-popup")) return;
    if (zoneMaxAtteint) {
      alert(`Nombre maximum de zones atteint pour ce chantier (${nbZonesMax}).`);
      return;
    }
    e.stopPropagation();
    const pos = toPercent(e.clientX, e.clientY);
    // Fermer si clic proche du 1er point (≥3 points)
    if (points.length >= 3) {
      const dx = pos.x - points[0].x, dy = pos.y - points[0].y;
      if (Math.sqrt(dx*dx + dy*dy) < CLOSE_RADIUS) {
        closePoly(points);
        return;
      }
    }
    setPoints(prev => [...prev, pos]);
  };

  const closePoly = (ptsToClose = points) => {
    const bb = polyBoundingBox(ptsToClose);
    if (bb.width > MIN_SIZE && bb.height > MIN_SIZE) {
      setPendingDraft({ ...bb, points: ptsToClose });
    }
    setPoints([]);
    setMousePos(null);
  };

  const handleDblClick = (e) => {
    if (modeActif !== "zone" || points.length < 3) return;
    e.stopPropagation();
    closePoly(points);
  };

  const handleMouseMove = (e) => {
    if (modeActif !== "zone" || points.length === 0) return;
    setMousePos(toPercent(e.clientX, e.clientY));
  };

  const centroid = (zone) => {
    if (zone.points?.length) return {
      x: zone.points.reduce((s, p) => s + p.x, 0) / zone.points.length,
      y: zone.points.reduce((s, p) => s + p.y, 0) / zone.points.length,
    };
    return { x: (zone.x || 0) + (zone.width || 0) / 2, y: (zone.y || 0) + (zone.height || 0) / 2 };
  };

  const topEdge = (zone) => {
    if (zone.points?.length) return Math.min(...zone.points.map(p => p.y));
    return zone.y || 0;
  };

  const handleZoneMouseEnter = (e, zone) => {
    setHoveredZoneId(zone.id);
    setTooltipAnchor({ x: centroid(zone).x, y: topEdge(zone) });
  };
  const handleZoneMouseMove  = () => {};
  const handleZoneMouseLeave = () => setHoveredZoneId(null);

  const handleSitMouseEnter = (e, zone) => {
    setHoveredSitId(zone.id);
    setTooltipAnchor({ x: centroid(zone).x, y: topEdge(zone) });
  };
  const handleSitMouseMove  = () => {};
  const handleSitMouseLeave = () => setHoveredSitId(null);

  const handleSitClick = (e, zone) => {
    e.stopPropagation();
    if (modeActif === 'zone') return;
    if (modeActif === 'supprimer') { onDeleteSituationZone?.(zone); return; }
    if (!onClickSituationZone) return;
    // centroïde de la zone
    let cx, cy;
    if (zone.points?.length) {
      cx = zone.points.reduce((s, p) => s + p.x, 0) / zone.points.length;
      cy = zone.points.reduce((s, p) => s + p.y, 0) / zone.points.length;
    } else {
      cx = (zone.x || 0) + (zone.width || 0) / 2;
      cy = (zone.y || 0) + (zone.height || 0) / 2;
    }
    onClickSituationZone(cx, cy, zone.nom, zone.id);
  };

  // NOTE : le 5ᵉ paramètre reçu ici est maintenant `mesures` (objet calculé
  // automatiquement par ZonePopup à partir de la typologie + géométrie),
  // et non plus un tableau `accessoires` en saisie libre. Voir onCreateZone
  // dans Home.jsx, qui doit transmettre ce `mesures` à zoneService.ajouter
  // pour qu'il finisse dans la colonne `zones.mesures` lue par le temps de
  // tâche (getZonesParProjet côté backend).
  // 6ᵉ paramètre `typologieReference` : typologie existante dont une
  // typologie personnalisée reprend les coefficients (null sinon). Transmis
  // en 14ᵉ argument à onCreateZone ; ignoré tant que Home.jsx ne le lit pas.
  const handleConfirm = (typologie, numeroReference, surface, perimetre, mesures, typologieReference = null) => {
    if (pendingDraft) {
      const centerX = pendingDraft.x + pendingDraft.width / 2;
      const centerY = pendingDraft.y + pendingDraft.height / 2;
      onCreateZone?.(typologie, pendingDraft.x, pendingDraft.y, pendingDraft.width, pendingDraft.height, centerX, centerY, onCreateAnnotation, pendingDraft.points, numeroReference, surface, perimetre, mesures, typologieReference);
    }
    setPendingDraft(null);
  };

  const handleCancel = () => {
    setPendingDraft(null);
    setPoints([]);
    setMousePos(null);
  };

  const handleZoneClick = (e, zone) => {
    e.stopPropagation();
    if (modeActif === "supprimer") { onDeleteZone?.(zone); return; }
    // En mode zone (dessin en cours) on ignore les clics sur les zones existantes
    if (modeActif === "zone") return;

    // Dans tous les autres modes (annoter, déplacer, null) : ouvrir la modale
    // de remarque si la zone n'est pas déjà annotée.
    const dejaAnnotee = annotations.some(a => a.zone_id === zone.id);
    if (dejaAnnotee) {
      // Sélectionner l'annotation existante pour l'éditer
      const annoExistante = annotations.find(a => a.zone_id === zone.id);
      if (annoExistante) onCreateAnnotation?.(annoExistante.x, annoExistante.y, zone.id, zone.typologie || "", annoExistante);
      return;
    }
    // Centroïde de la zone
    let cx, cy;
    if (zone.points?.length) {
      cx = zone.points.reduce((s, p) => s + p.x, 0) / zone.points.length;
      cy = zone.points.reduce((s, p) => s + p.y, 0) / zone.points.length;
    } else {
      cx = (zone.x || 0) + (zone.width || 0) / 2;
      cy = (zone.y || 0) + (zone.height || 0) / 2;
    }
    // Passe zone_id et lot pour que l'annotation soit liée à la zone
    onCreateAnnotation?.(cx, cy, zone.id, zone.typologie || "");
  };

  // Escape pour annuler la polyligne en cours
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") { setPoints([]); setMousePos(null); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toSvgPoints = (pts) => pts.map(p => `${p.x},${p.y}`).join(" ");

  return (
    <div
      ref={containerRef}
      className="zone-layer"
      style={{
        position: "absolute", inset: 0,
        cursor: modeActif === "zone" ? (zoneMaxAtteint ? "not-allowed" : "crosshair") : undefined,
        pointerEvents: (modeActif === "zone" || modeActif === "supprimer" || modeActif === "annoter" || zonesSituation.length > 0 || zones.length > 0) ? "auto" : "none",
      }}
      onClick={handleClick}
      onDoubleClick={handleDblClick}
      onMouseMove={(e) => { handleMouseMove(e); }}
    >
      <svg
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible", pointerEvents: "none" }}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        {/* Zones de situation (cliquables dans le constat) */}
        {zonesSituation.map((zone) => (
          zone.points ? (
            <polygon
              key={`sit-${zone.id}`}
              points={toSvgPoints(zone.points)}
              fill="rgba(234,179,8,0.12)"
              stroke="#ca8a04"
              strokeWidth="0.15"
              strokeDasharray="1.5 1"
              style={{
                pointerEvents: modeActif === 'zone' ? 'none' : 'all',
                cursor: modeActif === 'supprimer' ? 'pointer' : 'pointer',
              }}
              onClick={(e) => handleSitClick(e, zone)}
              onMouseEnter={(e) => handleSitMouseEnter(e, zone)}
              onMouseMove={handleSitMouseMove}
              onMouseLeave={handleSitMouseLeave}
            />
          ) : null
        ))}

        {/* Zones finales */}
        {zones.map((zone) => (
          zone.points ? (
            <polygon
              key={zone.id}
              points={toSvgPoints(zone.points)}
              fill="rgba(59,130,246,0.12)"
              stroke="#3b82f6"
              strokeWidth="0.05"
              style={{
                cursor: modeActif === 'supprimer' ? 'pointer' : modeActif === 'annoter' ? 'crosshair' : 'default',
                pointerEvents: 'all',
              }}
              onClick={(e) => handleZoneClick(e, zone)}
              onMouseEnter={(e) => handleZoneMouseEnter(e, zone)}
              onMouseMove={handleZoneMouseMove}
              onMouseLeave={handleZoneMouseLeave}
            />
          ) : (
            <rect
              key={zone.id}
              x={zone.x} y={zone.y} width={zone.width} height={zone.height}
              fill="rgba(59,130,246,0.12)"
              stroke="#3b82f6"
              strokeWidth="0.05"
              style={{
                cursor: modeActif === 'supprimer' ? 'pointer' : 'default',
                pointerEvents: 'all',
              }}
              onClick={(e) => handleZoneClick(e, zone)}
              onMouseEnter={(e) => handleZoneMouseEnter(e, zone)}
              onMouseMove={handleZoneMouseMove}
              onMouseLeave={handleZoneMouseLeave}
            />
          )
        ))}

        {/* Polyligne en cours de dessin */}
        {points.length > 0 && (
          <>
            <polyline
              points={toSvgPoints(mousePos ? [...points, mousePos] : points)}
              fill="none"
              stroke="#3b82f6"
              strokeWidth="0.1"
              strokeDasharray="2 1"
            />
            {/* Point de fermeture (1er point) */}
            <circle cx={points[0].x} cy={points[0].y} r="0.5"
              fill="#3b82f6" style={{ pointerEvents: "none" }} />
          </>
        )}
      </svg>

      {/* Marqueurs zones de situation — cliquables. Le nom complet ne
          s'affiche qu'au survol, via la tooltip plus bas. */}
      {zonesSituation.map((zone) => {
        let lx, ly;
        if (zone.points?.length) {
          lx = zone.points.reduce((s, p) => s + p.x, 0) / zone.points.length;
          ly = zone.points.reduce((s, p) => s + p.y, 0) / zone.points.length;
        } else {
          lx = (zone.x || 0) + (zone.width || 0) * 0.5;
          ly = (zone.y || 0) + (zone.height || 0) * 0.5;
        }
        return (
          <span
            key={`sit-mark-${zone.id}`}
            className="zone-marker zone-marker--sit"
            onClick={(e) => handleSitClick(e, zone)}
            onMouseEnter={(e) => handleSitMouseEnter(e, zone)}
            onMouseMove={handleSitMouseMove}
            onMouseLeave={handleSitMouseLeave}
            style={{
              left: `${lx}%`, top: `${ly}%`,
              pointerEvents: modeActif === 'zone' || modeActif === 'supprimer' ? 'none' : 'all',
            }}
          />
        );
      })}

      {/* Marqueurs des zones finales — le numéro complet ne s'affiche
          qu'au survol, via la tooltip plus bas. */}
      {zones.map((zone) => {
        const c = centroid(zone);
        return (
          <span
            key={`mark-${zone.id}`}
            className="zone-marker zone-marker--final"
            onMouseEnter={(e) => handleZoneMouseEnter(e, zone)}
            onMouseMove={handleZoneMouseMove}
            onMouseLeave={handleZoneMouseLeave}
            style={{
              left: `${c.x}%`, top: `${c.y}%`,
              pointerEvents: modeActif === 'zone' ? 'none' : 'all',
              cursor: modeActif === 'supprimer' ? 'pointer' : 'pointer',
            }}
            onClick={(e) => handleZoneClick(e, zone)}
          />
        );
      })}

      {pendingDraft && (
        <ZonePopup
          draft={pendingDraft}
          constatTitre={constatTitre}
          totalZonesCreees={totalZonesCreees}
          nbZonesMax={nbZonesMax}
          zonesExistantes={zonesExistantes}
          typologiesExistantes={typologiesExistantes}
          imgRef={imgRef}
          anchorRef={containerRef}
          renderScale={renderScale}
          pdfWidthPt={pdfWidthPt}
          pdfHeightPt={pdfHeightPt}
          echelleGlobale={echelleGlobale}
          onConfirm={handleConfirm}
          onCancel={handleCancel}
          onNewTypologie={onNewTypologie}
        />
      )}

      {(hoveredZoneId || hoveredSitId) && (() => {
        const z = hoveredZoneId
          ? zones.find(z => z.id === hoveredZoneId)
          : zonesSituation.find(z => z.id === hoveredSitId);
        if (!z) return null;
        const isSit = !!hoveredSitId;
        const actionHint = hoveredZoneId && modeActif === 'supprimer'
          ? 'Cliquer pour supprimer'
          : hoveredZoneId && modeActif === 'annoter' && annotations.some(a => a.zone_id === hoveredZoneId)
          ? 'Déjà annotée'
          : null;
        const meta = [planActif?.batiment, planActif?.niveau].filter(Boolean);

        return (
          <div
            className={`zone-tooltip ${isSit ? 'zone-tooltip--sit' : 'zone-tooltip--zone'}`}
            style={{
              left: `${Math.min(tooltipAnchor.x, 88)}%`,
              top:  `${tooltipAnchor.y}%`,
            }}
          >
            {meta.length > 0 && (
              <div className="zone-tooltip-meta">
                {meta.map((m, i) => (
                  <span key={i} className="zone-tooltip-meta-item">
                    {i > 0 && <span className="zone-tooltip-meta-sep">·</span>}
                    {m}
                  </span>
                ))}
              </div>
            )}

            <div className={`zone-tooltip-title ${isSit ? 'zone-tooltip-title--sit' : 'zone-tooltip-title--zone'}`}>
              {z.nom || z.typologie || z.numero}
            </div>

            {!isSit && z.numero != null && (
              <div className="zone-tooltip-hint">
                <span><strong>N°</strong> {z.numero}</span>
              </div>
            )}

            {z.numero_lot && (
              <div className="zone-tooltip-hint">
                <span><strong>Lot:</strong> {z.numero_lot}</span>
              </div>
            )}

            {z.surface != null && (
              <div className="zone-tooltip-hint">
                <span>{z.surface} m²</span>
              </div>
            )}

            {isSit && !modeActif && (
              <div className="zone-tooltip-hint">
                <span>Cliquer pour annoter</span>
              </div>
            )}

            {actionHint && (
              <div className="zone-tooltip-hint">
                <span>{actionHint}</span>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}