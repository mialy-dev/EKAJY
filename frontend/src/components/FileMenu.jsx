import { useState, useEffect } from "react";
import { projetService, constatService } from "../services/api";
import { sauvegarderDossierProjet } from "../utils/localSave";
import { genererPVHTML } from "../utils/genererPVHTML";
import "../styles/FileMenu.css";

function FileMenuIcon({ name }) {
  switch (name) {
    case "list":
      return (
        <svg viewBox="0 0 24 24" className="fm-icon fm-icon--blue" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <line x1="4" y1="6" x2="20" y2="6" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="18" x2="20" y2="18" />
        </svg>
      );
    case "folder":
      return (
        <svg viewBox="0 0 24 24" className="fm-icon fm-icon--amber" fill="currentColor">
          <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.4a1.5 1.5 0 0 1 1.06.44L11 6.5A1.5 1.5 0 0 0 12.06 7H19.5A1.5 1.5 0 0 1 21 8.5v9A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z" />
        </svg>
      );
    case "save":
      return (
        <svg viewBox="0 0 24 24" className="fm-icon fm-icon--blue" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
          <path d="M4 4.5A1.5 1.5 0 0 1 5.5 3h9.4a1.5 1.5 0 0 1 1.06.44l2.6 2.6A1.5 1.5 0 0 1 19 7.1V19.5A1.5 1.5 0 0 1 17.5 21h-12A1.5 1.5 0 0 1 4 19.5z" />
          <rect x="7.5" y="13" width="9" height="7" /><rect x="8" y="3.5" width="6" height="4" />
        </svg>
      );
    case "info":
      return (
        <svg viewBox="0 0 24 24" className="fm-icon fm-icon--blue">
          <circle cx="12" cy="12" r="10" fill="currentColor" />
          <rect x="11" y="10" width="2" height="6.5" rx="1" fill="#fff" />
          <rect x="11" y="6.5" width="2" height="2" rx="1" fill="#fff" />
        </svg>
      );
    case "close":
      return (
        <svg viewBox="0 0 24 24" className="fm-icon fm-icon--gray" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
          <line x1="5" y1="5" x2="19" y2="19" /><line x1="19" y1="5" x2="5" y2="19" />
        </svg>
      );
    case "help":
      return (
        <svg viewBox="0 0 24 24" className="fm-icon fm-icon--blue">
          <circle cx="12" cy="12" r="10" fill="currentColor" />
          <text x="12" y="16.5" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">?</text>
        </svg>
      );
    case "play":
      return (
        <svg viewBox="0 0 24 24" className="fm-icon fm-icon--red">
          <circle cx="12" cy="12" r="10" fill="currentColor" />
          <path d="M10 8.3 16 12l-6 3.7z" fill="#fff" />
        </svg>
      );
    case "power":
      return (
        <svg viewBox="0 0 24 24" className="fm-icon fm-icon--red">
          <circle cx="12" cy="12" r="10" fill="currentColor" />
          <path d="M12 6v5" stroke="#fff" strokeWidth="2" strokeLinecap="round" fill="none" />
          <path d="M8.5 8.5a5 5 0 1 0 7 0" stroke="#fff" strokeWidth="2" strokeLinecap="round" fill="none" />
        </svg>
      );
    case "cloud":
      return (
        <svg viewBox="0 0 24 24" className="fm-icon fm-icon--cloud" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
          <path d="M7 18a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 16.9 8.5 4.5 4.5 0 0 1 16.5 18z" />
        </svg>
      );
    default:
      return null;
  }
}

const MENU_ITEMS_BASE = [
  { key: "liste",       label: "Liste des projets",    icon: "list"   },
  { key: "ouvrir",      label: "Ouvrir...",             icon: "folder" },
  { key: "enregistrer", label: "Enregistrer",           icon: "save"   },
  { key: "proprietes",  label: "Propriétés",            icon: "info"   },
  { key: "fermer",      label: "Fermer",                icon: "close"  },
  { key: "aide",        label: "Aide",                  icon: "help"   },
  { key: "tutoriel",    label: "Tutoriel en ligne",     icon: "play"   },
  { key: "apropos",     label: "À propos de E-Kajy...", icon: "info"   },
  { key: "quitter",     label: "Quitter",               icon: "power"  },
];

// ── Modal Ouvrir ──────────────────────────────────────────────
function ModalOuvrir({ onSelect, onClose }) {
  const [projets,  setProjets]  = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [search,   setSearch]   = useState("");

  useEffect(() => {
    projetService.obtenirTous()
      .then(res => setProjets(res.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtered = projets.filter(p =>
    p.nom?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="fm-modal-overlay" onClick={onClose}>
      <div className="fm-modal" onClick={e => e.stopPropagation()}>
        <div className="fm-modal-header">
          <span>Ouvrir un projet</span>
          <button type="button" onClick={onClose}>✕</button>
        </div>
        <div className="fm-modal-body">
          <input
            className="fm-modal-search"
            placeholder="Rechercher un projet…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            autoFocus
          />
          {loading ? (
            <p className="fm-modal-empty">Chargement…</p>
          ) : filtered.length === 0 ? (
            <p className="fm-modal-empty">Aucun projet trouvé</p>
          ) : (
            <ul className="fm-modal-list">
              {filtered.map(p => (
                <li key={p.id}>
                  <button type="button" className="fm-modal-item" onClick={() => onSelect(p.id)}>
                    <FileMenuIcon name="cloud" />
                    <span className="fm-modal-item-name">{p.nom}</span>
                    <span className="fm-modal-item-meta">
                      {p.adresse && `${p.adresse} · `}{p.phase || ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Modal Enregistrer ─────────────────────────────────────────
function ModalEnregistrer({ onClose }) {
  const [projets,  setProjets]  = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [saving,   setSaving]   = useState(null);
  const [search,   setSearch]   = useState("");
  const [msg,      setMsg]      = useState({});

  useEffect(() => {
    projetService.obtenirTous()
      .then(res => {
        const sorted = (res.data || [])
          .sort((a, b) => new Date(b.updated_at || b.created_at) - new Date(a.updated_at || a.created_at))
          .slice(0, 20);
        setProjets(sorted);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtered = projets.filter(p =>
    p.nom?.toLowerCase().includes(search.toLowerCase())
  );

  const handleSave = async (p) => {
    setSaving(p.id);
    try {
      // 1. Charger les constats du projet
      const constatsRes = await constatService.obtenirParProjet(p.id);
      const constats = constatsRes.data || [];

      // 2. Générer le HTML de chaque constat
      const constatsHtml = await Promise.all(
        constats.map(async (c) => {
          const detailRes = await constatService.obtenirPlansAvecAnnotations(c.id);
          const plans = detailRes.data || [];
          const html = genererPVHTML(c, plans, {}, [], [], null, p.logo_maitre_douvrage || null);
          const nom = (c.titre_constat || `constat_${c.id}`).replace(/[^a-z0-9_-]/gi, '_');
          return { nom, html };
        })
      );

      // 3. Save the project folder
      const result = await sauvegarderDossierProjet(p.nom, constatsHtml);

      if (result.aborted) { setSaving(null); return; }
      if (result.unsupported) {
        setMsg(prev => ({ ...prev, [p.id]: '⚠️ Navigateur non supporté (utilise Chrome/Edge)' }));
      } else {
        setMsg(prev => ({ ...prev, [p.id]: result.ok ? `✔ Dossier enregistré (${constats.length} constat${constats.length !== 1 ? 's' : ''})` : '✖ Erreur' }));
      }
    } catch (e) {
      console.error(e);
      setMsg(prev => ({ ...prev, [p.id]: '✖ Erreur' }));
    }
    setSaving(null);
  };

  return (
    <div className="fm-modal-overlay" onClick={onClose}>
      <div className="fm-modal" onClick={e => e.stopPropagation()}>
        <div className="fm-modal-header">
          <span>Enregistrer un projet</span>
          <button type="button" onClick={onClose}>✕</button>
        </div>
        <div className="fm-modal-body">
          <p className="fm-modal-hint">
            Choisissez un projet — un dossier sera créé avec le fichier projet + les constats en PDF.
          </p>
          <input
            className="fm-modal-search"
            placeholder="Rechercher un projet…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            autoFocus
          />
          {loading ? (
            <p className="fm-modal-empty">Chargement…</p>
          ) : filtered.length === 0 ? (
            <p className="fm-modal-empty">Aucun projet trouvé</p>
          ) : (
            <ul className="fm-modal-list">
              {filtered.map(p => (
                <li key={p.id}>
                  <button
                    type="button"
                    className="fm-modal-item"
                    onClick={() => handleSave(p)}
                    disabled={saving === p.id}
                  >
                    <FileMenuIcon name="save" />
                    <span className="fm-modal-item-name">{p.nom}</span>
                    <span className="fm-modal-item-meta">
                      {msg[p.id] || (saving === p.id ? 'Génération en cours…' : (p.adresse || ''))}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Modal Propriétés ─────────────────────────────────────────
function ModalProprietes({ projetId, onClose }) {
  const [result, setResult] = useState({ id: null, data: null });
  const loading = Boolean(projetId) && result.id !== projetId;
  const projet = (projetId && result.id === projetId) ? result.data : null;

  useEffect(() => {
    if (!projetId) return;
    let cancelled = false;
    projetService.obtenirParId(projetId)
      .then(res => { if (!cancelled) setResult({ id: projetId, data: res.data }); })
      .catch(() => { if (!cancelled) setResult({ id: projetId, data: null }); });
    return () => { cancelled = true; };
  }, [projetId]);

  const rows = projet ? [
    ["Nom",          projet.nom],
    ["Adresse",      projet.adresse],
    ["Code postal",  projet.code_postal],
    ["Téléphone",    projet.telephone],
    ["Email",        projet.email],
    ["Nature",       projet.nature],
    ["Phase",        projet.phase],
    ["Surface",      projet.surface ? `${projet.surface} m²` : "—"],
    ["Nb zones",     projet.nb_zones_travaux ?? "—"],
    ["Statut",       projet.statut],
  ] : [];

  return (
    <div className="fm-modal-overlay" onClick={onClose}>
      <div className="fm-modal" onClick={e => e.stopPropagation()}>
        <div className="fm-modal-header">
          <span>Propriétés du projet</span>
          <button type="button" onClick={onClose}>✕</button>
        </div>
        <div className="fm-modal-body">
          {loading ? (
            <p className="fm-modal-empty">Chargement…</p>
          ) : !projet ? (
            <p className="fm-modal-empty">Aucun projet ouvert</p>
          ) : (
            <table className="fm-props-table">
              <tbody>
                {rows.map(([label, val]) => (
                  <tr key={label}>
                    <td className="fm-props-label">{label}</td>
                    <td className="fm-props-val">{val || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Composant principal ─────────────────────────────────────────
export default function FileMenu({
  activeItem = "liste",
  onMenuItemClick,
  onClose,
  currentProjetId,
  onOuvrirProjet,
  currentUser,
  onTabChange,
}) {
  const [modal,         setModal]         = useState(null); // "ouvrir" | "proprietes" | "enregistrer"
  const [recentProjets, setRecentProjets] = useState([]);
  const [loadingRecent, setLoadingRecent] = useState(true);

  useEffect(() => {
    projetService.obtenirTous()
      .then(res => {
        const sorted = (res.data || [])
          .sort((a, b) => new Date(b.updated_at || b.created_at) - new Date(a.updated_at || a.created_at))
          .slice(0, 7);
        setRecentProjets(sorted);
      })
      .catch(() => {})
      .finally(() => setLoadingRecent(false));
  }, []);

  const handleItemClick = (key) => {
    if (key === "ouvrir")             { setModal("ouvrir");       return; }
    if (key === "proprietes")         { setModal("proprietes");   return; }
    if (key === "enregistrer")        { setModal("enregistrer");  return; }
    if (key === "parametres-entete")  { onTabChange?.("parametres-entete"); return; }
    onMenuItemClick?.(key);
  };

  const menuItems = currentUser?.role === 'editeur'
    ? [...MENU_ITEMS_BASE.slice(0, 4), { key: "parametres-entete", label: "Paramètres entreprise", icon: "info" }, ...MENU_ITEMS_BASE.slice(4)]
    : MENU_ITEMS_BASE;

  const fmt = (d) => d ? new Date(d).toLocaleDateString("fr-FR") : "";

  return (
    <>
      <div className="file-menu-overlay" onClick={onClose} />

      <div className="file-menu" onClick={e => e.stopPropagation()}>

        <aside className="file-menu__sidebar">
          <ul className="file-menu__list">
            {menuItems.map((item) => (
              <li key={item.key}>
                <button
                  type="button"
                  className={`file-menu__item ${item.key === activeItem ? "file-menu__item--active" : ""}`}
                  onClick={() => handleItemClick(item.key)}
                >
                  <FileMenuIcon name={item.icon} />
                  <span>{item.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="file-menu__content">
          <h2 className="file-menu__title">Projets récents</h2>
          {loadingRecent ? (
            <p className="fm-loading">Chargement…</p>
          ) : recentProjets.length === 0 ? (
            <p className="fm-loading">Aucun projet</p>
          ) : (
            <ul className="file-menu__projects">
              {recentProjets.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    className="file-menu__project"
                    onClick={() => { onOuvrirProjet?.(p.id); }}
                  >
                    <FileMenuIcon name="cloud" />
                    <span className="file-menu__project-name">{p.nom}</span>
                    {fmt(p.updated_at || p.created_at) && (
                      <span className="file-menu__project-date">({fmt(p.updated_at || p.created_at)})</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {modal === "ouvrir" && (
        <ModalOuvrir
          onSelect={(id) => { setModal(null); onOuvrirProjet?.(id); }}
          onClose={() => setModal(null)}
        />
      )}

      {modal === "enregistrer" && (
        <ModalEnregistrer onClose={() => setModal(null)} />
      )}

      {modal === "proprietes" && (
        <ModalProprietes
          projetId={currentProjetId}
          onClose={() => setModal(null)}
        />
      )}
    </>
  );
}