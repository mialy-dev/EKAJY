import { useState, useEffect, useMemo, Fragment } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { projetService, tempsTacheService } from "../services/api";
import logoETC from "../assets/logoETC.jpg";
import "../styles/TempsTache.css";

// En-tête entreprise pour l'export PDF — statique pour le moment,
// à remplacer par un appel API dès qu'un service de paramètres existera.
const ENTREPRISE = {
  nom: "E.T.C sarl",
  adresseLignes: ["68a Rue Léopold Rambaud", "97490 – SAINTE CLOTILDE"],
  telephone: "0692 61 58 50",
  email: "etude@etancheite.re",
  siret: "789 745 593 00010",
  logo: logoETC,
};

// Destinataire du courrier et ville de signature — statiques pour le
// moment eux aussi, à rendre modifiables (champ dans l'UI) si besoin.
const DESTINATAIRE = "A l'attention l'Atelier Architectes";
const VILLE_SIGNATURE = "SAINTE-MARIE";

// Valeurs par défaut, modifiables à la main dans la modale d'export avant
// génération du PDF :
// - jours conducteur de travaux : total chantier / 1.5 (arrondi au jour sup.)
// - jours réception et levée de réserves : forfait de 15 jours
const DIVISEUR_CONDUCTEUR_TRAVAUX = 1.5;
const JOURS_RECEPTION_LEVEE_RESERVES_DEFAUT = 15;

// Libellé du champ de hauteur pour chaque accessoire multiplié par une hauteur.
const LIBELLE_HAUTEUR = {
  surfaceDrainFiltre: "Hauteur remontée drain/filtre (m)",
  faience: "Hauteur faïence (m)",
};

// Seuils de mise en page du PDF quand il y a beaucoup de bâtiments
const SEUIL_PAYSAGE = 4;          // > 4 bâtiments → page A4 paysage + en-têtes abrégés
const MAX_BAT_PAR_TABLEAU = 10;   // > 10 bâtiments → tableau découpé en plusieurs blocs

// Générateur d'identifiants stable pour les lignes de la modale d'édition.
// On évite Math.random() (fonction impure) : un compteur incrémental suffit,
// on n'a besoin que d'unicité au sein du rendu React, pas d'aléatoire.
let compteurIdLigne = 0;
function genererIdLigne() {
  compteurIdLigne += 1;
  return `ligne-${compteurIdLigne}`;
}

// Répartit un total arrondi correctement entre plusieurs valeurs brutes,
// via la méthode du plus grand reste (cf. répartition de sièges électoraux,
// arrondi comptable). Garantit que :
//   sum(résultat) === Math.round(sum(valeursBrutes))
// tout en gardant chaque valeur individuelle aussi proche que possible de
// sa valeur brute. Évite la désynchronisation entre lignes arrondies et
// total arrondi qu'on aurait avec un Math.round ligne par ligne + un
// Math.round (ou Math.ceil) indépendant sur le total brut.
function arrondirAvecTotalCoherent(valeursBrutes) {
  const totalBrut = valeursBrutes.reduce((s, v) => s + v, 0);
  const totalCible = Math.round(totalBrut);

  const base = valeursBrutes.map(v => Math.floor(v));
  const restes = valeursBrutes.map((v, i) => ({ i, reste: v - base[i] }));

  let manquant = totalCible - base.reduce((s, v) => s + v, 0);

  // Reste décroissant : les valeurs les plus proches du chiffre supérieur
  // reçoivent l'unité manquante en priorité (ou la perdent en premier si
  // manquant est négatif, cas d'un total brut tombant tout juste sous un
  // entier après floor).
  restes.sort((a, b) => b.reste - a.reste);

  const resultat = [...base];
  if (manquant >= 0) {
    for (let k = 0; k < manquant; k++) {
      resultat[restes[k].i] += 1;
    }
  } else {
    // Cas rare (ne devrait pas arriver avec floor + round classique, mais
    // on sécurise) : on retire l'unité en trop aux restes les plus faibles.
    const restesCroissants = [...restes].reverse();
    for (let k = 0; k < -manquant; k++) {
      resultat[restesCroissants[k].i] -= 1;
    }
  }

  return resultat; // même ordre que valeursBrutes en entrée
}

// Union de toutes les clés de _parBat sur toutes les lignes, triées
// naturellement (Bât 2 avant Bât 10).
function extraireGroupes(lignes, modeGroupement) {
  if (modeGroupement !== "batiment") return [];
  const set = new Set();
  lignes.forEach(r => {
    if (r._parBat) Object.keys(r._parBat).forEach(k => { if (k) set.add(k); });
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));
}

// "Bâtiment A" → "Bât. A"
function abregerBatiment(nom) {
  return nom.replace(/^b[âa]timent\s*/i, "Bât. ");
}

// Découpe un tableau en blocs de `taille` éléments maximum.
function decouper(tableau, taille) {
  const blocs = [];
  for (let i = 0; i < tableau.length; i += taille) blocs.push(tableau.slice(i, i + taille));
  return blocs;
}

// ── Icônes (inline SVG, sans dépendance) ────────────────────────
const IconSearch = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" />
  </svg>
);

const IconBuilding = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="4" y="3" width="16" height="18" rx="1.5" />
    <path d="M9 8h1M14 8h1M9 12h1M14 12h1M9 16h1M14 16h1" />
  </svg>
);
const IconUsers = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="8" r="3.2" /><path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" />
  </svg>
);
const IconClock = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" />
  </svg>
);
const IconExpand = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" />
  </svg>
);
const IconDownload = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14" />
  </svg>
);

// Convertit une image distante (logo) en dataURL utilisable par jsPDF.
// Renvoie null si l'image est absente ou inaccessible (ex: CORS) —
// le PDF est alors généré sans logo plutôt que d'échouer.
async function imageUrlToDataUrl(url) {
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

// ── Colonne latérale : liste des projets, toujours visible ─────
function SidebarProjets({ projets, loading, activeId, onSelect }) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(
    () => projets.filter(p => p.nom?.toLowerCase().includes(search.toLowerCase())),
    [projets, search]
  );

  return (
    <aside className="tt-sidebar">
      <h3 className="tt-sidebar-title">Projets</h3>
      <div className="tt-sidebar-search-wrap">
        <IconSearch />
        <input
          className="tt-sidebar-search"
          placeholder="Rechercher…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="tt-sidebar-empty">Chargement…</div>
      ) : filtered.length === 0 ? (
        <div className="tt-sidebar-empty">Aucun projet trouvé.</div>
      ) : (
        <ul className="tt-sidebar-list">
          {filtered.map(p => (
            <li key={p.id}>
              <button
                type="button"
                className={`tt-sidebar-item ${p.id === activeId ? "is-active" : ""}`}
                onClick={() => onSelect(p.id)}
              >
                <strong>{p.nom}</strong>
                {p.adresse && <span>{p.adresse}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}

// ── Modale d'édition avant export PDF ───────────────────────
// `typologies` : lignes déjà groupées par typologie, avec `_parBat` = répartition
// des jours par bâtiment (`{ "Bâtiment A": 6.2, "Bâtiment B": 1.1, ... }`).
// Le choix "Ensemble / Par bâtiment / Par niveau" détermine comment le PDF
// sera structuré (colonnes par bâtiment ou une seule colonne agrégée).
//
// Sous-sections : chaque ligne principale propose son propre bouton
// « + Sous-section », affiché juste en dessous d'elle (et de ses éventuelles
// sous-sections déjà présentes). L'ordre du tableau `lignes` fait foi : une
// sous-section appartient à la ligne principale qui la précède, et l'export
// PDF les affiche dans cet ordre.
function ModalePdfEdition({ typologies, onConfirmer, onAnnuler }) {
  const [lignes, setLignes] = useState(
    // Initialiseur paresseux : ne s'exécute qu'au premier rendu, jamais
    // recalculé ensuite. genererIdLigne() (compteur) remplace Math.random()
    // pour rester une fonction pure du point de vue du rendu React.
    () => typologies.map(t => ({
      ...t,
      _id: genererIdLigne(),
      jourEquipe: Math.max(1, Math.ceil(t.jourEquipe ?? 0)),
    }))
  );

  // 'ensemble' | 'batiment' | 'niveau' — 'niveau' est désactivé tant que le
  // backend ne renvoie pas de champ `niveau` sur les zones (voir modèle).
  const [modeGroupement, setModeGroupement] = useState("batiment");

  // Total estimé (somme des lignes de départ, avant toute édition) — sert
  // uniquement à calculer la valeur par défaut du champ "conducteur de
  // travaux" à l'ouverture de la modale. Le calcul exact (cohérent avec
  // l'arrondi du tableau PDF) n'est disponible qu'à la génération, mais
  // cette estimation est suffisante pour proposer une valeur de départ.
  const totalEstime = useMemo(
    () => lignes.reduce((s, l) => s + (Number(l.jourEquipe) || 0), 0),
    [] // eslint-disable-line react-hooks/exhaustive-deps -- valeur figée à l'ouverture, l'utilisateur peut ensuite éditer librement
  );

  // Jours pour le conducteur de travaux et pour la réception/levée de
  // réserves : pré-remplis avec une valeur par défaut, mais éditables à la
  // main avant de générer le PDF.
  const [joursConducteur, setJoursConducteur] = useState(
    () => Math.max(1, Math.ceil(totalEstime / DIVISEUR_CONDUCTEUR_TRAVAUX))
  );
  const [joursReception, setJoursReception] = useState(JOURS_RECEPTION_LEVEE_RESERVES_DEFAUT);

  const modifierNom = (id, val) =>
    setLignes(prev => prev.map(l => l._id === id ? { ...l, typologieCanonique: val } : l));

  const modifierJours = (id, val) =>
    setLignes(prev => prev.map(l => l._id === id ? { ...l, jourEquipe: Number(val) || 0 } : l));

  // Supprimer une ligne principale supprime aussi ses sous-sections (celles
  // qui la suivent directement), pour ne pas laisser de sous-sections
  // orphelines rattachées à la ligne précédente. Supprimer une sous-section
  // ne supprime qu'elle.
  const supprimerLigne = (id) =>
    setLignes(prev => {
      const idx = prev.findIndex(l => l._id === id);
      if (idx === -1) return prev;
      let fin = idx + 1;
      if (!prev[idx]._sousSection) {
        while (fin < prev.length && prev[fin]._sousSection) fin += 1;
      }
      return [...prev.slice(0, idx), ...prev.slice(fin)];
    });

  const ajouterLigne = () =>
    setLignes(prev => [...prev, { _id: genererIdLigne(), typologieCanonique: "", jourEquipe: 1, _manuel: true }]);

  // Ajoute une sous-section en bas du groupe de la ligne `id` : juste après
  // la ligne et après ses sous-sections déjà présentes (ordre d'ajout conservé).
  const ajouterSousSectionApres = (id) => {
    // Identifiant généré hors du callback de setState (qui doit rester pur).
    const nouvelId = genererIdLigne();
    setLignes(prev => {
      const idx = prev.findIndex(l => l._id === id);
      if (idx === -1) return prev;
      let fin = idx + 1;
      while (fin < prev.length && prev[fin]._sousSection) fin += 1;
      const nouvelle = { _id: nouvelId, typologieCanonique: "", jourEquipe: 1, _sousSection: true };
      return [...prev.slice(0, fin), nouvelle, ...prev.slice(fin)];
    });
  };

  return (
    <div className="tt-modal-overlay">
      <div className="tt-modal">
        <h3 className="tt-modal-title">Éditer le tableau avant export</h3>
        <p className="tt-modal-sub">Modifiez les noms, les jours, ajoutez des lignes, et des sous-sections sous chaque ligne.</p>

        <div className="tt-modal-mode">
          <span className="tt-modal-mode-label">Présentation du tableau :</span>
          <label className="tt-modal-mode-option">
            <input
              type="radio"
              name="tt-mode-groupement"
              checked={modeGroupement === "ensemble"}
              onChange={() => setModeGroupement("ensemble")}
            />
            Ensemble
          </label>
          <label className="tt-modal-mode-option">
            <input
              type="radio"
              name="tt-mode-groupement"
              checked={modeGroupement === "batiment"}
              onChange={() => setModeGroupement("batiment")}
            />
            Par bâtiment
          </label>
          <label className="tt-modal-mode-option tt-modal-mode-option--disabled" title="Nécessite d'abord l'ajout d'un champ « niveau » sur les zones (backend).">
            <input type="radio" name="tt-mode-groupement" disabled />
            Par niveau
          </label>
        </div>

        <div className="tt-modal-table-wrap">
          <table className="tt-modal-table">
            <thead>
              <tr>
                <th>Complexe d'étanchéité</th>
                <th>Jours</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l, i) => {
                // Fin de groupe : la ligne suivante n'est pas une sous-section
                // (ou il n'y a pas de ligne suivante). C'est là qu'on place le
                // bouton d'ajout, donc juste sous la ligne et ses sous-sections.
                const suivante = lignes[i + 1];
                const finDeGroupe = !suivante || !suivante._sousSection;
                return (
                  <Fragment key={l._id}>
                    <tr className={l._sousSection ? "tt-modal-row--sub" : ""}>
                      <td>
                        <input
                          className={`tt-modal-input${l._sousSection ? " tt-modal-input--sub" : ""}`}
                          value={l.typologieCanonique}
                          placeholder={l._sousSection ? "Sous-section…" : ""}
                          onChange={e => modifierNom(l._id, e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          className="tt-modal-input tt-modal-input--num"
                          type="number"
                          min="0"
                          step="1"
                          value={l.jourEquipe}
                          onChange={e => modifierJours(l._id, e.target.value)}
                        />
                      </td>
                      <td>
                        <button type="button" className="tt-modal-del" onClick={() => supprimerLigne(l._id)} title="Supprimer">✕</button>
                      </td>
                    </tr>
                    {finDeGroupe && (
                      <tr className="tt-modal-row--add-sub">
                        <td colSpan={3} style={{ padding: "2px 8px 6px 18px" }}>
                          <button
                            type="button"
                            className="tt-modal-add tt-modal-add--sub"
                            style={{ fontSize: 11 }}
                            onClick={() => ajouterSousSectionApres(l._id)}
                            title="Ajouter une sous-section sous cette ligne"
                          >
                            + Sous-section
                          </button>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="tt-modal-add-row">
          <button type="button" className="tt-modal-add" onClick={ajouterLigne}>+ Ligne</button>
        </div>

        {/* Jours complémentaires — pré-remplis par défaut, éditables à la main
            avant l'export. Conducteur de travaux : total / 1.5 par défaut.
            Réception et levée de réserves : 15 jours par défaut. */}
        <div className="tt-modal-mode">
          <span className="tt-modal-mode-label">Jours complémentaires :</span>
          <label className="tt-modal-mode-option">
            Conducteur de travaux
            <input
              className="tt-modal-input tt-modal-input--num"
              type="number"
              min="0"
              step="1"
              value={joursConducteur}
              onChange={e => setJoursConducteur(Number(e.target.value) || 0)}
              style={{ marginLeft: 8 }}
            />
          </label>
          <label className="tt-modal-mode-option">
            Réception et levée de réserves
            <input
              className="tt-modal-input tt-modal-input--num"
              type="number"
              min="0"
              step="1"
              value={joursReception}
              onChange={e => setJoursReception(Number(e.target.value) || 0)}
              style={{ marginLeft: 8 }}
            />
          </label>
        </div>

        <div className="tt-modal-actions">
          <button type="button" className="tt-modal-btn tt-modal-btn--cancel" onClick={onAnnuler}>Annuler</button>
          <button
            type="button"
            className="tt-modal-btn tt-modal-btn--confirm"
            onClick={() => onConfirmer(lignes, modeGroupement, joursConducteur, joursReception)}
          >
            Générer le PDF
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Page principale ──────────────────────────────────────────
export default function TempsTache({ projetId, onChangerProjet }) {
  const [projets, setProjets] = useState([]);
  const [projetsLoading, setProjetsLoading] = useState(true);

  const [internalProjetId, setInternalProjetId] = useState(projetId || null);
  const selectedProjetId = projetId || internalProjetId;
  const [projetNom, setProjetNom] = useState("");
  const [loading, setLoading] = useState(false);
  const [data,    setData]    = useState(null);
  const [hauteurs, setHauteurs] = useState({});
  const [error,   setError]   = useState(null);
  const [tab,     setTab]     = useState("calculees");
  const [exporting, setExporting] = useState(false);
  const [modaleEdition, setModaleEdition] = useState(false);
  // hauteurs : { [zone_id]: { terreVegetale: "0.3", surfaceDrainFiltre: "0.5", zone: "1" } }
  const [hauteursEnvoyees, setHauteursEnvoyees] = useState({});
  const hauteursKey = useMemo(() => JSON.stringify(hauteursEnvoyees), [hauteursEnvoyees]);

  // Attend 400 ms après la dernière frappe avant de relancer le calcul
  useEffect(() => {
    const t = setTimeout(() => setHauteursEnvoyees(hauteurs), 400);
    return () => clearTimeout(t);
  }, [hauteurs]);

  useEffect(() => {
    projetService.obtenirTous()
      .then(res => setProjets(res.data || []))
      .catch(() => {})
      .finally(() => setProjetsLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedProjetId) return;
    let cancelled = false;

    projetService.obtenirParId(selectedProjetId)
      .then(res => { if (!cancelled) setProjetNom(res.data?.nom || res.data?.data?.nom || ""); })
      .catch(() => {});

    Promise.resolve().then(() => {
      if (cancelled) return;
      setLoading(true);
      setError(null);
      setTab("calculees");
    });
    tempsTacheService.calculer(selectedProjetId, JSON.parse(hauteursKey))
      .then(res => {
        if (cancelled) return;

        // Le backend renvoie { data: {...} } — on dépile l'enveloppe si présente,
        // tolérant aux deux formats (wrappé ou non)
        const payload = res.data?.data ?? res.data;
        setData(payload);
      })
      .catch(err => {
        if (!cancelled) setError(err.response?.data?.error || "Erreur lors du calcul.");
      })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [selectedProjetId, hauteursKey]);


  const handleSelect = (id) => {
    if (id !== selectedProjetId) {
      setData(null);
      setHauteurs({});
      setHauteursEnvoyees({});
    }
    setInternalProjetId(id);
    onChangerProjet?.(id);
  };

  const resultats = useMemo(() => data?.resultats || [], [data]);
  const erreurs   = data?.erreurs   || [];
  const surfaceTotale = resultats.reduce((sum, r) => sum + (Number(r.surface) || 0), 0);

  // Total de jours cohérent avec l'arrondi affiché dans le tableau PDF et
  // la répartition par bâtiment (méthode du plus grand reste) — calculé une
  // seule fois ici pour être réutilisé par la carte "Jours estimés" et
  // l'export PDF.
  const totalJoursArrondi = useMemo(() => {
    if (resultats.length === 0) return 0;
    const [total] = arrondirAvecTotalCoherent([
      resultats.reduce((s, r) => s + (r.jourEquipe ?? r.tempsJours ?? 0), 0),
    ]);
    return total;
  }, [resultats]);

  // ── Export PDF, mise en forme façon courrier de bureau d'étude ──
  const exporterPdf = async (lignesEditees, modeGroupement, joursConducteurTravaux, joursReceptionLeveeReserves) => {
    if (!data || lignesEditees.length === 0 || exporting) return;
    setModaleEdition(false);
    setExporting(true);
    try {
      // Liste des bâtiments à afficher en colonnes (triés naturellement).
      // Calculée avant la création du doc : elle décide de l'orientation.
      const groupes = extraireGroupes(lignesEditees, modeGroupement);
      const paysage = groupes.length > SEUIL_PAYSAGE;

      const doc = new jsPDF({ unit: "mm", format: "a4", orientation: paysage ? "landscape" : "portrait" });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const marginX = 16;
      const rightX = pageWidth - marginX;
      let y = 16;

      // ── En-tête entreprise ──
      let textStartX = marginX;
      const logoData = await imageUrlToDataUrl(ENTREPRISE.logo);
      if (logoData) {
        try {
          const logoW = 30;
          const props = doc.getImageProperties(logoData);
          const logoH = (props.height / props.width) * logoW;
          doc.addImage(logoData, "JPEG", marginX, y - 2, logoW, logoH);
          textStartX = marginX + logoW + 10;
        } catch { /* logo illisible */ }
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(0, 0, 0);
      doc.text(ENTREPRISE.nom, textStartX, y);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      let infoY = y + 4.5;
      doc.setTextColor(0, 0, 0);
      [...ENTREPRISE.adresseLignes, `Tel : ${ENTREPRISE.telephone}`]
        .filter(Boolean)
        .forEach(line => { doc.text(line, textStartX, infoY); infoY += 3.6; });
      doc.setTextColor(21, 67, 197);
      doc.text(ENTREPRISE.email, textStartX, infoY);
      infoY += 3.6;
      doc.setTextColor(0, 0, 0);
      y = Math.max(y + 12, infoY + 2);

      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.4);
      doc.line(marginX, y, rightX, y);
      y += 8;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text(DESTINATAIRE, rightX, y, { align: "right" });
      y += 9;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text(`Opération : « ${projetNom || "—"} »`, marginX, y);
      y += 6;
      doc.text("Objet : Temps de tâche", marginX, y);
      y += 9;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.text("Monsieur,", marginX, y);
      y += 6;
      const intro = doc.splitTextToSize(
        "Je vous prie de bien vouloir trouver ci-dessous nos temps de tâche en jours calendaires pour l'ensemble de l'opération :",
        rightX - marginX
      );
      doc.text(intro, marginX, y);
      y += intro.length * 5 + 4;

      // ── Tableau construit à partir des lignes éditées ──
      const ouvriersLabel = `${data.nombreOuvriers} ouvrier${data.nombreOuvriers > 1 ? "s" : ""}`;

      // Clé de partition utilisée selon le mode choisi dans la modale.
      // 'ensemble' → pas de partition, une seule colonne agrégée.
      const clePartition = modeGroupement === "batiment" ? "_parBat" : null;
      const avecGroupes = clePartition && groupes.length > 0;

      // Jours arrondis (entier, ≥1) par ligne éditée — c'est le total que
      // l'utilisateur voit et peut modifier dans la modale.
      const slots = lignesEditees.map(r => ({
        ...r,
        jourEquipe: Math.max(1, Math.ceil(Number(r.jourEquipe) || 0)),
      }));

      // Répartition brute par typologie et par groupe, en respectant le total
      // édité par l'utilisateur : si la ligne a une répartition d'origine
      // (_parBat) on la met à l'échelle pour que sa somme corresponde au
      // total édité, plutôt que d'ignorer silencieusement l'édition.
      const parGroupe = {}; // { typo: { groupe: joursBrut } }
      slots.forEach(r => {
        const typo = r.typologieCanonique || r.typologie || "—";
        if (!parGroupe[typo]) parGroupe[typo] = {};

        const part = avecGroupes ? r[clePartition] : null;
        const sommeBrutePart = part ? Object.values(part).reduce((s, v) => s + v, 0) : 0;

        if (part && sommeBrutePart > 0) {
          const echelle = r.jourEquipe / sommeBrutePart;
          Object.entries(part).forEach(([g, j]) => {
            const key = g || "—";
            parGroupe[typo][key] = (parGroupe[typo][key] || 0) + j * echelle;
          });
        } else {
          // Ligne manuelle, sous-section, ou sans répartition connue :
          // comptée dans le total de la ligne, sans colonne de groupe dédiée.
          parGroupe[typo]["__sansGroupe"] = (parGroupe[typo]["__sansGroupe"] || 0) + r.jourEquipe;
        }
      });

      const typologies = Object.keys(parGroupe);
      let totalParColonne = [], totalGeneral;
      // Valeurs entières prêtes à afficher, cohérentes avec le pied de tableau
      // (méthode du plus grand reste) — utilisées à la fois par les cellules
      // du corps du tableau ET par le pied, pour que tout soit synchronisé et
      // qu'aucune valeur à virgule n'apparaisse dans le PDF imprimé.
      let jourParTypoGroupe = {};  // { typo: { groupe: entier } }
      let totalParTypoEntier = {}; // { typo: entier }

      if (avecGroupes) {
        const colonnesArrondies = groupes.map(g => {
          const brut = typologies.map(t => parGroupe[t][g] || 0);
          return arrondirAvecTotalCoherent(brut);
        });
        totalParColonne = groupes.map((g, ci) => colonnesArrondies[ci].reduce((s, v) => s + v, 0));

        const totalBrutParTypo = typologies.map(t => Object.values(parGroupe[t]).reduce((s, v) => s + v, 0));
        const colonneTotalArrondie = arrondirAvecTotalCoherent(totalBrutParTypo);
        totalGeneral = colonneTotalArrondie.reduce((s, v) => s + v, 0);

        typologies.forEach((t, ti) => {
          jourParTypoGroupe[t] = {};
          groupes.forEach((g, gi) => { jourParTypoGroupe[t][g] = colonnesArrondies[gi][ti]; });
          totalParTypoEntier[t] = colonneTotalArrondie[ti];
        });
      } else {
        // Mode "Ensemble" : le total = somme des lignes déjà arrondies
        // (entières), jamais une somme brute — garantit un total entier
        // cohérent avec les lignes affichées.
        totalGeneral = slots.reduce((s, sl) => s + sl.jourEquipe, 0);
      }

      // ── Mise en page adaptative selon le nombre de bâtiments ──
      const chunks = avecGroupes ? decouper(groupes, MAX_BAT_PAR_TABLEAU) : [[]];
      const largeurUtile = pageWidth - marginX * 2;
      const largeurCol1 = paysage ? 60 : 75;
      // Nb de colonnes de référence (même largeur de colonne pour tous les blocs)
      const nbColsRef = avecGroupes ? chunks[0].length + 1 : 1;
      const colDataWidth = avecGroupes ? Math.min(32, (largeurUtile - largeurCol1) / nbColsRef) : 45;
      const dense = avecGroupes && nbColsRef > 6;
      const fontCorps = dense ? 8 : 9;
      const fontEntete = dense ? 7 : 8;
      const paddingCell = dense ? 1.8 : 3;
      const libelleBat = (g) => (groupes.length > SEUIL_PAYSAGE ? abregerBatiment(g) : g);

      const subStyle = { fontStyle: "italic", textColor: 80, cellPadding: { top: 2, bottom: 2, left: 10, right: 3 } };

      chunks.forEach((chunk, idx) => {
        const estDernier = idx === chunks.length - 1;
        // La colonne Total n'apparaît que sur le dernier tableau
        const nbDataCols = avecGroupes ? chunk.length + (estDernier ? 1 : 0) : 1;

        // Saut de page s'il ne reste plus assez de place pour démarrer un bloc
        if (idx > 0 && y > pageHeight - 50) { doc.addPage(); y = 16; }

        if (chunks.length > 1) {
          doc.setFont("helvetica", "italic");
          doc.setFontSize(8);
          doc.setTextColor(90, 90, 90);
          doc.text(
            `Tableau ${idx + 1}/${chunks.length}${estDernier ? "" : " — le total par ligne figure sur le dernier tableau"}`,
            marginX, y
          );
          doc.setTextColor(0, 0, 0);
          y += 3;
        }

        const head = avecGroupes
          ? [
              [
                { content: "COMPLEXE D'ETANCHEITE", rowSpan: 2, styles: { valign: "middle", halign: "left" } },
                { content: `NBRE DE JOUR D'INTERVENTION\n(*${ouvriersLabel})`, colSpan: nbDataCols, styles: { halign: "center" } },
              ],
              [
                ...chunk.map(g => ({ content: libelleBat(g), styles: { halign: "center", fontSize: fontEntete } })),
                ...(estDernier ? [{ content: "Total", styles: { halign: "center", fontSize: fontEntete, fontStyle: "bold" } }] : []),
              ],
            ]
          : [
              [
                { content: "COMPLEXE D'ETANCHEITE", styles: { halign: "left" } },
                { content: `NBRE DE JOUR D'INTERVENTION\n(*${ouvriersLabel})`, styles: { halign: "center" } },
              ],
            ];

        // Body : chaque slot devient une ligne, sous-sections incluses
        const body = slots.map(s => {
          if (s._sousSection) {
            const label = { content: `    \u2514 ${s.typologieCanonique}`, styles: subStyle };
            if (!avecGroupes) return [label, s.jourEquipe];
            return [label, ...chunk.map(() => ""), ...(estDernier ? [s.jourEquipe] : [])];
          }
          const typo = s.typologieCanonique || s.typologie || "\u2014";
          if (avecGroupes) {
            return [
              typo,
              ...chunk.map(g => {
                const v = jourParTypoGroupe[typo]?.[g] ?? 0;
                return v > 0 ? v : "";
              }),
              ...(estDernier ? [totalParTypoEntier[typo] ?? 0] : []),
            ];
          }
          return [typo, s.jourEquipe];
        });

        const footRow = avecGroupes
          ? [
              "TOTAL CHANTIER",
              ...chunk.map(g => totalParColonne[groupes.indexOf(g)]),
              ...(estDernier ? [totalGeneral] : []),
            ]
          : ["TOTAL CHANTIER", `${totalGeneral} jours`];

        const columnStyles = {};
        if (avecGroupes) columnStyles[0] = { cellWidth: largeurCol1 };
        for (let i = 1; i <= nbDataCols; i++) columnStyles[i] = { halign: "center", cellWidth: colDataWidth };

        autoTable(doc, {
          startY: y,
          head,
          body,
          foot: [footRow],
          theme: "grid",
          styles: { fontSize: fontCorps, cellPadding: paddingCell, lineColor: [0, 0, 0], lineWidth: 0.1, textColor: 20, overflow: "linebreak" },
          headStyles: { fillColor: [217, 217, 217], textColor: 20, fontStyle: "bold", lineColor: [0, 0, 0], lineWidth: 0.1 },
          footStyles: { fillColor: [217, 217, 217], textColor: 20, fontStyle: "bold", halign: "center", lineColor: [0, 0, 0], lineWidth: 0.1 },
          columnStyles,
          margin: { left: marginX, right: marginX },
          didParseCell: (hookData) => {
            if (hookData.section === "foot" && hookData.column.index === 0) {
              hookData.cell.styles.halign = "left";
            }
          },
        });

        y = doc.lastAutoTable.finalY + 8;
      });

      y += 2;

      // Assez de place pour les notes + signature (~65 mm) ? Sinon nouvelle page.
      if (y > pageHeight - 65) { doc.addPage(); y = 20; }

      // Chef de chantier : inchangé, aligné sur le total chantier.
      // Conducteur de travaux et réception/levée de réserves : saisis (ou
      // laissés par défaut) dans la modale d'export.
      const joursChefChantier = totalGeneral;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(0, 0, 0);
      doc.text("Ce chantier mobilisera également :", marginX, y);
      y += 6;
      doc.text(`•  ${joursConducteurTravaux} jours pour un conducteur de travaux,`, marginX + 4, y);
      y += 5;
      doc.text(`•  ${joursChefChantier} jours pour un chef de chantier.`, marginX + 4, y);
      y += 5;
      doc.text(`•  Réception et levée de réserves : ${joursReceptionLeveeReserves} jours`, marginX + 4, y);
      y += 5;

      doc.text("Nous vous prions d'agréer, Monsieur, nos salutations distinguées.", marginX, y);
      y += 16;

      const dateStr = new Date().toLocaleDateString("fr-FR");
      doc.text(`Fait à ${VILLE_SIGNATURE}, le ${dateStr}`, rightX, y, { align: "right" });
      y += 7;
      doc.setFont("helvetica", "bold");
      doc.text(`Bureau d'Etude ${ENTREPRISE.nom.replace(/\s*sarl$/i, "")}`, rightX, y, { align: "right" });

      const nomFichier = `temps-de-tache-${(projetNom || "projet").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`;
      doc.save(nomFichier);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="tt-page">
      <div className="tt-header">
        <div>
          <h2>Temps de tâche</h2>
          {projetNom && selectedProjetId && (
            <p className="tt-header-sub">{projetNom}</p>
          )}
        </div>
        {resultats.length > 0 && (
          <button
            type="button"
            className="tt-btn-changer"
            onClick={() => setModaleEdition(true)}
            disabled={exporting}
          >
            <IconDownload /> {exporting ? "Génération…" : "Exporter en PDF"}
          </button>
        )}
      </div>

      <div className="tt-layout">
        <SidebarProjets
          projets={projets}
          loading={projetsLoading}
          activeId={selectedProjetId}
          onSelect={handleSelect}
        />

        <div className="tt-main">
          {!selectedProjetId ? (
            <div className="tt-state">
              <p>Sélectionnez un projet dans la liste pour voir l'estimation.</p>
            </div>
          ) : loading && !data ? (
            <div className="tt-state">
              <div className="tt-spinner" />
              <p>Calcul en cours…</p>
            </div>
          ) : error ? (
            <div className="tt-state tt-state--error">
              <p>{error}</p>
            </div>
          ) : !data ? (
            <div className="tt-state">
              <p>Aucune zone à calculer pour ce projet.</p>
            </div>
          ) : (
            <>
              {resultats.length > 0 && (
                <div className="tt-stats">
                  <div className="tt-stat-card tt-stat-card--hero">
                    <span className="tt-stat-icon"><IconClock /></span>
                    <span className="tt-stat-label">Jours équipe</span>
                    <span className="tt-stat-value">{totalJoursArrondi}</span>
                  </div>
                  <div className="tt-stat-card tt-stat-card--projet">
                    <span className="tt-stat-icon"><IconBuilding /></span>
                    <span className="tt-stat-label">Projet</span>
                    <span className="tt-stat-value tt-stat-value--muted">{projetNom || "—"}</span>
                  </div>
                  <div className="tt-stat-card tt-stat-card--ouvriers">
                    <span className="tt-stat-icon"><IconUsers /></span>
                    <span className="tt-stat-label">Ouvriers</span>
                    <span className="tt-stat-value">{data.nombreOuvriers}</span>
                  </div>
                  <div className="tt-stat-card tt-stat-card--surface">
                    <span className="tt-stat-icon"><IconExpand /></span>
                    <span className="tt-stat-label">Montant total</span>
                    <span className="tt-stat-value">{Number(data.totalMontant || 0).toFixed(2)}</span>
                  </div>
                </div>
              )}

              <div className="tt-detail-head">
                <h3 className="tt-detail-title">Détail par zone</h3>
                {erreurs.length > 0 && (
                  <div className="tt-tabs">
                    <button
                      type="button"
                      className={`tt-tab ${tab === "calculees" ? "is-active" : ""}`}
                      onClick={() => setTab("calculees")}
                    >
                      Calculées ({resultats.length})
                    </button>
                    <button
                      type="button"
                      className={`tt-tab tt-tab--erreurs ${tab === "erreurs" ? "is-active" : ""}`}
                      onClick={() => setTab("erreurs")}
                    >
                      Non calculées ({erreurs.length})
                    </button>
                  </div>
                )}
              </div>

              {tab === "calculees" ? (
                resultats.length > 0 ? (
                  <div className="tt-rows-scroll">
                  <div className="tt-rows">
                    {resultats.map((r) => {
                      const surface = Number(r.surface) || 0;
                      const unite = r.unite === "ml" ? "ml" : "m²";
                      const pct = surfaceTotale > 0 ? (surface / surfaceTotale) * 100 : 0;

                      // Un champ de hauteur par accessoire multiplié par une hauteur
                      // (terre végétale, remontée drain/filtre, faïence…).
                      const champsHauteur = (r.accessoires || [])
                        .filter(a => a.avecHauteur && a.cleCanonique !== "terreVegetale")
                        .map(a => ({
                          cle: a.cleCanonique,
                          libelle: LIBELLE_HAUTEUR[a.cleCanonique] || "Hauteur (m)",
                          defaut: a.facteurHauteur,
                        }));
                      if (champsHauteur.length === 0 && r.hauteurRequise) {
                        champsHauteur.push({ cle: "zone", libelle: "Hauteur (m)", defaut: r.hauteur });
                      }
                      return (
                        <div className="tt-row" key={r.zone_id}>
                          <span className="tt-row-typologie">{r.typologie}</span>
                          <span className="tt-row-surface">{surface} {unite}</span>
                          <span className="tt-row-share">
                            <span className="tt-row-share-track">
                              <span className="tt-row-share-fill" style={{ width: `${pct}%` }} />
                            </span>
                            <span className="tt-row-share-pct">{pct.toFixed(0)}%</span>
                          </span>
                          <span className="tt-pill-temps">{Number(r.jourEquipe ?? r.tempsJours ?? 0).toFixed(2)} j</span>
                          {champsHauteur.length > 0 && (
                            <span style={{ gridColumn: "1 / -1", display: "flex", flexWrap: "wrap", gap: 16 }}>
                              {champsHauteur.map(c => (
                                <label className="tt-row-height" key={c.cle}>
                                  {c.libelle}
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={hauteurs[r.zone_id]?.[c.cle] ?? ""}
                                    placeholder={String(c.defaut)}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setHauteurs((prev) => ({
                                        ...prev,
                                        [r.zone_id]: { ...(prev[r.zone_id] || {}), [c.cle]: val },
                                      }));
                                    }}
                                  />
                                </label>
                              ))}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  </div>
                ) : (
                  <div className="tt-state">
                    <p>Aucune zone à calculer pour ce projet.</p>
                  </div>
                )
              ) : (
                <div className="tt-rows-scroll">
                <div className="tt-rows">
                  {erreurs.map((e, i) => (
                    <div className="tt-row tt-row--erreur" key={e.zone_id ?? i}>
                      <span>
                        <span className="tt-row-erreur-title">
                          Zone #{e.zone_id} — {e.typologie || "typologie inconnue"}
                        </span>
                        <span className="tt-row-erreur-msg">{e.message}</span>
                      </span>
                    </div>
                  ))}
                </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {modaleEdition && (
        <ModalePdfEdition
          typologies={(() => {
            // Regrouper par typologie et sommer les jours, en gardant la
            // répartition par bâtiment (_parBat) pour l'export PDF.
            const map = {};
            const ordre = [];
            resultats.forEach(r => {
              const typo = r.typologieCanonique || r.typologie || "—";
              const bat  = r.batiment || "";
              if (!map[typo]) { map[typo] = { typologieCanonique: typo, jourEquipe: 0, _parBat: {} }; ordre.push(typo); }
              const j = r.jourEquipe ?? r.tempsJours ?? 0;
              map[typo]._parBat[bat] = (map[typo]._parBat[bat] || 0) + j;
              map[typo].jourEquipe = Object.values(map[typo]._parBat).reduce((s, v) => s + v, 0);
            });
            return ordre.map(k => map[k]);
          })()}
          onConfirmer={exporterPdf}
          onAnnuler={() => setModaleEdition(false)}
        />
      )}
    </div>
  );
}