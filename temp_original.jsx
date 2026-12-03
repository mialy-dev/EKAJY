import { useState, useRef, useCallback, useEffect } from "react";
import { ClipboardList, FilePlus2, FolderOpen } from "lucide-react";
import ProjectCard from "../components/ProjectCard";
import "../styles/Home.css";
import logo from "../assets/logo.png";
import { ResizableSidebar } from "../components/ResizablePanels";
import { VResizer } from "../components/VResizer";
import { PlanViewer } from "../components/PlanViewer";
import { RemarquePanel } from "../components/RemarquePanel";
import { ModalePVMiseEnEau } from "../components/ModalePVMiseEnEau";
import { ModalePVGenerique } from "../components/ModalePVGenerique";
import { genererPVHTML, detecterTypeMiseEnEau } from "../utils/genererPVHTML";
import { genererPVAutocontrole } from "../utils/genererPVAutocontrole";
import { genererPVFumigene }     from "../utils/genererPVFumigene";
import { genererPVLeveeReserves } from "../utils/genererPVLeveeReserves";
import { genererPVReception, genererPVOPR, genererQuitusT, genererQuitusGPA } from "../utils/genererPVAutres";
import api, { constatService, projetService, zoneService, batimentService, documentService } from "../services/api";
import { useTheme } from "../context/ThemeContext";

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
  essaiPar:           "",
  dateHeureDebut:     "",
  dateHeureFin:       "",
  constat:            "ok",
  localisationFuites: "",
});

function AnnotationTools({ modeActif, onToggle, zoneDisabled }) {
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

function PlanNavigation({ plans, planActif, onSelectPlan }) {
  if (!plans?.length) return <p className="panel-empty">Aucun plan</p>;
  return (
    <div className="plan-nav">
      {plans.map((plan) => (
        <button
          key={plan.id}
          className={`plan-nav-btn ${planActif?.id === plan.id ? "active" : ""}`}
          onClick={() => onSelectPlan(plan)}
        >
          <span className="plan-nav-des">{plan.designation || "—"}</span>
        </button>
      ))}
    </div>
  );
}

const TYPOLOGIES_PAR_PV = {
  "PV de mise en eau": ["Toiture-terrasse accessible", "Toiture-terrasse inaccessible", "Salle de bains"],
  "PV fumig\u00e8ne":      ["Varangue", "Coursive", "Salle de bains", "Terrasse (accessible / inaccessible)"],
  "PV d'autocontr\u00f4le": ["Salle de bains", "Terrasse inaccessible", "Terrasse accessible isol\u00e9e", "Terrasse accessible non isol\u00e9e", "SEL", "SEL coursive", "SEL varangue", "SEL balcon", "SEL circulable", "SEL non circulable (casquette)", "Terrasse-jardin", "\u00c9tanch\u00e9it\u00e9 v\u00e9g\u00e9talis\u00e9e"],
};

const ALL_TYPOLOGIES_LIST = [...new Set(Object.values(TYPOLOGIES_PAR_PV).flat())];

function getTypologiesForTitre(titre) {
  return TYPOLOGIES_PAR_PV[titre] || ALL_TYPOLOGIES_LIST;
}

function ZonesList({ zones, onDelete, onEditTypologie, constatTitre }) {
  const [editingId, setEditingId] = useState(null);

  if (!zones.length) return <p className="panel-empty">Aucune zone sur ce plan.<br/>Activez "Marquer zone" et dessinez un rectangle.</p>;
  return (
    <ul className="mz-list" style={{ padding: 6 }}>
      {zones.map((z) => (
        <li key={z.id} className="mz-item">
          <span className="mz-num">{z.numero}</span>
          {editingId === z.id ? (
            <select
              className="mz-typ"
              defaultValue={z.typologie}
              autoFocus
              onChange={e => { onEditTypologie(z, e.target.value); setEditingId(null); }}
              onBlur={() => setEditingId(null)}
              style={{ flex: 1, fontSize: 12 }}
            >
              {getTypologiesForTitre(constatTitre).map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          ) : (
            <span className="mz-typ" title="Cliquer pour modifier" style={{ cursor: 'pointer' }} onClick={() => setEditingId(z.id)}>{z.typologie}</span>
          )}
          <button className="mz-del" type="button" onClick={() => onDelete(z)}>×</button>
        </li>
      ))}
    </ul>
  );
}

// Répartition des zones par bâtiment uniquement (les niveaux/plans d'un
// même bâtiment sont additionnés ensemble, pas distingués), avec le
// plafond configuré pour chaque bâtiment (nb_logements_total).
function ZonesParBatiment({ toutesZonesChantier, plans, batimentsConfig, dark }) {
  if (!toutesZonesChantier.length) {
    return <p className="panel-empty">Aucune zone créée sur le chantier.</p>;
  }

  const parBatiment = toutesZonesChantier.reduce((acc, z) => {
    const plan = plans?.find((p) => p.id === z.plan_id);
    const bat = z.batiment || plan?.batiment || "Non défini";
    acc[bat] = (acc[bat] || 0) + 1;
    return acc;
  }, {});

  return (
    <ul className="mz-list" style={{ padding: 6, fontSize: 12 }}>
      {Object.entries(parBatiment).map(([bat, count]) => {
        const config = batimentsConfig.find((b) => b.batiment === bat);
        const max = config ? config.nb_logements_total : null;
        return (
          <li key={bat} style={{ display: "flex", justifyContent: "space-between", color: dark ? "#cbd5e1" : "#1e293b" }}>
            <span>{bat}</span>
            <span style={{ color: dark ? "#64748b" : "#475569" }}>{max != null ? `${count} / ${max}` : count}</span>
          </li>
        );
      })}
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

  const cleActuelle = JSON.stringify(batimentsDetectes) + "::" + JSON.stringify(batimentsConfig);

  if (cleActuelle !== cleTraitee) {
    const init = {};
    batimentsDetectes.forEach((bat) => {
      const existant = batimentsConfig.find((b) => b.batiment === bat);
      init[bat] = existant ? String(existant.nb_logements_total) : "";
    });
    setValeurs(init);
    setCleTraitee(cleActuelle);
  }

  if (!batimentsDetectes.length) {
    return <p className="panel-empty">Aucun bâtiment détecté sur les plans.</p>;
  }

  const totalConfigure = batimentsConfig.reduce((s, b) => s + Number(b.nb_logements_total || 0), 0);

  return (
    <div style={{ padding: 6 }}>
      <div style={{ fontSize: 11, marginBottom: 10, color: dark ? "#94a3b8" : "#555" }}>
        Total logements configurés : {totalConfigure}
      </div>
      {batimentsDetectes.map((bat) => {
        const dejaConfigure = batimentsConfig.some((b) => b.batiment === bat);
        const valeurValide = valeurs[bat] && Number(valeurs[bat]) > 0;

        return (
          <div key={bat} style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 3, color: dark ? "#e2e8f0" : "#1e293b" }}>
              {bat}
              {!dejaConfigure && (
                <span style={{ color: "#dc2626", fontWeight: 400, marginLeft: 6, fontSize: 11 }}>
                  à renseigner
                </span>
              )}
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <input
                type="number"
                min={1}
                value={valeurs[bat] || ""}
                onChange={(e) => setValeurs((v) => ({ ...v, [bat]: e.target.value }))}
                placeholder="Nb logements total"
                style={{ width: 110, fontSize: 12, background: dark ? "#0f172a" : undefined, color: dark ? "#e2e8f0" : undefined, border: dark ? "1px solid #334155" : undefined, borderRadius: 4, padding: "3px 6px" }}
              />
              <button
                type="button"
                onClick={() => onSave(bat, Number(valeurs[bat]))}
                disabled={!valeurValide}
                style={{ fontSize: 11, cursor: valeurValide ? "pointer" : "not-allowed", background: dark ? "#1e3a5f" : undefined, color: dark ? "#93c5fd" : undefined, border: dark ? "1px solid #334155" : undefined, borderRadius: 4, padding: "3px 8px" }}
              >
                {dejaConfigure ? "Modifier" : "Valider"}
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
  const [logoPV,               setLogoPV]               = useState(null);
  const [zones,           setZones]           = useState([]);

  // Plafond GLOBAL du chantier (projets.nb_zones_travaux) : le total de
  // zones, tous bâtiments/niveaux confondus, ne doit jamais le dépasser.
  const [nbZonesMax,          setNbZonesMax]          = useState(null);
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
      setNbZonesMax(null);
      setToutesZonesChantier([]);
      setBatimentsConfig([]);
    }
  }

  const chargerAnnotations = useCallback(async (constatId, planId) => {
    try {
      const res  = await api.get(`/constats/${constatId}/plans/${planId}/annotations`);
      setAnnotations(res.data.success ? res.data.data : []);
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

        // Total de zones du chantier, tous bâtiments/plans confondus
        try {
          const zonesRes = await api.get(`/constats/${id}/zones`);
          setToutesZonesChantier(zonesRes.data.success ? zonesRes.data.data : []);
        } catch (err) {
          console.error("Erreur chargement zones chantier:", err);
          setToutesZonesChantier([]);
        }

        // Plafond global = somme des logements configurés par bâtiment
        try {
          const batRes = await batimentService.obtenirParConstat(id);
          const bats = batRes.success ? batRes.data : [];
          setBatimentsConfig(bats);
          const total = bats.reduce((s, b) => s + Number(b.nb_logements_total || 0), 0);
          setNbZonesMax(total > 0 ? total : null);
        } catch (err) {
          console.error("Erreur chargement config bâtiments:", err);
          setBatimentsConfig([]);
          setNbZonesMax(null);
        }

        if (data.data.plans?.length > 0) {
          const premier = data.data.plans[0];
          setPlanActif(premier);
          chargerAnnotations(id, premier.id);
          zoneService.obtenirParPlan(id, premier.id)
            .then((res) => setZones(res.data || []))
            .catch(() => {});
        } else {
          setPlanActif(null);
          setAnnotations([]);
        }
      }
    } catch (err) {
      console.error("❌ Erreur chargement constat :", err);
    } finally {
      setLoadingPlan(false);
    }
  }, [chargerAnnotations]);

  // Chargement des données du constat (appel API) : ceci reste un
  // effect, car c'est une vraie synchronisation avec un système externe
  // (le serveur), contrairement au reset ci-dessus.
  // useEffect(() => {
  //   if (selectedConstatId) {
  //     chargerConstat(selectedConstatId);
  //   }
  // }, [selectedConstatId, chargerConstat]);
  useEffect(() => {
    if (!selectedConstatId) return;
    let ignore = false;

    Promise.resolve().then(() => {
      if (!ignore) chargerConstat(selectedConstatId);
    });

  return () => { ignore = true; };
}, [selectedConstatId, chargerConstat]);
  const changerPlan = (plan) => {
    setPlanActif(plan);
    setAnnotations([]);
    setAnnoSelec(null);
    setModeActif(null);
    setZones([]);
    chargerAnnotations(selectedConstatId, plan.id);
    zoneService.obtenirParPlan(selectedConstatId, plan.id)
      .then((res) => setZones(res.data || []))
      .catch(() => {});
  };

  const toggleMode = (modeId) => {
    setModeActif((prev) => (prev === modeId ? null : modeId));
    setAnnoSelec(null);
  };

  const handleClickPlan = (x, y) => {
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
    const nextNum = annotations.length + 1;
    const temp = {
      id:       `temp_${Date.now()}`,
      x, y,
      numero:   nextNum,
      statut:   "À corriger",
      remarque: "",
      lot:      "",
      isTemp:   true,
    };
    setAnnotations((prev) => [...prev, temp]);
    setAnnoSelec(temp);
  };

  const handleClickAnno = (anno) => setAnnoSelec(anno);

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

  const handleCreateZone = async (typologie, x, y, width, height, centerX, centerY, _cb, points) => {
    const batimentActif = planActif?.batiment;
    const { count: nbZonesBatiment, max: maxZonesBatiment } = getZonesBatimentInfo(batimentActif);

    const idsPlansBatiment = new Set(
      (constat?.plans || []).filter((p) => p.batiment === batimentActif).map((p) => p.id)
    );
    const zonesBatiment = toutesZonesChantier.filter((z) => idsPlansBatiment.has(z.plan_id));

    const numerosExistants = zonesBatiment.map(z => parseInt(z.numero)).filter(n => !isNaN(n));
    const trimmedNumero = String(numerosExistants.length > 0 ? Math.max(...numerosExistants) + 1 : 1);

    try {
      const res = await zoneService.ajouter(selectedConstatId, planActif.id, trimmedNumero, typologie, x, y, width, height, points);
      const nouvelleZone = res.data;
      setZones((prev) => [...prev, nouvelleZone]);
      setToutesZonesChantier((prev) => [...prev, nouvelleZone]);

      // ── Annotation automatique au centre de la zone ──────────────
      const nextNum = annotations.length + 1;
      const annoTemp = {
        id:       `temp_${Date.now()}`,
        x:        centerX,
        y:        centerY,
        numero:   nextNum,
        statut:   "À corriger",
        remarque: "",
        lot:      "",
        isTemp:   true,
        zone_id:  nouvelleZone.id,
      };
      setAnnotations((prev) => [...prev, annoTemp]);
      setAnnoSelec(annoTemp);
    } catch (err) {
      console.error("Erreur création zone :", err);
      const messageServeur = err?.response?.data?.message || err?.response?.data?.error || "";
      alert(messageServeur || "Erreur lors de la création de la zone.");
    }
  };

  const handleEditTypologieZone = async (zone, nouvelleTypologie) => {
    if (!nouvelleTypologie.trim() || nouvelleTypologie === zone.typologie) return;
    try {
      await zoneService.mettreAJour(selectedConstatId, planActif.id, zone.id, { typologie: nouvelleTypologie });
      const maj = z => z.id === zone.id ? { ...z, typologie: nouvelleTypologie } : z;
      setZones(prev => prev.map(maj));
      setToutesZonesChantier(prev => prev.map(maj));
    } catch (err) {
      console.error("Erreur modification typologie:", err);
    }
  };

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
        setBatimentsConfig((prev) => {
          const updated = [...prev.filter((b) => b.batiment !== batiment), res.data];
          setNbZonesMax(updated.reduce((s, b) => s + Number(b.nb_logements_total || 0), 0) || null);
          return updated;
        });
      } else {
        alert(res.message || "Erreur lors de l'enregistrement.");
      }
    } catch (err) {
      console.error("Erreur sauvegarde config bâtiment:", err);
      const messageServeur = err?.response?.data?.message || "";
      alert(messageServeur || "Erreur lors de l'enregistrement du nombre de logements.");
    }
  };

  const chargerHtml2pdf = async () => {
    if (!window.html2pdf) {
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js";
        script.onload  = resolve;
        script.onerror = () => reject(new Error("Impossible de charger html2pdf.js"));
        document.head.appendChild(script);
      });
    }
  };

  const exporterPDF = async (html, suffixe = "") => {
    await chargerHtml2pdf();
    const filename = `PV_${constat?.titre_constat}_${constat?.projet_nom}${suffixe}`
      .replace(/[^a-zA-Z0-9_\-.]/g, "_");
    const nomFichier = `${filename}.pdf`;
    const blob = await window.html2pdf().set({
      margin:      [0, 0, 14, 0],
      filename:    nomFichier,
      image:       { type: "jpeg", quality: 0.95 },
      html2canvas: { scale: 2, useCORS: true, logging: false },
      jsPDF:       { unit: "mm", format: "a4", orientation: "portrait" },
      pagebreak:   { mode: ["css", "legacy"] },
    }).from(html).outputPdf('blob');

    // Téléchargement
    const url = URL.createObjectURL(blob);
    const a   = document.createElement('a');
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
  };

  // Générateurs autres que mise en eau
  const GENERATEURS = {
    "PV d'autocontrôle":  genererPVAutocontrole,
    "PV fumigène":        genererPVFumigene,
    "Levée des réserves": genererPVLeveeReserves,
    "Réception":          genererPVReception,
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
      const logoUtilise = logoEffectif || logoPV;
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
    }
  };

  // Groupes du PV mise en eau : un par bâtiment détecté sur le constat,
  // ou un groupe unique si aucun bâtiment n'est défini.
  const batimentsDetectes = [
    ...new Set((constat?.plans || []).map((p) => p.batiment).filter(Boolean)),
  ];
  const groupesPV = batimentsDetectes.length > 0
    ? batimentsDetectes.map((b) => ({ key: b, label: b }))
    : [{ key: GROUPE_SANS_BATIMENT, label: constat?.titre_constat || "Constat" }];

  // Génération PV mise en eau : UN PDF PAR GROUPE (bâtiment), chacun ne
  // contenant que les plans/zones/config de ce bâtiment, avec ses
  // propres intervenants et dates saisis dans la modale.
  const lancerGenerationPDFMultiBatiment = async (pvDataParGroupe) => {
    try {
      setGeneratingPDF(true);
      const [data, zonesRes] = await Promise.all([
        constatService.obtenirPlansAvecAnnotations(selectedConstatId),
        api.get(`/constats/${selectedConstatId}/zones`),
      ]);
      if (!data.success) throw new Error("Impossible de charger les données du constat");
      const toutesZones = zonesRes.data?.data || [];
      await chargerHtml2pdf();
      const plusieursGroupes = groupesPV.length > 1;
      for (const groupe of groupesPV) {
        const plansGroupe  = groupe.key === GROUPE_SANS_BATIMENT ? data.data : data.data.filter((p) => p.batiment === groupe.key);
        const zonesGroupe  = groupe.key === GROUPE_SANS_BATIMENT ? toutesZones : toutesZones.filter((z) => plansGroupe.some((p) => p.id === z.plan_id));
        const configGroupe = groupe.key === GROUPE_SANS_BATIMENT ? batimentsConfig : batimentsConfig.filter((b) => b.batiment === groupe.key);
        const pvData       = pvDataParGroupe[groupe.key] || {};
        const html = genererPVHTML(constat, plansGroupe, pvData, zonesGroupe, configGroupe, plusieursGroupes ? groupe.label : null, logoPV);
        await exporterPDF(html, plusieursGroupes ? `_${groupe.label}` : "");
      }
    } catch (err) {
      console.error("Erreur génération PDF :", err);
      alert("Erreur lors de la génération du PDF");
    } finally {
      setGeneratingPDF(false);
      setModalePVOuverte(false);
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
    } else if (GENERATEURS[titre]) {
      // Autres types de PV : modale générique
      setModaleGeneriqueOuverte(true);
    } else {
      // Fallback : génération directe sans modale
      lancerGenerationPDFGenerique({});
    }
  };

  const { count: nbZonesBatimentActif, max: maxZonesBatimentActif } = getZonesBatimentInfo(planActif?.batiment);
  const zoneMaxBatimentAtteint = maxZonesBatimentActif != null && nbZonesBatimentActif >= maxZonesBatimentActif;
  const zoneDisabled = zoneMaxBatimentAtteint;
  const zoneDisabledReason = zoneMaxBatimentAtteint
    ? `Nombre maximum de zones atteint pour le bâtiment "${planActif?.batiment}" (${maxZonesBatimentActif})`
    : undefined;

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
          planActif={planActif}
          onSelectPlan={changerPlan}
        />
      ) : null,
    },
    {
      title: "Config. bâtiments",
      content: constatOuvert ? (
        <BatimentsConfigPanel
          batimentsDetectes={batimentsDetectes}
          batimentsConfig={batimentsConfig}
          onSave={handleSaveBatimentConfig}
          dark={constatOuvert}
        />
      ) : null,
    },
    {
      title: "Zones",
      content: constatOuvert ? <ZonesList zones={zones} onDelete={handleDeleteZone} onEditTypologie={handleEditTypologieZone} constatTitre={constat?.titre_constat} /> : null,
    },
    {
      title: "Zones par bâtiment",
      content: constatOuvert ? (
        <ZonesParBatiment
          toutesZonesChantier={toutesZonesChantier}
          plans={constat?.plans}
          batimentsConfig={batimentsConfig}
          dark={constatOuvert}
        />
      ) : null,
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
          />
        : null,
    },
    {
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
          />
        : null,
    },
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
            totalZonesCreees={nbZonesBatimentActif}
            nbZonesMax={maxZonesBatimentActif}
          />

          {/* Barre mobile bas */}
          <div className="mobile-bottom-bar">
            {[{id:'plans',label:'🗺 Plans'},{id:'outils',label:'✏️ Outils'},{id:'remarques',label:'📝 Remarques'}].map(p => (
              <button key={p.id} className={`mbb-btn${mobilePanel===p.id?' active':''}`}
                onClick={() => setMobilePanel(prev => prev===p.id ? null : p.id)}>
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
                  zoneDisabled={zoneDisabled} />
              )}
              {mobilePanel === 'remarques' && (
                <RemarquePanel
                  anno={annoSelec} onSave={handleSaveAnno} onDelete={handleDeleteAnno}
                  constatId={selectedConstatId} planId={planActif?.id}
                  projetId={constat?.projet_id} constatTitre={constat?.titre_constat} zones={zones}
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
            {recents.map((item) => {
              const cliquable = isConstats || userRole === 'admin';
              return (
              <li
                key={item.id}
                className={`recent-item${cliquable ? " recent-item--clickable" : ""}`}
                onClick={cliquable ? () => isConstats ? onOuvrirConstat?.(item.id) : onOuvrirProjet?.(item.id) : undefined}
                style={!cliquable ? { cursor: 'default', opacity: 0.6 } : undefined}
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
            )})}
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
          logoPV={logoPV}
          onLogoChange={setLogoPV}
          onConfirm={lancerGenerationPDFGenerique}
          onClose={() => setModaleGeneriqueOuverte(false)}
          loading={generatingPDF}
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
          logoPV={logoPV}
          onLogoChange={setLogoPV}
          onConfirm={() => lancerGenerationPDFMultiBatiment(pvMiseEnEauParBatiment)}
          onClose={() => setModalePVOuverte(false)}
          loading={generatingPDF}
        />
      )}
    </div>
  );
}

export default Home;