import { useState, useEffect, useRef } from "react";
import { FilePlus, FilePen, Trash2, FolderOpen, Bell, CheckCheck, MoreHorizontal, Users, Clock, FileText } from "lucide-react";
import api from "../services/api";
import "../styles/HistoriquePanel.css";

const TYPE_META = {
  // Constats
  constat_cree:             { icon: <FilePlus  size={15} />, label: "Création",       accent: "#2563eb", tag: "Création",      tagBg: "#eef3ff", tagColor: "#2563eb" },
  constat_modifie:          { icon: <FilePen   size={15} />, label: "Modification",   accent: "#7c3aed", tag: "Modification",  tagBg: "#f5f0ff", tagColor: "#7c3aed" },
  constat_supprime:         { icon: <Trash2    size={15} />, label: "Suppression",    accent: "#dc2626", tag: "Suppression",   tagBg: "#fee2e2", tagColor: "#dc2626" },
  // Projets
  projet_cree:              { icon: <FolderOpen size={15} />, label: "Création",      accent: "#059669", tag: "Création",      tagBg: "#dcfce7", tagColor: "#059669" },
  projet_modifie:           { icon: <FolderOpen size={15} />, label: "Modification",  accent: "#d97706", tag: "Modification",  tagBg: "#fef9c3", tagColor: "#d97706" },
  projet_assigne:           { icon: <FolderOpen size={15} />, label: "Assignation",   accent: "#0284c7", tag: "Assignation",   tagBg: "#e0f2fe", tagColor: "#0284c7" },
  // Demandes
  demande_affectation:      { icon: <Users size={15} />,      label: "Demande",       accent: "#b45309", tag: "Demande",       tagBg: "#fef3c7", tagColor: "#b45309" },
  demande_acceptee:         { icon: <Users size={15} />,      label: "Acceptée",      accent: "#059669", tag: "Acceptée",      tagBg: "#dcfce7", tagColor: "#059669" },
  demande_refusee:          { icon: <Users size={15} />,      label: "Refusée",       accent: "#dc2626", tag: "Refusée",       tagBg: "#fee2e2", tagColor: "#dc2626" },
  // Responsable
  responsable_designe:      { icon: <Users size={15} />,      label: "Responsable",   accent: "#0284c7", tag: "Responsable",   tagBg: "#e0f2fe", tagColor: "#0284c7" },
  responsable_change_admin: { icon: <Users size={15} />,      label: "Responsable",   accent: "#0284c7", tag: "Responsable",   tagBg: "#e0f2fe", tagColor: "#0284c7" },
  // PV & Deadlines
  pv_finalise:              { icon: <FileText size={15} />,   label: "PV finalisé",   accent: "#059669", tag: "PV finalisé",   tagBg: "#dcfce7", tagColor: "#059669" },
  deadline_reserve:         { icon: <Clock size={15} />,      label: "Échéance",      accent: "#dc2626", tag: "Échéance",      tagBg: "#fee2e2", tagColor: "#dc2626" },
};
const DEFAULT_META = { icon: <Bell size={15} />, label: "Notification", accent: "#64748b", tag: "Info", tagBg: "#f1f5f9", tagColor: "#64748b" };

function formatMessage(type, message, projet_nom, titre_constat) {
  switch (type) {
    case 'projet_modifie':
      return <><strong>{projet_nom || message.replace('Projet modifié : ', '')}</strong> a été modifié</>;
    case 'projet_cree':
      return <>Nouveau projet <strong>{projet_nom || message}</strong> créé</>;
    case 'projet_assigne':
      return <>Vous avez été assigné au projet <strong>{projet_nom || message.replace('Vous avez été assigné au projet : ', '')}</strong></>;
    case 'constat_cree':
      return <>Nouveau constat <strong>{titre_constat || message}</strong> créé</>;
    case 'constat_modifie':
      return <>Constat <strong>{titre_constat || message}</strong> modifié</>;
    case 'constat_supprime': {
      const nom = message.replace(/.*constat\s*:\s*/i, '');
      return <>Constat <strong>{nom}</strong> supprimé</>;
    }
    case 'responsable_designe':
      return <>Vous êtes responsable du projet <strong>{projet_nom || message.replace('Vous êtes désigné(e) responsable du projet : ', '')}</strong></>;
    case 'responsable_change_admin': {
      const arrow = message.match(/→\s*(.+)$/);
      const nouveau = arrow ? arrow[1].trim() : '';
      return <>Responsable du projet <strong>{projet_nom}</strong> changé{nouveau ? <> → <strong>{nouveau}</strong></> : null}</>;
    }
    case 'demande_affectation':
      return <>Nouvelle demande d'affectation sur <strong>{projet_nom || message}</strong></>;
    case 'demande_acceptee':
      return <>Votre demande sur <strong>{projet_nom || message}</strong> a été <strong style={{color:'#059669'}}>acceptée</strong></>;
    case 'demande_refusee':
      return <>Votre demande sur <strong>{projet_nom || message}</strong> a été <strong style={{color:'#dc2626'}}>refusée</strong></>;
    case 'pv_finalise':
      return <>PV <strong>{titre_constat || message}</strong> finalisé</>;
    case 'deadline_reserve': {
      const match = message.match(/Réserve n°(\d+).*?"(.+?)".*?(\d+ jours?|AUJOURD'HUI|demain)/i);
      if (match) return <>Réserve n°<strong>{match[1]}</strong> — <strong>{match[2]}</strong> à lever <strong style={{color:'#dc2626'}}>{match[3].toLowerCase()}</strong></>;
      return <>{message.replace(/^⚠️\s*/, '')}</>;
    }
    default:
      return <>{message}</>;
  }
}

function tempsRelatif(date) {
  const diff = Math.floor((Date.now() - new Date(date)) / 1000);
  if (diff < 60)        return "À l'instant";
  if (diff < 3600)      return `Il y a ${Math.floor(diff / 60)} min`;
  if (diff < 86400)     return `Il y a ${Math.floor(diff / 3600)} h`;
  if (diff < 86400 * 7) return `Il y a ${Math.floor(diff / 86400)} j`;
  return new Date(date).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
}

function NotifItem({ n, onMarquerLu, onSupprimer, selectionMode, selected, onToggleSelect }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const meta = TYPE_META[n.type] || DEFAULT_META;

  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [menuOpen]);

  const handleClick = () => {
    if (selectionMode) { onToggleSelect(n.id); return; }
    if (!n.lu) onMarquerLu(n.id);
  };

  return (
    <div
      className={`hn-item${n.lu ? "" : " hn-item--unread"}${selected ? " hn-item--selected" : ""}`}
      onClick={handleClick}
    >
      {/* Barre accent gauche */}
      {!n.lu && !selectionMode && <span className="hn-accent-bar" style={{ background: meta.accent }} />}

      {/* Checkbox en mode sélection */}
      {selectionMode && (
        <input type="checkbox" className="hn-checkbox" checked={selected} onChange={() => onToggleSelect(n.id)} onClick={e => e.stopPropagation()} />
      )}

      {/* Icône */}
      <div className="hn-icon-wrap" style={{ color: meta.accent }}>
        {meta.icon}
      </div>

      {/* Corps */}
      <div className="hn-body">
        <p className="hn-message">
          {formatMessage(n.type, n.message, n.projet_nom, n.titre_constat)}
        </p>
        <div className="hn-meta">
          <span className="hn-tag" style={{ background: meta.tagBg, color: meta.tagColor }}>{meta.tag}</span>
          <span className="hn-time">{tempsRelatif(n.created_at)}</span>
        </div>
      </div>

      {/* Point non lu */}
      {!n.lu && !selectionMode && <span className="hn-dot" style={{ background: meta.accent }} />}

      {/* Menu options */}
      {!selectionMode && (
        <div className="hn-menu-wrap" ref={menuRef} onClick={e => e.stopPropagation()}>
          <button className="hn-more-btn" onClick={() => setMenuOpen(p => !p)} title="Options">
            <MoreHorizontal size={15} />
          </button>
          {menuOpen && (
            <div className="hn-dropdown">
              {!n.lu && (
                <button onClick={() => { setMenuOpen(false); onMarquerLu(n.id); }}>
                  <CheckCheck size={13} /> Marquer comme lu
                </button>
              )}
              <button className="hn-dropdown--danger" onClick={() => { setMenuOpen(false); onSupprimer(n.id); }}>
                <Trash2 size={13} /> Supprimer
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function HistoriquePanel({ onBadgeChange }) {
  const [notifs,      setNotifs]      = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [filtre,      setFiltre]      = useState("tout");
  const [selectionMode, setSelectionMode] = useState(false);
  const [selection,   setSelection]   = useState(new Set());

  useEffect(() => {
    let cancelled = false;
    api.get("/notifications")
      .then(({ data }) => {
        if (cancelled) return;
        setNotifs(data.data || []);
        onBadgeChange?.(data.nonLues || 0);
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [onBadgeChange]);

  const marquerLu = async (id) => {
    await api.patch(`/notifications/${id}/lu`);
    setNotifs(prev => {
      const updated = prev.map(n => n.id === id ? { ...n, lu: true } : n);
      onBadgeChange?.(updated.filter(n => !n.lu).length);
      return updated;
    });
  };

  const toutLire = async () => {
    await api.patch("/notifications/lire-tout");
    setNotifs(prev => prev.map(n => ({ ...n, lu: true })));
    onBadgeChange?.(0);
  };

  const supprimer = async (id) => {
    await api.delete(`/notifications/${id}`);
    setNotifs(prev => {
      const updated = prev.filter(n => n.id !== id);
      onBadgeChange?.(updated.filter(n => !n.lu).length);
      return updated;
    });
  };

  const supprimerTout = async () => {
    await api.delete("/notifications/tout");
    setNotifs([]);
    onBadgeChange?.(0);
  };

  const supprimerSelection = async () => {
    const ids = [...selection];
    await api.delete("/notifications/selection", { data: { ids } });
    setNotifs(prev => {
      const updated = prev.filter(n => !selection.has(n.id));
      onBadgeChange?.(updated.filter(n => !n.lu).length);
      return updated;
    });
    setSelection(new Set());
    setSelectionMode(false);
  };

  const toggleSelect = (id) => {
    setSelection(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const nonLues = notifs.filter(n => !n.lu).length;
  const liste   = filtre === "nonLues" ? notifs.filter(n => !n.lu) : notifs;

  const toutSelectionner = () => {
    if (selection.size === liste.length) setSelection(new Set());
    else setSelection(new Set(liste.map(n => n.id)));
  };

  return (
    <aside className="hn-panel">

      <div className="hn-header">
        <div className="hn-header-left">
          <Bell size={16} strokeWidth={2} className="hn-header-icon" />
          <span className="hn-header-title">Notifications</span>
          {nonLues > 0 && <span className="hn-header-badge">{nonLues}</span>}
        </div>
        <div className="hn-header-actions">
          {nonLues > 0 && !selectionMode && (
            <button className="hn-lire-tout" onClick={toutLire} title="Tout marquer comme lu">
              <CheckCheck size={14} /><span>Tout lire</span>
            </button>
          )}
          {notifs.length > 0 && (
            <button
              className={`hn-select-btn${selectionMode ? " hn-select-btn--active" : ""}`}
              onClick={() => { setSelectionMode(p => !p); setSelection(new Set()); }}
              title="Sélectionner"
            >
              <CheckCheck size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Barre d'actions sélection */}
      {selectionMode && (
        <div className="hn-selection-bar">
          <button className="hn-sel-action" onClick={toutSelectionner}>
            {selection.size === liste.length ? "Désélectionner tout" : "Tout sélectionner"}
          </button>
          <div style={{ display: "flex", gap: 6 }}>
            {selection.size > 0 && (
              <button className="hn-sel-action hn-sel-action--danger" onClick={supprimerSelection}>
                <Trash2 size={12} /> Supprimer ({selection.size})
              </button>
            )}
            <button className="hn-sel-action hn-sel-action--danger" onClick={supprimerTout}>
              <Trash2 size={12} /> Tout effacer
            </button>
          </div>
        </div>
      )}

      <div className="hn-filtres">
        <button className={`hn-filtre${filtre === "tout" ? " hn-filtre--active" : ""}`} onClick={() => setFiltre("tout")}>
          Tout
        </button>
        <button className={`hn-filtre${filtre === "nonLues" ? " hn-filtre--active" : ""}`} onClick={() => setFiltre("nonLues")}>
          Non lues {nonLues > 0 && <span className="hn-filtre-badge">{nonLues}</span>}
        </button>
      </div>

      <div className="hn-list">
        {loading && <p className="hn-empty">Chargement…</p>}
        {!loading && liste.length === 0 && (
          <div className="hn-empty-state">
            <Bell size={28} strokeWidth={1.2} />
            <p>{filtre === "nonLues" ? "Aucune notification non lue" : "Aucune notification"}</p>
          </div>
        )}
        {liste.map(n => (
          <NotifItem
            key={n.id} n={n}
            onMarquerLu={marquerLu}
            onSupprimer={supprimer}
            selectionMode={selectionMode}
            selected={selection.has(n.id)}
            onToggleSelect={toggleSelect}
          />
        ))}
      </div>

    </aside>
  );
}