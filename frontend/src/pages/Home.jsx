import { useState, useRef, useCallback, useEffect } from "react";
import { ClipboardList, FilePlus2, FolderOpen } from "lucide-react";
import ProjectCard from "../components/ProjectCard";
import "../styles/Home.css";
import logo from "../assets/logo.png";
import logoETC from "../assets/logoETC.jpg";
import { ResizableSidebar } from "../components/ResizablePanels";
import { VResizer } from "../components/VResizer";
import { PlanViewer } from "../components/PlanViewer";
import { RemarquePanel } from "../components/RemarquePanel";
import { ModaleRemarque } from "../components/ModaleRemarque";
import { ModalePVMiseEnEau } from "../components/ModalePVMiseEnEau";
import { ModalePVGenerique, ModaleReception, ModaleGrilleReception } from "../components/ModalePVGenerique";
import { genererPVHTML, genererPVHTMLParLot, genererPVHTMLParNiveau, detecterTypeMiseEnEau } from "../utils/genererPVHTML";
import { genererPVAutocontrole } from "../utils/genererPVAutocontrole";
import { genererPVFumigene }     from "../utils/genererPVFumigene";
import { genererPVLeveeReserves } from "../utils/genererPVLeveeReserves";
import { genererPVOPR, genererQuitusT, genererQuitusGPA } from "../utils/genererPVAutres";
import api, { constatService, projetService, zoneService, batimentService, documentService } from "../services/api";
import { useTheme } from "../context/ThemeContext";
import { ZONE_SUGGESTIONS, PV_PAR_TYPOLOGIE } from "../utils/mesuresTypologies";

const CENTER_MIN_RATIO = 0.10;
const SIDEBAR_MAX_RATIO = 0.65;
const SIDEBAR_MIN = 80;

const MODES_ANNOTATION = [
  { id: "annoter",   label: "Annoter",        icon: "+", hint: "Cliquez sur le plan pour placer une annotation", color: "#2dcd2a" },
  { id: "deplacer",  label: "Déplacer",       icon: "⤢",  hint: "Glissez une annotation vers sa nouvelle position", color: "#3b82f6" },
  { id: "supprimer", label: "Supprimer",      icon: "x", hint: "Cliquez sur une annotation pour la supprimer",    color: "#ef4444" },
  { id: "zone",      label: "Marquer zone",   icon: "⬡", hint: "Cliquez pour poser des points, double-clic pour fermer la zone", color: "#8b5cf6" },
];

// Clé de groupe utilisée quand le constat n'a pas (ou qu'un seul) bâtiment :
// dans ce cas on garde un seul formulaire / un seul PDF, comme avant.
const GROUPE_SANS_BATIMENT = "__constat__";

// Fabrique un jeu de données PV vierge pour un groupe (bâtiment ou constat entier)
const creerPVInitial = () => ({
  personnesDebut:     [{ id: `pd_${Date.now()}_${Math.random()}`, nom: "" }],
  personnesFin:       [{ id: `pf_${Date.now()}_${Math.random()}`, nom: "" }],
  dateHeureDebut:     "",
  dateHeureFin:       "",
  constat:            "ok",
  localisationFuites: "",
  signatures: [
    { id: "s1", label: "Entreprise",       dataURL: null },
    { id: "s2", label: "Ma\u00eetre d'\u0153uvre",   dataURL: null },
  ],
});

function AnnotationTools({ modeActif, onToggle, zoneDisabled, zoneDisabledReason }) {
  return (
    <div className="anno-tools">
      {MODES_ANNOTATION.map((m) => {
        const isZoneMode = m.id === "zone";
        const disabled = isZoneMode && zoneDisabled;
        return (
          <button
            key={m.id}
            className={`anno-tool-btn${modeActif === m.id ? " active" : ""}`}
            style={{ "--mc": m.color, opacity: disabled ? 0.4 : 1, cursor: disabled ? "not-allowed" : "pointer" }}
            onClick={() => !disabled && onToggle(m.id)}
            disabled={disabled}
            title={disabled ? zoneDisabledReason : undefined}
          >
            <span className="anno-tool-icon">{m.icon}</span>
            <span className="anno-tool-label">{m.label}</span>
            {modeActif === m.id && (
              <span className="anno-tool-hint">{m.hint}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function PlanNavigation({ plans, plansProjet = [], planActif, onSelectPlan, onTogglePlanConstat }) {
  const plansConstatIds = new Set((plans || []).map(p => p.id));
  const tousPlans = [
    ...(plans || []),
    ...(plansProjet || []).filter(p => !plansConstatIds.has(p.id)),
  ];
  if (!tousPlans.length) return <p className="panel-empty">Aucun plan</p>;

  // Grouper par niveau puis par bâtiment
  const groupesNiveau = {};
  tousPlans.forEach(p => {
    const niv = p.niveau || '(sans niveau)';
    const bat = p.batiment || '(sans bâtiment)';
    if (!groupesNiveau[niv]) groupesNiveau[niv] = {};
    if (!groupesNiveau[niv][bat]) groupesNiveau[niv][bat] = [];
    groupesNiveau[niv][bat].push(p);
  });

  const niveauxTries = Object.keys(groupesNiveau).sort((a, b) => {
    if (a === '(sans niveau)') return 1;
    if (b === '(sans niveau)') return -1;
    return a.localeCompare(b, 'fr', { numeric: true });
  });

  return (
    <div className="plan-nav">
      {niveauxTries.map(niveau => (
        <div key={niveau} style={{ marginBottom: 6 }}>
          {/* Titre du niveau */}
          <div style={{ padding: '4px 8px', fontSize: 11, fontWeight: 700, color: '#1e3a5f', letterSpacing: '.04em', textTransform: 'uppercase' }}>
            {niveau}
          </div>
          {/* Un bouton par bâtiment dans ce niveau */}
          {Object.entries(groupesNiveau[niveau]).map(([bat, plansGroupe]) => {
            const tousInConstat = plansGroupe.every(p => plansConstatIds.has(p.id));
            return (
              <div key={bat} style={{ marginBottom: 2 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 8px', background: '#f1f5f9', borderRadius: 4, marginBottom: 2 }}>
                  <span style={{ fontSize: 11, color: '#334155', fontWeight: 600 }}>{bat}</span>
                  <button
                    type="button"
                    onClick={() => onTogglePlanConstat?.(plansGroupe, !tousInConstat)}
                    style={{
                      fontSize: 10, fontWeight: 600, border: 'none', borderRadius: 3,
                      padding: '2px 8px', cursor: 'pointer',
                      background: tousInConstat ? '#fee2e2' : '#dcfce7',
                      color: tousInConstat ? '#b91c1c' : '#15803d',
                    }}
                  >
                    {tousInConstat ? '− Retirer' : '+ Ajouter'}
                  </button>
                </div>
                {/* Plans individuels */}
                {plansGroupe.map(plan => {
                  const danConstat = plansConstatIds.has(plan.id);
                  return (
                    <button
                      key={plan.id}
                      className={`plan-nav-btn ${planActif?.id === plan.id ? 'active' : ''} ${!danConstat ? 'plan-nav-btn--hors-constat' : ''}`}
                      onClick={() => danConstat && onSelectPlan(plan)}
                      style={{ opacity: danConstat ? 1 : 0.5, cursor: danConstat ? 'pointer' : 'default', marginLeft: 12 }}
                    >
                      <span className="plan-nav-des">{plan.designation || '—'}</span>
                      {!danConstat && <span style={{ fontSize: 9, color: '#94a3b8', marginLeft: 4 }}>(hors constat)</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// Typologies/PV dérivées de la source unique ZONE_SUGGESTIONS + PV_PAR_TYPOLOGIE
// (utils/mesuresTypologies.js), partagée avec ProjetFormPlans.jsx et
// ZoneLayer.jsx, pour que la même typologie soit proposée partout à
// l'identique. Remplace l'ancienne liste dupliquée et désynchronisée.
const TYPOLOGIES_PAR_PV = ZONE_SUGGESTIONS.reduce((acc, typo) => {
  (PV_PAR_TYPOLOGIE[typo] || ["PV d'autocontrôle"]).forEach((pv) => {
    if (!acc[pv]) acc[pv] = [];
    acc[pv].push(typo);
  });
  return acc;
}, {});

const ALL_TYPOLOGIES_LIST = ZONE_SUGGESTIONS;

function getTypologiesForTitre(titre) {
  return TYPOLOGIES_PAR_PV[titre] || ALL_TYPOLOGIES_LIST;
}

function ZoneNomInput({ valeur, suggestions, onChange, onConfirm, onCancel }) {
  const [show, setShow] = useState(false);
  const filtered = suggestions.filter(s => !valeur || s.toLowerCase().includes(valeur.toLowerCase()));
  return (
    <div style={{ position: 'relative', flex: 1 }}>
      <input
        autoFocus
        className="zprojet-input"
        value={valeur}
        autoComplete="off"
        onChange={e => { onChange(e.target.value); setShow(true); }}
        onFocus={() => setShow(true)}
        onBlur={() => setTimeout(() => setShow(false), 150)}
        onKeyDown={e => { if (e.key === 'Enter') onConfirm(); if (e.key === 'Escape') onCancel(); }}
        style={{ width: '100%', fontSize: 12 }}
      />
      {show && filtered.length > 0 && (
        <ul style={{
          position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 300,
          background: '#fff', border: '1px solid #cbd5e1', borderRadius: 4,
          margin: 0, padding: 0, listStyle: 'none', maxHeight: 130, overflowY: 'auto',
          boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
        }}>
          {filtered.map(s => (
            <li key={s} onMouseDown={() => { onChange(s); setShow(false); }}
              style={{ padding: '5px 10px', cursor: 'pointer', fontSize: 12, borderBottom: '1px solid #f1f5f9' }}
              onMouseEnter={e => e.currentTarget.style.background = '#f0f9ff'}
              onMouseLeave={e => e.currentTarget.style.background = ''}>
              {s}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const NOMS_ZONES_SUGGESTIONS = [
  "Salle de bains", "Cuisine", "Séjour", "Chambre", "WC", "Entrée",
  "Balcon", "Varangue", "Terrasse", "Coursive", "Toiture",
];

function ZonesList({ zones, zonesSituation, toutesZonesSituation = [], onDelete, onEditTypologie, onEditSituation, constatTitre }) {
  const [editingId,    setEditingId]    = useState(null);
  const [editingNom,   setEditingNom]   = useState('');
  const [editingSitId, setEditingSitId] = useState(null);
  const [sitNom,       setSitNom]       = useState('');
  const [showSugg,     setShowSugg]     = useState(false);

  const hasZones = zones.length > 0;
  const hasSit   = zonesSituation.length > 0;

  if (!hasZones && !hasSit)
    return <p className="panel-empty">Aucune zone sur ce plan.<br/>Activez "Marquer zone" et dessinez un rectangle.</p>;

  // Noms déjà utilisés sur tous les plans + suggestions prédéfinies
  const nomsExistants = [
    ...new Set([
      ...toutesZonesSituation.map(z => z.nom).filter(Boolean),
      ...NOMS_ZONES_SUGGESTIONS,
    ])
  ];

  const suggestions = nomsExistants.filter(
    (n) => !sitNom || n.toLowerCase().includes(sitNom.toLowerCase())
  );

  const startEditSit = (z) => {
    setEditingSitId(z.id);
    setSitNom(z.nom || '');
    setShowSugg(false);
  };

  const confirmEditSit = (z) => {
    onEditSituation?.(z, sitNom.trim() || z.nom, z.nb);
    setEditingSitId(null);
    setShowSugg(false);
  };

  return (
    <ul className="mz-list" style={{ padding: 6 }}>
      {hasSit && (
        <>
          <li className="zprojet-label">Zones projet</li>
          {zonesSituation.map((z) => (
            <li key={`sit-${z.id}`} className="zprojet-item">
              {editingSitId === z.id ? (
                <div className="zprojet-edit-row" style={{ position: 'relative' }}>
                  <span className="zprojet-num">{z.numero}</span>
                  <div style={{ position: 'relative', flex: 1 }}>
                    <input
                      autoFocus
                      className="zprojet-input"
                      value={sitNom}
                      autoComplete="off"
                      onChange={e => { setSitNom(e.target.value); setShowSugg(true); }}
                      onFocus={() => setShowSugg(true)}
                      onBlur={() => setTimeout(() => setShowSugg(false), 150)}
                      onKeyDown={e => { if (e.key === 'Enter') confirmEditSit(z); if (e.key === 'Escape') setEditingSitId(null); }}
                      placeholder="Nom de la zone"
                      style={{ width: '100%' }}
                    />
                    {showSugg && suggestions.length > 0 && (
                      <ul style={{
                        position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 300,
                        background: '#fff', border: '1px solid #cbd5e1', borderRadius: 4,
                        margin: 0, padding: 0, listStyle: 'none',
                        maxHeight: 140, overflowY: 'auto',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                      }}>
                        {suggestions.map((s) => (
                          <li
                            key={s}
                            onMouseDown={() => { setSitNom(s); setShowSugg(false); }}
                            style={{
                              padding: '5px 10px', cursor: 'pointer', fontSize: 12,
                              borderBottom: '1px solid #f1f5f9',
                            }}
                            onMouseEnter={e => e.currentTarget.style.background = '#f0f9ff'}
                            onMouseLeave={e => e.currentTarget.style.background = ''}
                          >
                            {s}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <button type="button" className="zprojet-btn-ok" onClick={() => confirmEditSit(z)}>✓</button>
                  <button type="button" className="zprojet-btn-cancel" onClick={() => setEditingSitId(null)}>✕</button>
                </div>
              ) : (
                <div className="zprojet-row" onClick={() => startEditSit(z)} title="Cliquer pour renommer" style={{ cursor: 'pointer' }}>
                  <span className="zprojet-num">{z.numero}</span>
                  <span className="zprojet-nom">{z.nom || `Zone ${z.numero}`}</span>
                  <span className="zprojet-edit-btn">✎</span>
                </div>
              )}
            </li>
          ))}
        </>
      )}
      {hasZones && (
        <>
          {hasSit && <li className="zconstat-label">Zones constat</li>}
          {zones.map((z) => (
            <li key={z.id} className="mz-item">
              <span className="mz-num">{z.numero}</span>
              {editingId === z.id ? (
                <ZoneNomInput
                  valeur={editingNom}
                  suggestions={[
                    ...new Set([
                      ...toutesZonesSituation.map(s => s.nom).filter(Boolean),
                      ...getTypologiesForTitre(constatTitre),
                    ])
                  ]}
                  onChange={setEditingNom}
                  onConfirm={() => { onEditTypologie(z, editingNom.trim() || z.typologie); setEditingId(null); }}
                  onCancel={() => setEditingId(null)}
                />
              ) : (
                <span className="mz-typ" title="Cliquer pour modifier" style={{ cursor: 'pointer' }} onClick={() => { setEditingId(z.id); setEditingNom(z.typologie); }}>{z.typologie}</span>
              )}
              <button className="mz-del" type="button" onClick={() => onDelete(z)}>×</button>
            </li>
          ))}
        </>
      )}
    </ul>
  );
}

// Saisie du nombre total de logements par bâtiment, RESSAISIE À CHAQUE
// CONSTAT. La somme de tous les bâtiments ne doit jamais dépasser
// nbZonesMax (projets.nb_zones_travaux) — validé aussi côté serveur.
//
// NOTE : `valeurs` est un état dérivé des props (batimentsDetectes /
// batimentsConfig) mais éditable par l'utilisateur avant validation.
// Au lieu d'un useEffect qui appelle setValeurs de façon synchrone
// (ce qui déclenche un rendu en cascade), on ajuste l'état PENDANT le
// rendu en comparant une "clé" représentant les props précédentes —
// c'est le pattern recommandé par React pour ce cas précis :
// https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
function BatimentsConfigPanel({ batimentsDetectes, batimentsConfig, onSave, dark }) {
  const [valeurs, setValeurs] = useState({});
  const [cleTraitee, setCleTraitee] = useState(null);

  const cleActuelle = JSON.stringify(batimentsDetectes) + '::' + JSON.stringify(batimentsConfig);
  if (cleActuelle !== cleTraitee) {
    const init = {};
    batimentsDetectes.forEach((bat) => {
      const existant = batimentsConfig.find((b) => b.batiment === bat);
      init[bat] = existant ? String(existant.nb_logements_total) : '';
    });
    setValeurs(init);
    setCleTraitee(cleActuelle);
  }

  if (!batimentsDetectes.length)
    return <p className="panel-empty">Aucun bâtiment détecté sur les plans.</p>;

  const totalConfigure = batimentsConfig.reduce((s, b) => s + Number(b.nb_logements_total || 0), 0);

  return (
    <div style={{ padding: 6 }}>
      {totalConfigure > 0 && (
        <div style={{ fontSize: 11, marginBottom: 10, color: dark ? '#94a3b8' : '#555' }}>
          Total : {totalConfigure} logements
        </div>
      )}
      {batimentsDetectes.map((bat) => {
        const config = batimentsConfig.find((b) => b.batiment === bat);
        const valeurValide = valeurs[bat] && Number(valeurs[bat]) > 0;
        return (
          <div key={bat} style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 3, color: dark ? '#e2e8f0' : '#1e293b' }}>
              {bat}
              {config && <span style={{ color: '#16a34a', fontWeight: 400, marginLeft: 6, fontSize: 11 }}>✓ {config.nb_logements_total}</span>}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                type="number" min={1}
                value={valeurs[bat] || ''}
                onChange={(e) => setValeurs((v) => ({ ...v, [bat]: e.target.value }))}
                placeholder="Nb logements"
                style={{
                  width: 110, fontSize: 12,
                  background: dark ? '#0f172a' : '#fff',
                  color: dark ? '#e2e8f0' : undefined,
                  border: dark ? '1px solid #334155' : '1px solid #d1d5db',
                  borderRadius: 4, padding: '3px 6px',
                }}
              />
              <button type="button"
                onClick={() => onSave(bat, Number(valeurs[bat]))}
                disabled={!valeurValide}
                style={{
                  fontSize: 11, cursor: valeurValide ? 'pointer' : 'not-allowed',
                  background: dark ? '#1e3a5f' : '#1e2a3a',
                  color: '#fff', border: 'none', borderRadius: 4, padding: '3px 10px',
                  opacity: valeurValide ? 1 : 0.4,
                }}
              >
                {config ? 'Modifier' : 'Valider'}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Home({ setActivePage, mode = "projets", selectedConstatId = null, onRetour, userRole, onOuvrirProjet, onOuvrirConstat }) {
  const [leftW,  setLeftW]  = useState(260);
  const [rightW, setRightW] = useState(260);
  const [leftAllPinned,  setLeftAllPinned]  = useState(false);
  const [rightAllPinned, setRightAllPinned] = useState(false);
  const containerRef = useRef(null);

  // Thème dark/light : vient du ThemeContext global (déjà géré par le
  // bouton de Header.jsx), pas d'état local séparé ici.
  const { dark } = useTheme();

  const [constat,       setConstat]       = useState(null);
  const [planActif,     setPlanActif]     = useState(null);
  const [annotations,   setAnnotations]   = useState([]);
  const [annoSelec,     setAnnoSelec]     = useState(null);
  const [modeActif,     setModeActif]     = useState(null);
  const [loadingPlan,   setLoadingPlan]   = useState(false);
  const [generatingPDF, setGeneratingPDF] = useState(false);

  // Données PV mise en eau, PAR GROUPE (un groupe = un bâtiment, sauf si
  // le constat n'a pas/qu'un seul bâtiment auquel cas un seul groupe
  // GROUPE_SANS_BATIMENT est utilisé) — un PDF sera généré par groupe.
  const [pvMiseEnEauParBatiment, setPvMiseEnEauParBatiment] = useState({});
  // Type de PV (sdb / toiture / null) détecté pour chaque groupe/bâtiment,
  // à partir du lot des annotations — calculé juste avant l'ouverture de la
  // modale, utilisé pour n'autoriser la duplication qu'entre bâtiments de
  // même type et pour signaler les onglets incomplets.
  const [typeParGroupe, setTypeParGroupe] = useState({});
  const [modalePVOuverte,    setModalePVOuverte]    = useState(false);
  const [modaleGeneriqueOuverte, setModaleGeneriqueOuverte] = useState(false);
  const [modaleReceptionOuverte, setModaleReceptionOuverte] = useState(false);
  const [modaleGrilleReceptionOuverte, setModaleGrilleReceptionOuverte] = useState(false);
  const [grilleReceptionAnnotationId, setGrilleReceptionAnnotationId] = useState(null);
  const [annotationGrilleReceptionTemporaireId, setAnnotationGrilleReceptionTemporaireId] = useState(null);
  const [logoPV,               setLogoPV]               = useState(null);
  const [zones,           setZones]           = useState([]);
  const [annotationsParPlan, setAnnotationsParPlan] = useState({});
  const [plansProjet,     setPlansProjet]     = useState([]);
  const [echelleGlobale,  setEchelleGlobale]  = useState('');

  const [toutesZonesChantier, setToutesZonesChantier]  = useState([]);

  // Nombre total de logements par bâtiment, RESSAISI À CHAQUE CONSTAT.
  // C'est ce nombre qui plafonne les zones DU bâtiment concerné, EN PLUS
  // du plafond global du chantier ci-dessus.
  const [batimentsConfig, setBatimentsConfig] = useState([]);

  const [mobilePanel, setMobilePanel] = useState(null); // 'plans' | 'outils' | 'remarques' | null

  const isConstats     = mode === "constats";
  const constatOuvert  = isConstats && !!selectedConstatId;
  const panelsDisabled = !constatOuvert;

  // Récents depuis la base
  const [recents, setRecents] = useState([]);
  useEffect(() => {
    if (constatOuvert) return;
    const service = isConstats ? constatService.obtenirTous() : projetService.obtenirTous();
    service
      .then(res => {
        const items = (res.data || [])
          .sort((a, b) => new Date(b.updated_at || b.created_at) - new Date(a.updated_at || a.created_at))
          .slice(0, 7);
        setRecents(items);
      })
      .catch(() => {});
  }, [isConstats, constatOuvert]);

  const getMax = useCallback((otherW) => {
    if (!containerRef.current) return 400;
    const total    = containerRef.current.offsetWidth;
    const byRatio  = Math.floor(total * SIDEBAR_MAX_RATIO);
    const byCenter = Math.floor(total - 8 - otherW - total * CENTER_MIN_RATIO);
    return Math.max(SIDEBAR_MIN, Math.min(byRatio, byCenter));
  }, []);

  // Reset synchrone de l'état quand selectedConstatId passe à "aucun
  // constat" (fermeture) — ajusté PENDANT le rendu (pattern recommandé
  // par React : https://react.dev/learn/you-might-not-need-an-effect),
  // pas dans un effect, pour éviter le rendu en cascade.
  const prevSelectedConstatIdRef = useRef(selectedConstatId);
  if (prevSelectedConstatIdRef.current !== selectedConstatId) {
    prevSelectedConstatIdRef.current = selectedConstatId;
    if (!selectedConstatId) {
      setConstat(null);
      setPlanActif(null);
      setAnnotations([]);
      setAnnoSelec(null);
      setModeActif(null);
      setPvMiseEnEauParBatiment({});
      setToutesZonesChantier([]);
      setBatimentsConfig([]);
      setAnnotationsParPlan({});
      setPlansProjet([]);
      setEchelleGlobale('');
      setPlansProjet([]);
    }
  }

  // Filtre les annotations "fantômes" créées automatiquement par l'ancienne
  // synchronisation backend : liées à une zone, sans texte de remarque ET
  // sans photos. Ces annotations vides ne doivent pas apparaître sur le plan —
  // le pin ne doit exister que si l'utilisateur a explicitement saisi quelque chose.
  const filtrerAnnotationsFantomes = (annos) =>
    annos.filter((a) => {
      if (!a.zone_id && !a.situation_zone_id) return true; // annotation libre → toujours garder
      const aRemarque = a.remarque && a.remarque.trim() !== "";
      const aPhotos   = Array.isArray(a.photos) && a.photos.length > 0;
      return aRemarque || aPhotos || a.descriptions_personnalisees;
    });

  const chargerAnnotations = useCallback(async (constatId, planId) => {
    try {
      const res  = await api.get(`/constats/${constatId}/plans/${planId}/annotations`);
      const data = filtrerAnnotationsFantomes(res.data.success ? res.data.data : []);
      setAnnotations(data);
      setAnnotationsParPlan(prev => ({ ...prev, [planId]: data }));
    } catch (err) {
      console.error("Erreur annotations:", err);
      setAnnotations([]);
    }
  }, []);

  const chargerConstat = useCallback(async (id) => {
    try {
      setLoadingPlan(true);
      const data = await constatService.obtenirParId(id);
      if (data.success) {
        setConstat(data.data);

        // Total de zones du chantier, tous bâtiments/plans confondus.
        // Gardé en variable locale (pas seulement le state) pour pouvoir
        // filtrer immédiatement plus bas sans dépendre d'un state pas
        // encore commité (les setState sont asynchrones/batchés).
        let zonesChantier = [];
        try {
          const zonesRes = await api.get(`/constats/${id}/zones`);
          zonesChantier = zonesRes.data.success ? zonesRes.data.data : [];
        } catch (err) {
          console.error("Erreur chargement zones chantier:", err);
        }
        setToutesZonesChantier(zonesChantier);

        // Config des bâtiments (plafonds par bâtiment)
        try {
          const batRes = await batimentService.obtenirParConstat(id);
          setBatimentsConfig(batRes.success ? batRes.data : []);
        } catch (err) {
          console.error("Erreur chargement config bâtiments:", err);
          setBatimentsConfig([]);
        }

        // Annotations de TOUS les plans en UN SEUL appel — sert à la fois
        // pour ZonesParBatiment et de cache pour changerPlan() (évite un
        // aller-retour réseau à chaque clic sur un plan).
        let annotationsMap = {};
        try {
          const plansData = await constatService.obtenirPlansAvecAnnotations(id);
          if (plansData.success) {
            plansData.data.forEach(p => {
              annotationsMap[p.id] = filtrerAnnotationsFantomes(p.annotations || []);
            });
            setAnnotationsParPlan(annotationsMap);
          }
        } catch (err) {
          console.error('Erreur chargement annotations tous plans:', err);
        }

        if (data.data.plans?.length > 0) {
          const premier = data.data.plans.find(p => p.cropped_image) || data.data.plans[0];
          setPlanActif(premier);
          setAnnotations(annotationsMap[premier.id] || []);
          setZones(zonesChantier.filter((z) => z.plan_id === premier.id));
        } else {
          setPlanActif(null);
          setAnnotations([]);
        }
        // Charger tous les plans du projet pour la sidebar
        try {
          const projetRes = await projetService.obtenirParId(data.data.projet_id);
          setPlansProjet(projetRes.data?.plans || []);
          setEchelleGlobale(projetRes.data?.echelleGlobale || projetRes.data?.echelle_globale || '');
        } catch { setPlansProjet([]); setEchelleGlobale(''); }
      }
    } catch (err) {
      console.error("❌ Erreur chargement constat :", err);
    } finally {
      setLoadingPlan(false);
    }
  }, []);

  // Chargement des données du constat (appel API) : ceci reste un
  // effect, car c'est une vraie synchronisation avec un système externe
  // (le serveur), contrairement au reset ci-dessus.
  useEffect(() => {
    if (!selectedConstatId) return;
    let ignore = false;

    Promise.resolve().then(() => {
      if (!ignore) chargerConstat(selectedConstatId);
    });

  return () => { ignore = true; };
}, [selectedConstatId, chargerConstat]);
  // NOTE : les zones "projet" (situation) vivent uniquement dans
  // plans.plan_situation (JSON), déjà présent dans chaque `plan` reçu via
  // constat.plans — pas besoin d'un state/cache séparé ni d'un appel réseau
  // dédié (l'ancienne route /zones-situation ne faisait que relire ce même
  // champ). On le parse directement à la demande.
  const parseSituationZones = (plan) => {
    if (!plan) return [];
    const raw = plan?.plan_situation || plan?.planSituation;
    if (!raw) return [];
    try { return typeof raw === 'string' ? JSON.parse(raw) : raw; }
    catch { return []; }
  };

  const zonesSituation = parseSituationZones(planActif);

  const handleClickSituationZone = (x, y, nomZone, situationZoneId) => {
    // Nettoyer toute annotation temporaire précédente non sauvegardée
    setAnnotations((prev) => prev.filter((a) => !a.isTemp));
    const nextNum = annotations.filter((a) => !a.isTemp).length + 1;
    const temp = {
      id:               `temp_${Date.now()}`,
      x, y,
      numero:           nextNum,
      statut:           "À corriger",
      remarque:         "",
      lot:              nomZone || "",
      isTemp:           true,
      situationZoneNom: nomZone || "",
      situation_zone_id: situationZoneId || null,
    };
    setAnnotations((prev) => [...prev, temp]);
    setAnnoSelec(temp);
    if (isReceptionPV(constat?.titre_constat)) {
      ouvrirGrilleReception(temp);
    }
  };

  // Changement de plan : purement local (0 appel réseau dans le cas
  // normal). Annotations et zones "constat" de TOUS les plans sont déjà en
  // mémoire depuis l'ouverture du constat (annotationsParPlan /
  // toutesZonesChantier) — on filtre au lieu de re-fetcher, ce qui rend le
  // changement de plan instantané au lieu d'attendre 3 requêtes à chaque clic.
  const changerPlan = (plan) => {
    setPlanActif(plan);
    setAnnoSelec(null);
    setModeActif(null);

    const annosCache = annotationsParPlan[plan.id];
    if (annosCache) {
      setAnnotations(annosCache);
    } else {
      // Filet de sécurité : plan ajouté après le chargement initial du
      // constat, donc absent du cache — on va le chercher dans ce cas précis.
      setAnnotations([]);
      chargerAnnotations(selectedConstatId, plan.id);
    }

    setZones(toutesZonesChantier.filter((z) => z.plan_id === plan.id));
  };

  const toggleMode = (modeId) => {
    setModeActif((prev) => (prev === modeId ? null : modeId));
    setAnnoSelec(null);
  };

  const handleClickPlan = (x, y, zoneId = null, lot = "", annoExistante = null) => {
    // Si une annotation existante est passée (zone déjà annotée),
    // on la sélectionne directement pour édition.
    if (annoExistante) {
      setAnnoSelec(annoExistante);
      if (isReceptionPV(constat?.titre_constat)) {
        ouvrirGrilleReception(annoExistante);
      }
      return;
    }

    // Si une annotation temporaire était sélectionnée et non sauvegardée,
    // on la retire avant d'en créer une nouvelle.
    setAnnotations((prev) => prev.filter((a) => !a.isTemp));

    // Vérifier si le clic est dans une zone qui a déjà une annotation
    const zoneOccupee = zones.find((z) =>
      x >= z.x && x <= z.x + z.width &&
      y >= z.y && y <= z.y + z.height &&
      annotations.some((a) => a.zone_id === z.id)
    );
    if (zoneOccupee) {
      alert(`La zone ${zoneOccupee.numero} a déjà une annotation.`);
      return;
    }
    const nextNum = annotations.filter((a) => !a.isTemp).length + 1;
    const temp = {
      id:       `temp_${Date.now()}`,
      x, y,
      numero:   nextNum,
      statut:   "À corriger",
      remarque: "",
      lot,
      isTemp:   true,
      ...(zoneId ? { zone_id: zoneId } : {}),
    };
    setAnnotations((prev) => [...prev, temp]);
    setAnnoSelec(temp);
    if (isReceptionPV(constat?.titre_constat) && (zoneId || lot)) {
      ouvrirGrilleReception(temp);
    }
  };

  const handleClickAnno = (anno) => {
    setAnnoSelec(anno);
    if (isReceptionPV(constat?.titre_constat)) {
      ouvrirGrilleReception(anno);
    }
  };

  // Fermeture du panneau/modale de remarque : si l'annotation était encore
  // temporaire (isTemp = jamais sauvegardée), on la retire du plan pour ne
  // pas laisser un pin sans remarque avec un numéro affiché.
  const handleFermerRemarque = () => {
    setAnnoSelec((prev) => {
      if (prev?.isTemp) {
        setAnnotations((annos) => annos.filter((a) => a.id !== prev.id));
      }
      return null;
    });
  };

  const handleMoveAnno = async (annoId, newX, newY) => {
    // Une annotation liée à une zone ne peut pas être déplacée
    const anno = annotations.find((a) => a.id === annoId);
    if (anno?.zone_id) return;
    setAnnotations((prev) =>
      prev.map((a) => (a.id === annoId ? { ...a, x: newX, y: newY } : a))
    );
    if (!String(annoId).startsWith("temp_")) {
      try {
        const anno = annotations.find((a) => a.id === annoId);
        if (!anno) return;
        await api.put(
          `/constats/${selectedConstatId}/annotations/${annoId}`,
          {
            x:        newX,
            y:        newY,
            remarque: anno.remarque,
            statut:   anno.statut,
            lot:      anno.lot,
            couleur:  "#ef4444",
          }
        );
      } catch (err) {
        console.error("Erreur déplacement:", err);
      }
    }
  };

  const handleDeleteAnnoFromPlan = async (anno) => {
    const msg = anno.zone_id
      ? `Supprimer l'annotation ${anno.numero} et sa zone liée ?`
      : `Supprimer l'annotation numéro : ${anno.numero} ?`;
    if (!window.confirm(msg)) return;
    try {
      if (!String(anno.id).startsWith("temp_")) {
        await api.delete(`/constats/${selectedConstatId}/annotations/${anno.id}`);
      }
      // Si l'annotation est liée à une zone, supprimer aussi la zone
      if (anno.zone_id) {
        const zone = zones.find((z) => z.id === anno.zone_id);
        if (zone) {
          try {
            await zoneService.supprimer(selectedConstatId, planActif.id, zone.id);
          } catch (err) {
            console.error("Erreur suppression zone liée:", err);
          }
          setZones((prev) => prev.filter((z) => z.id !== zone.id));
          setToutesZonesChantier((prev) => prev.filter((z) => z.id !== zone.id));
        }
      }
      handleDeleteAnno(anno.id);
    } catch (err) {
      console.error("Erreur suppression annotation:", err);
      alert("Erreur lors de la suppression");
    }
  };

  const handleDeleteAnno = (annoId) => {
    const filtered = annotations
      .filter((a) => a.id !== annoId)
      .map((a, i) => ({ ...a, numero: i + 1 }));
    setAnnotations(filtered);
    setAnnoSelec(null);
  };

  const handleSaveAnno = (saved, oldId) => {
    setAnnotations((prev) => prev.map((a) => (a.id === oldId ? { ...saved } : a)));
    setAnnotationsParPlan(prev => ({
      ...prev,
      [planActif?.id]: (prev[planActif?.id] || []).map(a => a.id === oldId ? { ...saved } : a),
    }));
    setAnnoSelec(saved);
  };

  // Retourne { count, max } de zones pour un bâtiment donné, tous
  // niveaux/plans de ce bâtiment confondus.
  const getZonesBatimentInfo = useCallback(
    (batiment) => {
      if (!batiment) return { count: 0, max: null };
      const idsPlansBatiment = new Set(
        (constat?.plans || []).filter((p) => p.batiment === batiment).map((p) => p.id)
      );
      const count = toutesZonesChantier.filter((z) => idsPlansBatiment.has(z.plan_id)).length;
      const config = batimentsConfig.find((b) => b.batiment === batiment);
      const max = config ? Number(config.nb_logements_total) : null;
      return { count, max };
    },
    [constat, toutesZonesChantier, batimentsConfig]
  );

  // NOTE : le dernier paramètre `mesures` remplace l'ancien `accessoires`
  // (tableau libre nom/valeur/unité). Il s'agit maintenant de l'objet
  // `mesures` calculé automatiquement par ZonePopup (ZoneLayer.jsx), au
  // même format que celui produit côté ProjetFormPlans (voir
  // construireMesuresFinales dans utils/mesuresTypologies.js) : c'est ce
  // format que lit tempsTacheController.js (aplatirMesures) pour calculer
  // le temps de tâche.
  //
  // ⚠️ zoneService.ajouter (services/api.js, non fourni ici) et la route
  // backend correspondante (probablement POST /constats/:id/plans/:planId/zones)
  // doivent être vérifiées : elles doivent accepter ce `mesures` (JSON) et
  // l'enregistrer dans la colonne `zones.mesures` — la même colonne que lit
  // getZonesParProjet côté tempsTacheController.js. Si elles enregistraient
  // jusqu'ici l'ancien `accessoires` sous un autre nom de colonne/format, il
  // faut adapter ce point pour que le temps de tâche voie ces zones.
  const handleCreateZone = async (typologie, x, y, width, height, centerX, centerY, _cb, points, numeroReference, surface, perimetre, mesures) => {
    const batimentActif = planActif?.batiment;

    const idsPlansBatiment = new Set(
      (constat?.plans || []).filter((p) => p.batiment === batimentActif).map((p) => p.id)
    );
    const zonesBatiment = toutesZonesChantier.filter((z) => idsPlansBatiment.has(z.plan_id));

    const referenceNumero = String(numeroReference || "").trim();
    const numerosExistants = zonesBatiment.map(z => parseInt(z.numero)).filter(n => !isNaN(n));
    const trimmedNumero = referenceNumero || String(numerosExistants.length > 0 ? Math.max(...numerosExistants) + 1 : 1);

    try {
      const res = await zoneService.ajouter(selectedConstatId, planActif.id, trimmedNumero, typologie, x, y, width, height, points, trimmedNumero, surface, perimetre, mesures);
      const nouvelleZone = res.data;
      setZones((prev) => [...prev, nouvelleZone]);
      setToutesZonesChantier((prev) => [...prev, nouvelleZone]);
      // Zone créée — pas d'ouverture automatique de la modale.
      // L'utilisateur cliquera la zone plus tard pour ajouter une remarque.
    } catch (err) {
      console.error("Erreur création zone :", err);
      const messageServeur = err?.response?.data?.message || err?.response?.data?.error || "";
      alert(messageServeur || "Erreur lors de la création de la zone.");
    }
  };

  const handleEditTypologieZone = async (zoneOuId, nouvelleTypologie) => {
    // Accepte soit un objet zone, soit un zoneId directement (depuis RemarquePanel)
    const zone = typeof zoneOuId === 'object' ? zoneOuId : zones.find(z => z.id === zoneOuId);
    if (!zone || !nouvelleTypologie.trim() || nouvelleTypologie === zone.typologie) return;
    const ancienneTypologie = zone.typologie;
    try {
      await zoneService.mettreAJour(selectedConstatId, planActif.id, zone.id, { typologie: nouvelleTypologie });
      const maj = z => z.id === zone.id ? { ...z, typologie: nouvelleTypologie } : z;
      setZones(prev => prev.map(maj));
      setToutesZonesChantier(prev => prev.map(maj));

      // Répercute le renommage sur le `lot` de l'annotation liée à cette
      // zone (créée automatiquement dans handleCreateZone avec
      // lot = ancienne typologie), sinon ZonesParBatiment continue de
      // matcher sur l'ancien nom et la zone paraît "non marquée".
      setAnnotations(prev => prev.map(a =>
        a.zone_id === zone.id ? { ...a, lot: nouvelleTypologie } : a
      ));
      setAnnotationsParPlan(prev => {
        const planId = planActif?.id;
        if (!planId || !prev[planId]) return prev;
        return {
          ...prev,
          [planId]: prev[planId].map(a => a.zone_id === zone.id ? { ...a, lot: nouvelleTypologie } : a),
        };
      });
      setAnnoSelec(prev => prev?.zone_id === zone.id ? { ...prev, lot: nouvelleTypologie } : prev);

      // Synchronise la zone de situation du plan actif dont le nom correspond
      const zonesActuelles = parseSituationZones(planActif);
      const sitZone = zonesActuelles.find(z => z.nom === ancienneTypologie);
      if (sitZone) {
        const mises = zonesActuelles.map(z =>
          z.id === sitZone.id ? { ...z, nom: nouvelleTypologie } : z
        );
        try {
          await api.put(`/constats/${selectedConstatId}/plans/${planActif.id}/situation`, { plan_situation: JSON.stringify(mises) });
          const sitStr = JSON.stringify(mises);
          setConstat(prev => ({
            ...prev,
            plans: prev.plans.map(p => p.id === planActif.id ? { ...p, plan_situation: sitStr } : p),
          }));
          setPlanActif(prev => ({ ...prev, plan_situation: sitStr }));
        } catch (err) {
          console.error('Erreur sync zone situation:', err);
        }
      }
    } catch (err) {
      console.error("Erreur modification typologie:", err);
    }
  };

  // Modification d'une zone de situation (nom / nb) — met à jour plan_situation du plan actif
  const handleEditSituationZone = useCallback(async (zone, nouveauNom, nouveauNb) => {
    if (!planActif) return;
    const zonesActuelles = parseSituationZones(planActif);
    const mises = zonesActuelles.map(z =>
      z.id === zone.id ? { ...z, nom: nouveauNom, nb: nouveauNb } : z
    );
    try {
      await api.put(`/constats/${selectedConstatId}/plans/${planActif.id}/situation`, { plan_situation: JSON.stringify(mises) });
      const sitStr = JSON.stringify(mises);
      setConstat(prev => ({
        ...prev,
        plans: prev.plans.map(p =>
          p.id === planActif.id ? { ...p, plan_situation: sitStr } : p
        ),
      }));
      setPlanActif(prev => ({ ...prev, plan_situation: sitStr }));
      // Mettre à jour situationZoneNom dans les annotations qui portaient l'ancien nom
      if (zone.nom !== nouveauNom) {
        setAnnotations(prev => prev.map(a =>
          a.situationZoneNom === zone.nom ? { ...a, situationZoneNom: nouveauNom, lot: nouveauNom } : a
        ));
        setAnnoSelec(prev => prev?.situationZoneNom === zone.nom
          ? { ...prev, situationZoneNom: nouveauNom, lot: nouveauNom }
          : prev
        );
      }
    } catch (err) {
      console.error('Erreur modification zone situation:', err);
    }
  }, [planActif, selectedConstatId]);
  const handleDeleteSituationZone = useCallback(async (zone) => {
    if (!planActif) return;
    const zonesActuelles = parseSituationZones(planActif);
    const mises = zonesActuelles.filter(z => z.id !== zone.id);
    try {
      await api.put(`/constats/${selectedConstatId}/plans/${planActif.id}/situation`, { plan_situation: JSON.stringify(mises) });
      const sitStr = JSON.stringify(mises);
      setConstat(prev => ({ ...prev, plans: prev.plans.map(p => p.id === planActif.id ? { ...p, plan_situation: sitStr } : p) }));
      setPlanActif(prev => ({ ...prev, plan_situation: sitStr }));
      // Supprimer l'annotation liée (situationZoneNom === zone.nom)
      const annoLiee = annotations.find(a => a.situationZoneNom === zone.nom);
      if (annoLiee) {
        if (!String(annoLiee.id).startsWith('temp_'))
          await api.delete(`/constats/${selectedConstatId}/annotations/${annoLiee.id}`);
        setAnnotations(prev => prev.filter(a => a.id !== annoLiee.id).map((a, i) => ({ ...a, numero: i + 1 })));
        setAnnoSelec(prev => prev?.id === annoLiee.id ? null : prev);
      }
    } catch (err) {
      console.error('Erreur suppression zone situation:', err);
    }
  }, [planActif, selectedConstatId, annotations]);

  const handleDeleteZone = async (zone) => {
    try {
      await zoneService.supprimer(selectedConstatId, planActif.id, zone.id);
      setZones((prev) => prev.filter((z) => z.id !== zone.id));
      setToutesZonesChantier((prev) => prev.filter((z) => z.id !== zone.id));

      // ── Supprimer l'annotation liée à cette zone ─────────────────
      const annoLiee = annotations.find((a) => a.zone_id === zone.id);
      if (annoLiee) {
        if (!String(annoLiee.id).startsWith("temp_")) {
          try {
            await api.delete(`/constats/${selectedConstatId}/annotations/${annoLiee.id}`);
          } catch (err) {
            console.error("Erreur suppression annotation liée:", err);
          }
        }
        setAnnotations((prev) => {
          const filtered = prev.filter((a) => a.zone_id !== zone.id);
          return filtered.map((a, i) => ({ ...a, numero: i + 1 }));
        });
        setAnnoSelec((prev) => (prev?.zone_id === zone.id ? null : prev));
      }
    } catch (err) {
      console.error("Erreur suppression zone :", err);
    }
  };

  const handleSaveBatimentConfig = async (batiment, nbLogementsTotal) => {
    try {
      const res = await batimentService.definir(selectedConstatId, batiment, nbLogementsTotal);
      if (res.success) {
        setBatimentsConfig((prev) => [...prev.filter((b) => b.batiment !== batiment), res.data]);
      } else {
        alert(res.message || "Erreur lors de l'enregistrement.");
      }
    } catch (err) {
      console.error("Erreur sauvegarde config bâtiment:", err);
      const messageServeur = err?.response?.data?.message || "";
      alert(messageServeur || "Erreur lors de l'enregistrement du nombre de logements.");
    }
  };

  const chargerLibs = async () => {
    const charger = (src, check) => check ? Promise.resolve() : new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res;
      s.onerror = () => rej(new Error(`Impossible de charger ${src}`));
      document.head.appendChild(s);
    });
    await charger(
      'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
      window.html2canvas
    );
    await charger(
      'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
      window.jspdf
    );
  };

  const exporterPDF = async (html, suffixe = "") => {
    await chargerLibs();
    const filename = `PV_${constat?.titre_constat}_${constat?.projet_nom}${suffixe}`
      .replace(/[^a-zA-Z0-9_\-.]/g, "_");
    const nomFichier = `${filename}.pdf`;

    // Monter le HTML dans un iframe caché pour l'isolation du rendu
    const iframe = document.createElement('iframe');
    iframe.style.cssText = 'position:fixed;left:-9999px;top:0;width:794px;height:1123px;border:none;visibility:hidden';
    document.body.appendChild(iframe);
    try {
      iframe.contentDocument.open();
      iframe.contentDocument.write(html);
      iframe.contentDocument.close();
      // Attendre que les images soient chargées
      await new Promise(r => setTimeout(r, 800));
      await Promise.all(
        [...iframe.contentDocument.images].map(img =>
          img.complete ? Promise.resolve() : new Promise(r => { img.onload = r; img.onerror = r; })
        )
      );

      const pages = [...iframe.contentDocument.querySelectorAll('.page')];
      if (!pages.length) throw new Error('Aucune page trouvée dans le HTML');

      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
      const A4_W = 210, A4_H = 297;

      for (let i = 0; i < pages.length; i++) {
        const canvas = await window.html2canvas(pages[i], {
          scale: 2,
          useCORS: true,
          logging: false,
          width: 794,
          windowWidth: 794,
        });
        const imgData = canvas.toDataURL('image/jpeg', 0.92);
        const ratio   = Math.min(A4_W / canvas.width, A4_H / canvas.height);
        const w = canvas.width  * ratio;
        const h = canvas.height * ratio;
        if (i > 0) pdf.addPage();
        pdf.addImage(imgData, 'JPEG', (A4_W - w) / 2, 0, w, h);
      }

      const blob = pdf.output('blob');
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href = url; a.download = nomFichier; a.click();
      URL.revokeObjectURL(url);

      // Sauvegarde automatique + notification fin de PV
      if (selectedConstatId) {
        try {
          const fichier = new File([blob], nomFichier, { type: 'application/pdf' });
          await documentService.uploader(selectedConstatId, fichier);
          await constatService.finaliser(selectedConstatId);
        } catch (err) {
          console.warn('Sauvegarde auto PDF échouée :', err);
        }
      }
    } finally {
      document.body.removeChild(iframe);
    }
  };

  // Générateurs autres que mise en eau
  const GENERATEURS = {
    "PV d'autocontrôle":  genererPVAutocontrole,
    "PV fumigène":        genererPVFumigene,
    "Levée des réserves": genererPVLeveeReserves,
    "PV de Réception":          genererPVLeveeReserves,
    "OPR":                genererPVOPR,
    "Quitus Travaux":     genererQuitusT,
    "Quitus GPA":         genererQuitusGPA,
  };

  const lancerGenerationPDFGenerique = async (pvData, logoEffectif) => {
    try {
      setGeneratingPDF(true);
      const data = await constatService.obtenirPlansAvecAnnotations(selectedConstatId);
      if (!data.success) throw new Error("Impossible de charger les données du constat");
      const generateur = GENERATEURS[constat?.titre_constat];
      const logoUtilise = logoEffectif || logoPV || constat?.logo_maitre_douvrage;
      // Injection automatique des données du constat pour le Quitus Travaux
      const pvDataEnrichi = constat?.titre_constat === "Quitus Travaux"
        ? {
            ...pvData,
            operation: constat.projet_nom || "",
            batiment:  planActif?.batiment || "",
            niveau:    planActif?.niveau   || "",
          }
        : pvData;
      const html = generateur
        ? generateur(constat, data.data, pvDataEnrichi, logoUtilise)
        : genererPVHTML(constat, data.data, pvDataEnrichi, [], batimentsConfig, null, logoUtilise);
      await exporterPDF(html);
    } catch (err) {
      console.error("Erreur génération PDF :", err);
      alert("Erreur lors de la génération du PDF");
    } finally {
      setGeneratingPDF(false);
      setModaleGeneriqueOuverte(false);
      setModaleReceptionOuverte(false);
    }
  };

  const lancerGenerationPDFReception = async (pvData, logoEffectif) => {
    await lancerGenerationPDFGenerique({
      ...pvData,
      decision: pvData?.decision ?? pvData?.decisionReception ?? "avec_reserves",
    }, logoEffectif || logoPV || logoETC);
  };

  // Groupes du PV mise en eau : un par bâtiment détecté sur le constat,
  // ou un groupe unique si aucun bâtiment n'est défini.
  const batimentsDetectes = [
    ...new Set((constat?.plans || []).map((p) => p.batiment).filter(Boolean)),
  ];
  const groupesPV = batimentsDetectes.length > 0
    ? batimentsDetectes.map((b) => ({ key: b, label: b }))
    : [{ key: GROUPE_SANS_BATIMENT, label: constat?.titre_constat || "Constat" }];

  // Génération PV mise en eau : UN PDF PAR GROUPE (bâtiment) sélectionné.
  // `groupesSelectionnes` : tableau de clés de groupes à exporter, ou null = tous.
  // `modeExport` : "batiment" (défaut) ou "lot" (un PDF par logement/zone).
  const lancerGenerationPDFMultiBatiment = async (pvDataParGroupe, groupesSelectionnes = null, modeExport = "batiment") => {
    try {
      setGeneratingPDF(true);
      const [data, zonesRes] = await Promise.all([
        constatService.obtenirPlansAvecAnnotations(selectedConstatId),
        api.get(`/constats/${selectedConstatId}/zones`),
      ]);
      if (!data.success) throw new Error("Impossible de charger les données du constat");
      const toutesZones = zonesRes.data?.data || [];
      await chargerLibs();

      // Filtrer les groupes à exporter
      const groupesAExporter = groupesSelectionnes
        ? groupesPV.filter((g) => groupesSelectionnes.includes(g.key))
        : groupesPV;
      const plusieursGroupes = groupesAExporter.length > 1;

      for (const groupe of groupesAExporter) {
        const plansGroupe  = groupe.key === GROUPE_SANS_BATIMENT ? data.data : data.data.filter((p) => p.batiment === groupe.key);
        const zonesGroupe  = groupe.key === GROUPE_SANS_BATIMENT ? toutesZones : toutesZones.filter((z) => plansGroupe.some((p) => p.id === z.plan_id));
        const configGroupe = groupe.key === GROUPE_SANS_BATIMENT ? batimentsConfig : batimentsConfig.filter((b) => b.batiment === groupe.key);
        const pvData       = pvDataParGroupe[groupe.key] || {};
        const batimentLabel = plusieursGroupes ? groupe.label : null;

        if (modeExport === "lot") {
          // ── Mode par lot : un PDF par zone/logement ──────────────────────
          const zonesTries = [...zonesGroupe].sort((a, b) => {
            const na = parseInt(a.numero_lot || a.numero) || 0;
            const nb = parseInt(b.numero_lot || b.numero) || 0;
            return na - nb || String(a.numero_lot || a.numero).localeCompare(String(b.numero_lot || b.numero));
          });

          for (const zone of zonesTries) {
            const numeroLot = zone.numero_lot || zone.numero || String(zone.id);
            const html = genererPVHTMLParLot(
              constat, plansGroupe, pvData, zonesGroupe, configGroupe,
              batimentLabel, logoPV || constat?.logo_maitre_douvrage, zone
            );
            const suffixe = `${batimentLabel ? `_${batimentLabel}` : ""}_Lot${numeroLot}`;
            await exporterPDF(html, suffixe);
          }
        } else if (modeExport === "niveau") {
          // ── Mode par niveau : un PDF par niveau présent dans ce groupe ───
          const niveaux = [...new Set(plansGroupe.map((p) => p.niveau || ""))];
          // Trier : valeur vide en dernier, puis ordre naturel
          niveaux.sort((a, b) => {
            if (!a) return 1; if (!b) return -1;
            return a.localeCompare(b, "fr", { numeric: true });
          });

          for (const niveau of niveaux) {
            const resultats = genererPVHTMLParNiveau(
              constat, plansGroupe, pvData, zonesGroupe, configGroupe,
              batimentLabel, logoPV || constat?.logo_maitre_douvrage, niveau
            );
            const niveauSuffixe = niveau ? `_${niveau.replace(/\s+/g, "")}` : "_SansNiveau";
            for (const { html, typeLibelle } of resultats) {
              const typeSuffixe = resultats.length > 1 ? `_${typeLibelle.replace(/\s+/g, "")}` : "";
              const suffixe = `${batimentLabel ? `_${batimentLabel}` : ""}${niveauSuffixe}${typeSuffixe}`;
              await exporterPDF(html, suffixe);
            }
          }
        } else {
          // ── Mode par bâtiment (défaut) ────────────────────────────────────
          const detection = detecterTypeMiseEnEau(plansGroupe);
          const typesPresents = detection.types || [detection.type];

          for (const typeFiltre of typesPresents) {
            const suffixeType = typeFiltre === "toiture" ? "_Toiture" : typeFiltre === "jardin" ? "_Jardin" : "_SalleBains";
            const html = genererPVHTML(
              constat,
              plansGroupe,
              pvData,
              zonesGroupe,
              configGroupe,
              batimentLabel,
              logoPV || constat?.logo_maitre_douvrage,
              typesPresents.length > 1 ? typeFiltre : null
            );
            await exporterPDF(html, `${batimentLabel ? `_${batimentLabel}` : ""}${typesPresents.length > 1 ? suffixeType : ""}`);
          }
        }
      }
    } catch (err) {
      console.error("Erreur génération PDF :", err);
      alert("Erreur lors de la génération du PDF");
    } finally {
      setGeneratingPDF(false);
      setModalePVOuverte(false);
    }
  };

  // Calcule les zones de référence (situation si définies, sinon constat)
  // et vérifie que chacune a au moins une annotation sauvegardée.
  const verifierZonesCompletes = () => {
    const tousPlans = constat?.plans || [];
    const zonesSit = tousPlans.flatMap(p => parseSituationZones(p));
    if (zonesSit.length > 0) {
      const annosSauvees = Object.values(annotationsParPlan).flat().filter(a => !String(a.id).startsWith('temp_'));
      const idsSitTraitees = new Set(annosSauvees.map(a => a.situation_zone_id).filter(Boolean));
      const manquantes = zonesSit.filter(z => !idsSitTraitees.has(z.id));
      return { ok: true, manquantes, type: 'situation', total: zonesSit.length };
    }
    if (toutesZonesChantier.length > 0) {
      const annosSauvees = Object.values(annotationsParPlan).flat().filter(a => !String(a.id).startsWith('temp_'));
      const idsZonesTraitees = new Set(annosSauvees.map(a => a.zone_id).filter(Boolean));
      const manquantes = toutesZonesChantier.filter(z => !idsZonesTraitees.has(z.id));
      return { ok: true, manquantes, type: 'constat', total: toutesZonesChantier.length };
    }
    return { ok: true, manquantes: [], type: null, total: 0 };
  };

  const isReceptionPV = (titre) => titre === "PV de Réception" || titre === "Levée des réserves";

  const ouvrirGrilleReception = (annotation) => {
    if (!annotation?.id) {
      alert("Sélectionnez d’abord une annotation pour ouvrir la grille de réception.");
      return;
    }

    if (annotation.isTemp) {
      api.post(`/constats/${selectedConstatId}/plans/${planActif.id}/annotations`, {
        x: annotation.x,
        y: annotation.y,
        numero: annotation.numero,
        remarque: annotation.remarque || "",
        statut: annotation.statut || "À corriger",
        lot: annotation.situationZoneNom || annotation.lot || "",
        couleur: annotation.couleur || "#ef4444",
        zone_id: annotation.zone_id || null,
      }).then((response) => {
        const saved = response.data?.data;
        if (!saved?.id || String(saved.id).startsWith("temp_")) {
          throw new Error("L’API n’a pas renvoyé d’identifiant d’annotation valide.");
        }
        const annotationEnregistree = {
          ...saved,
          zone_id: annotation.zone_id || null,
          situation_zone_id: annotation.situation_zone_id || null,
          situationZoneNom: annotation.situationZoneNom || "",
        };
        setAnnotations((prev) => prev.map((item) => item.id === annotation.id ? annotationEnregistree : item));
        setAnnotationsParPlan((prev) => ({
          ...prev,
          [planActif.id]: (prev[planActif.id] || []).some((item) => item.id === annotation.id)
            ? prev[planActif.id].map((item) => item.id === annotation.id ? annotationEnregistree : item)
            : [...(prev[planActif.id] || []), annotationEnregistree],
        }));
        setAnnoSelec(annotationEnregistree);
        setGrilleReceptionAnnotationId(annotationEnregistree.id);
        setAnnotationGrilleReceptionTemporaireId(annotationEnregistree.id);
        setModaleGrilleReceptionOuverte(true);
      }).catch((err) => {
        console.error("Erreur création de l’annotation de réception:", err);
        setAnnotations((prev) => prev.filter((item) => item.id !== annotation.id));
        setAnnoSelec(null);
        alert(err.response?.data?.message || "Impossible d’enregistrer l’annotation avant d’ouvrir la grille.");
      });
      return;
    }

    setGrilleReceptionAnnotationId(annotation.id);
    setModaleGrilleReceptionOuverte(true);
  };

  const fermerGrilleReception = async () => {
    const annotationId = annotationGrilleReceptionTemporaireId;
    setModaleGrilleReceptionOuverte(false);
    setGrilleReceptionAnnotationId(null);
    setAnnotationGrilleReceptionTemporaireId(null);

    if (!annotationId) return;

    setAnnotations((prev) => prev.filter((item) => item.id !== annotationId));
    setAnnotationsParPlan((prev) => ({
      ...prev,
      [planActif.id]: (prev[planActif.id] || []).filter((item) => item.id !== annotationId),
    }));
    setAnnoSelec((prev) => (prev?.id === annotationId ? null : prev));

    try {
      await api.delete(`/constats/${selectedConstatId}/annotations/${annotationId}`);
    } catch (err) {
      console.error("Erreur suppression de l’annotation non enregistrée:", err);
      alert(err.response?.data?.message || "Impossible d’annuler l’annotation non enregistrée.");
    }
  };

  const handleClickExportPDF = async () => {
    const titre = constat?.titre_constat || "";
    if (titre.startsWith("PV de mise en eau")) {
      // Mise en eau : modale multi-bâtiment existante
      try {
        const data = await constatService.obtenirPlansAvecAnnotations(selectedConstatId);
        const plansAvecAnnotations = data.success ? data.data : [];
        const typesDetectes = {};
        groupesPV.forEach((g) => {
          const plansGroupe = g.key === GROUPE_SANS_BATIMENT ? plansAvecAnnotations : plansAvecAnnotations.filter((p) => p.batiment === g.key);
          typesDetectes[g.key] = detecterTypeMiseEnEau(plansGroupe).type;
        });
        setTypeParGroupe(typesDetectes);
      } catch (err) {
        setTypeParGroupe({});
        console.error("Erreur détection type mise en eau :", err);
      }
      setPvMiseEnEauParBatiment((prev) => {
        const next = { ...prev };
        groupesPV.forEach((g) => { if (!next[g.key]) next[g.key] = creerPVInitial(); });
        return next;
      });
      setModalePVOuverte(true);
    } else if (titre === "Réception" || titre === "PV de Réception") {
      if (!window.confirm("Confirmer l’export du PV de réception ?")) return;
      lancerGenerationPDFReception({ decisionReception: "avec_reserves" });
    } else if (GENERATEURS[titre]) {
      // Autres types de PV : modale générique
      setModaleGeneriqueOuverte(true);
    } else {
      // Fallback : génération directe sans modale
      lancerGenerationPDFGenerique({});
    }
  };

  const handleTogglePlanConstat = async (plansNiveau, ajouter) => {
    try {
      const plansConstatIds = new Set((constat?.plans || []).map(p => p.id));
      if (ajouter) {
        const aAjouter = plansNiveau.filter(p => !plansConstatIds.has(p.id));
        for (const plan of aAjouter) {
          await api.post(`/constats/${selectedConstatId}/plans`, { planId: plan.id });
        }
      } else {
        const aRetirer = plansNiveau.filter(p => plansConstatIds.has(p.id));
        for (const plan of aRetirer) {
          await api.delete(`/constats/${selectedConstatId}/plans/${plan.id}`);
        }
      }
      await chargerConstat(selectedConstatId);
    } catch (err) {
      console.error('Erreur toggle plan constat:', err);
      alert('Erreur lors de la mise à jour des plans du constat.');
    }
  };

  const { count: nbZonesBatimentActif, max: maxZonesBatimentActif } = getZonesBatimentInfo(planActif?.batiment);
  const zoneMaxBatimentAtteint = maxZonesBatimentActif != null && nbZonesBatimentActif >= maxZonesBatimentActif;
  const zoneDisabled = zoneMaxBatimentAtteint;
  const zoneDisabledReason = zoneMaxBatimentAtteint
    ? `Nombre maximum de zones atteint pour le bâtiment "${planActif?.batiment}" (${maxZonesBatimentActif})`
    : undefined;

  // Typologies déjà utilisées sur ce chantier (toutes zones confondues),
  // pour l'autocomplétion dans ZonePopup. Alimentée automatiquement à
  // chaque nouvelle zone créée puisque la typologie est stockée sur la
  // zone elle-même (pas de table dédiée) — pas d'appel DB séparé requis.
  const typologiesExistantes = [
    ...new Set(toutesZonesChantier.map((z) => z.typologie).filter(Boolean)),
  ];
  const masquerRemarques = ["réception", "pv de réception"].includes(
    constat?.titre_constat?.trim().toLowerCase()
  );

  const leftPanels = [
    {
      title: "Navigation",
      content: constatOuvert ? (
        <div className="plan-nav-miniature">
          <PlanViewer
            planActif={planActif}
            annotations={annotations}
            onClickPlan={() => {}}
            onClickAnno={handleClickAnno}
            onMoveAnno={null}
            onDeleteAnno={null}
            annoSelec={annoSelec}
            modeActif={null}
          />
        </div>
      ) : null,
    },
    {
      title: "Plans Niveau",
      content: constatOuvert ? (
        <PlanNavigation
          plans={constat?.plans}
          plansProjet={plansProjet}
          planActif={planActif}
          onSelectPlan={changerPlan}
          onTogglePlanConstat={handleTogglePlanConstat}
        />
      ) : null,
    },
    {
      title: "Zones",
      content: constatOuvert ? <ZonesList
        zones={zones}
        zonesSituation={zonesSituation}
        toutesZonesSituation={(constat?.plans || []).flatMap((p) => parseSituationZones(p))}
        onDelete={handleDeleteZone}
        onEditTypologie={handleEditTypologieZone}
        onEditSituation={handleEditSituationZone}
        constatTitre={constat?.titre_constat}
      /> : null,
    },

  ];

  const rightPanels = [
    {
      title: "Annotations",
      content: constatOuvert
        ? <AnnotationTools
            modeActif={modeActif}
            onToggle={toggleMode}
            zoneDisabled={zoneDisabled}
            zoneDisabledReason={zoneDisabledReason}
          />
        : null,
    },
    // Remarques est masqué pour les PV dont l'édition se fait dans une modale dédiée.
    ...(!masquerRemarques && !constat?.titre_constat?.toLowerCase().includes("mise en eau") ? [{
      title: "Remarques",
      content: constatOuvert
        ? <RemarquePanel
            anno={annoSelec}
            onSave={handleSaveAnno}
            onDelete={handleDeleteAnno}
            constatId={selectedConstatId}
            planId={planActif?.id}
            projetId={constat?.projet_id}
            constatTitre={constat?.titre_constat}
            zones={zones}
            onEditZone={handleEditTypologieZone}
          />
        : null,
    }] : []),
  ];

  const renderCenter = () => {
    if (constatOuvert) {
      if (loadingPlan) return <div className="plan-empty">Chargement…</div>;
      return (
        <div className="constat-center">
          <div className="constat-bar">

          <button className="cb-back" onClick={onRetour}>
             Retour
          </button>
            <div className="cb-info">
              <span className="cb-projet">{constat?.projet_nom}</span>
              <span className="cb-sep">/</span>
              <span className="cb-titre">{constat?.titre_constat}</span>
            </div>
            <div className="cb-actions">
              {(() => {
                const { ok, manquantes, total } = verifierZonesCompletes();
                return total > 0 && !ok ? (
                  <span className="cb-zones-warning">
                    {manquantes.length}/{total} zones sans annotation
                  </span>
                ) : total > 0 ? (
                  <span className="cb-zones-ok">✓ {total} zones complètes</span>
                ) : null;
              })()}
              <button
                className="cb-btn-pdf"
                onClick={handleClickExportPDF}
                disabled={generatingPDF}
              >
                {generatingPDF ? "Génération…" : "EXPORTER PDF"}
              </button>
            </div>
          </div>
          <PlanViewer
            planActif={planActif}
            annotations={annotations}
            zones={zones}
            zonesSituation={zonesSituation}
            constatTitre={constat?.titre_constat}
            onClickPlan={handleClickPlan}
            onClickAnno={handleClickAnno}
            onMoveAnno={handleMoveAnno}
            onDeleteAnno={handleDeleteAnnoFromPlan}
            annoSelec={annoSelec}
            modeActif={modeActif}
            onCreateZone={handleCreateZone}
            onDeleteZone={handleDeleteZone}
            onCreateAnnotation={handleClickPlan}
            onClickSituationZone={handleClickSituationZone}
            onDeleteSituationZone={handleDeleteSituationZone}
            totalZonesCreees={nbZonesBatimentActif}
            nbZonesMax={maxZonesBatimentActif}
            zonesExistantes={toutesZonesChantier}
            typologiesExistantes={typologiesExistantes}
            echelleGlobale={echelleGlobale}
          />

          {/* Barre mobile bas */}
          <div className="mobile-bottom-bar">
            {[
              { id: 'plans', label: 'Plans' },
              { id: 'outils', label: 'Outils' },
              ...(!masquerRemarques ? [{ id: 'remarques', label: 'Remarques' }] : []),
            ].map(p => (
              <button key={p.id} className={`mbb-btn${mobilePanel===p.id?' active':''}`}
                onClick={() => {
                  // Pour PV mise en eau, le bouton Remarques n'a pas d'effet
                  // (la modale s'ouvre au clic d'une annotation via ModaleRemarque)
                  if (p.id === 'remarques' && constat?.titre_constat?.toLowerCase().includes("mise en eau")) return;
                  setMobilePanel(prev => prev===p.id ? null : p.id);
                }}>
                {p.label}
              </button>
            ))}
          </div>

          {/* Drawer mobile */}
          {mobilePanel && (
            <div className="mobile-drawer">
              <button className="mobile-drawer-close" onClick={() => setMobilePanel(null)}>✕ Fermer</button>
              {mobilePanel === 'plans' && (
                <PlanNavigation plans={constat?.plans} planActif={planActif}
                  onSelectPlan={(p) => { changerPlan(p); setMobilePanel(null); }} />
              )}
              {mobilePanel === 'outils' && (
                <AnnotationTools modeActif={modeActif}
                  onToggle={(m) => { toggleMode(m); setMobilePanel(null); }}
                  zoneDisabled={zoneDisabled}
                  zoneDisabledReason={zoneDisabledReason} />
              )}
              {mobilePanel === 'remarques' && !masquerRemarques && !constat?.titre_constat?.toLowerCase().includes("mise en eau") && (
                <RemarquePanel
                  anno={annoSelec} onSave={handleSaveAnno} onDelete={handleDeleteAnno}
                  constatId={selectedConstatId} planId={planActif?.id}
                  projetId={constat?.projet_id} constatTitre={constat?.titre_constat}
                  zones={zones} onEditZone={handleEditTypologieZone}
                />
              )}
            </div>
          )}
        </div>
      );
    }

    const cards = isConstats
      ? [
          { title: "Liste des constats", icon: <ClipboardList size={40} />, onClick: () => setActivePage("liste-constats") },
          { title: "Créer un constat",   icon: <FilePlus2 size={40} />,    onClick: () => setActivePage("creer-constat") },
          { title: "Brouillons",         icon: <FolderOpen size={40} />,   onClick: () => setActivePage("brouillons") },
        ]
      : [
          { title: "Liste des projets", icon: <ClipboardList size={40} />, onClick: () => setActivePage("liste") },
          ...(userRole === 'editeur' ? [{ title: "Créer un projet", icon: <FilePlus2 size={40} />, onClick: () => setActivePage("creer") }] : []),
        ];

    return (
      <div className="home-wrapper">
        <div className="home-logo">
          <img src={logo} alt="e-kajy" className="logo-image" />
        </div>
        <div className="home-cards">
          {cards.map((card) => (
            <ProjectCard key={card.title} title={card.title} icon={card.icon} onClick={card.onClick} />
          ))}
        </div>
        <div className="home-recent">
          <p className="recent-label">Ouvrir un {isConstats ? "constat" : "projet"} récent :</p>
          <ul className="recent-list">
            {recents.length === 0 && (
              <li className="recent-item" style={{ color: '#888', fontStyle: 'italic' }}>Aucun récent</li>
            )}
            {recents.map((item) => (
            <li
              key={item.id}
              className="recent-item recent-item--clickable"
              onClick={() => isConstats ? onOuvrirConstat?.(item.id) : onOuvrirProjet?.(item.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  isConstats ? onOuvrirConstat?.(item.id) : onOuvrirProjet?.(item.id);
                }
              }}
              role="button"
              tabIndex={0}
            >
              <FolderOpen size={14} className="recent-icon" />
              <span className="recent-name">{item.nom || item.titre_constat}</span>
              <span className="recent-meta">
                {item.adresse || item.projet_nom || ''}
                {(item.updated_at || item.created_at)
                  ? ' — ' + new Date(item.updated_at || item.created_at).toLocaleDateString('fr-FR')
                  : ''}
              </span>
            </li>
          ))}
          </ul>
        </div>
      </div>
    );
  };

  return (
    <div className={`home-container${dark ? " home-container--dark" : ""}`} ref={containerRef}>
      <ResizableSidebar
        panels={leftPanels}
        style={{ width: leftW, minWidth: SIDEBAR_MIN, flexShrink: 0 }}
        onAllPinned={setLeftAllPinned}
        disabled={panelsDisabled}
        dark={dark}
      />
      {!leftAllPinned && (
        <VResizer
          onDrag={(dx) =>
            setLeftW((w) => Math.max(SIDEBAR_MIN, Math.min(getMax(rightW), w + dx)))
          }
        />
      )}
      <div className="home-center">{renderCenter()}</div>
      {!rightAllPinned && (
        <VResizer
          onDrag={(dx) =>
            setRightW((w) => Math.max(SIDEBAR_MIN, Math.min(getMax(leftW), w - dx)))
          }
        />
      )}
      <ResizableSidebar
        panels={rightPanels}
        style={{ width: rightW, minWidth: SIDEBAR_MIN, flexShrink: 0 }}
        onAllPinned={setRightAllPinned}
        disabled={panelsDisabled}
        dark={dark}
      />

      {modaleGeneriqueOuverte && (
        <ModalePVGenerique
          titreConstat={constat?.titre_constat}
          constat={constat}
          logoPV={logoPV}
          onLogoChange={setLogoPV}
          onConfirm={lancerGenerationPDFGenerique}
          onClose={() => setModaleGeneriqueOuverte(false)}
          loading={generatingPDF}
        />
      )}

      {modaleReceptionOuverte && (
        <ModaleReception
          titreConstat={constat?.titre_constat}
          constat={constat}
          logoPV={logoPV}
          onLogoChange={setLogoPV}
          onConfirm={lancerGenerationPDFReception}
          onClose={() => setModaleReceptionOuverte(false)}
          loading={generatingPDF}
        />
      )}

      {modaleGrilleReceptionOuverte && (
        <ModaleGrilleReception
          constatId={selectedConstatId}
          annotationId={grilleReceptionAnnotationId}
          annotation={annoSelec?.id === grilleReceptionAnnotationId ? annoSelec : null}
          zones={zones}
          reception={masquerRemarques}
          onClose={fermerGrilleReception}
          onSave={() => {
            setAnnotationGrilleReceptionTemporaireId(null);
            setModaleGrilleReceptionOuverte(false);
            setGrilleReceptionAnnotationId(null);
          }}
        />
      )}

      {modalePVOuverte && (
        <ModalePVMiseEnEau
          groupes={groupesPV}
          dataParGroupe={pvMiseEnEauParBatiment}
          onChangeGroupe={(key, updater) =>
            setPvMiseEnEauParBatiment((prev) => ({ ...prev, [key]: updater(prev[key]) }))
          }
          onDupliquerVersTous={(sourceKey) =>
            setPvMiseEnEauParBatiment((prev) => {
              const source = prev[sourceKey];
              if (!source) return prev;
              const typeSource = typeParGroupe[sourceKey];
              const next = { ...prev };
              groupesPV.forEach((g) => {
                if (g.key === sourceKey) return;
                // On ne duplique que vers les bâtiments du MÊME type
                // (salle de bains / toiture) : le protocole d'essai diffère
                // selon le type, dupliquer vers un type différent n'aurait
                // pas de sens. Si le type n'a pas pu être détecté pour l'un
                // des deux groupes, on ne duplique pas non plus (prudence).
                if (typeSource == null || typeParGroupe[g.key] !== typeSource) return;

                const cible = prev[g.key] || creerPVInitial();
                next[g.key] = {
                  ...cible,
                  personnesDebut: source.personnesDebut.map((p) => ({
                    ...p,
                    id: `pd_${Date.now()}_${Math.random()}`,
                  })),
                  personnesFin: source.personnesFin.map((p) => ({
                    ...p,
                    id: `pf_${Date.now()}_${Math.random()}`,
                  })),
                  essaiPar:           source.essaiPar,
                  constat:            source.constat,
                  localisationFuites: source.localisationFuites,
                  // Les dates de mise en eau / fin d'essai restent propres à
                  // chaque bâtiment : l'essai est réalisé physiquement à un
                  // moment différent pour chacun, on ne les duplique donc pas.
                };
              });
              return next;
            })
          }
          typeParGroupe={typeParGroupe}
          logoPV={logoPV || constat?.logo_maitre_douvrage}
          onLogoChange={setLogoPV}
          onConfirm={(groupesSelectionnes, modeExport) => lancerGenerationPDFMultiBatiment(pvMiseEnEauParBatiment, groupesSelectionnes, modeExport)}
          onClose={() => setModalePVOuverte(false)}
          loading={generatingPDF}
        />
      )}

      {/* Modale remarque pour PV de mise en eau : s'ouvre quand une annotation
          est sélectionnée sur ce type de constat */}
      {constat?.titre_constat?.toLowerCase().includes("mise en eau") && annoSelec && (
        <ModaleRemarque
          anno={annoSelec}
          onSave={handleSaveAnno}
          onDelete={handleDeleteAnno}
          onClose={handleFermerRemarque}
          constatId={selectedConstatId}
          planId={planActif?.id}
          projetId={constat?.projet_id}
          constatTitre={constat?.titre_constat}
          zones={zones}
          onEditZone={handleEditTypologieZone}
        />
      )}
    </div>
  );
}

export default Home;