import { useState, useEffect } from "react";
import { Bell, FileText, FolderOpen, Trash2, Settings, X, Users, Clock } from "lucide-react";
import api from "../services/api";
import "../styles/NotificationPanel.css";

const TYPE_META = {
  // Constats
  constat_cree:            { icon: <FileText size={14} />,   label: "Création",      labelBg: "#eef3ff", labelColor: "#4f6ef7", bg: "#eef3ff", color: "#4f6ef7" },
  constat_modifie:         { icon: <FileText size={14} />,   label: "Modification",  labelBg: "#f5f0ff", labelColor: "#7c3aed", bg: "#f5f0ff", color: "#7c3aed" },
  constat_supprime:        { icon: <Trash2   size={14} />,   label: "Suppression",   labelBg: "#fee2e2", labelColor: "#dc2626", bg: "#fee2e2", color: "#dc2626" },
  // Projets
  projet_cree:             { icon: <FolderOpen size={14} />, label: "Création",      labelBg: "#dcfce7", labelColor: "#059669", bg: "#dcfce7", color: "#059669" },
  projet_modifie:          { icon: <FolderOpen size={14} />, label: "Modification",  labelBg: "#fef9c3", labelColor: "#d97706", bg: "#fef9c3", color: "#d97706" },
  projet_assigne:          { icon: <FolderOpen size={14} />, label: "Assignation",   labelBg: "#e0f2fe", labelColor: "#0284c7", bg: "#e0f2fe", color: "#0284c7" },
  // Demandes
  demande_affectation:     { icon: <Users     size={14} />,  label: "Demande",       labelBg: "#fef3c7", labelColor: "#b45309", bg: "#fef3c7", color: "#b45309" },
  demande_acceptee:        { icon: <Users     size={14} />,  label: "Acceptée",      labelBg: "#dcfce7", labelColor: "#059669", bg: "#dcfce7", color: "#059669" },
  demande_refusee:         { icon: <Users     size={14} />,  label: "Refusée",       labelBg: "#fee2e2", labelColor: "#dc2626", bg: "#fee2e2", color: "#dc2626" },
  // Responsable
  responsable_designe:     { icon: <Users     size={14} />,  label: "Responsable",   labelBg: "#e0f2fe", labelColor: "#0284c7", bg: "#e0f2fe", color: "#0284c7" },
  responsable_change_admin:{ icon: <Users     size={14} />,  label: "Responsable",   labelBg: "#e0f2fe", labelColor: "#0284c7", bg: "#e0f2fe", color: "#0284c7" },
  // PV & Deadlines
  pv_finalise:             { icon: <FileText size={14} />,   label: "PV finalisé",   labelBg: "#dcfce7", labelColor: "#059669", bg: "#dcfce7", color: "#059669" },
  deadline_reserve:        { icon: <Clock    size={14} />,   label: "Échéance",      labelBg: "#fee2e2", labelColor: "#dc2626", bg: "#fee2e2", color: "#dc2626" },
};

const AVATAR_COLORS = [
  "#4f6ef7","#7c3aed","#059669","#d97706","#dc2626",
  "#0891b2","#be185d","#65a30d","#ea580c","#6366f1",
];

function getInitiales(nom = "") {
  const parts = nom.trim().split(" ");
  return parts.length >= 2
    ? (parts[0][0] + parts[1][0]).toUpperCase()
    : nom.slice(0, 2).toUpperCase();
}

function getAvatarColor(nom = "") {
  let hash = 0;
  for (let i = 0; i < nom.length; i++) hash = nom.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function tempsRelatif(date) {
  const diff = Math.floor((Date.now() - new Date(date)) / 1000);
  if (diff < 60)    return "À l'instant";
  if (diff < 3600)  return `Il y a ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `Il y a ${Math.floor(diff / 3600)} h`;
  return new Date(date).toLocaleDateString("fr-FR");
}

// Découpe le message en parties pour mettre en gras le nom de l'objet
function parseMessage(message = "") {
  // Format attendu : "X a créé/modifié le constat **Titre**"
  const match = message.match(/^(.*?)\s+(a\s+\w+(?:\s+\w+)?)\s+(.*?)(?:\s+:\s+(.+))?$/);
  if (!match) return <span>{message}</span>;
  const [, auteur, action, objet, detail] = match;
  return (
    <span>
      <strong>{auteur}</strong> {action} <strong>{objet}</strong>
      {detail && <> : <strong>{detail}</strong></>}
    </span>
  );
}

export default function NotificationPanel({ onClose, onBadgeChange }) {
  const [notifs,  setNotifs]  = useState([]);
  const [loading, setLoading] = useState(true);
  const [onglet,  setOnglet]  = useState("inbox"); // inbox | general | archived

  useEffect(() => {
    let cancelled = false;
    api.get("/notifications")
      .then(({ data }) => {
        if (cancelled) return;
        setNotifs(data.data || []);
        onBadgeChange?.(data.nonLues || 0);
      })
      .catch((e) => console.error(e))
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

  const supprimer = async (id, e) => {
    e.stopPropagation();
    await api.delete(`/notifications/${id}`);
    setNotifs(prev => {
      const updated = prev.filter(n => n.id !== id);
      onBadgeChange?.(updated.filter(n => !n.lu).length);
      return updated;
    });
  };

  const nonLues   = notifs.filter(n => !n.lu).length;
  const archivees = notifs.filter(n => n.lu);
  const actives   = notifs.filter(n => !n.lu);

  const listeAffichee =
    onglet === "inbox"    ? actives  :
    onglet === "general"  ? notifs   :
    archivees;

  return (
    <div className="np-wrapper">
      {/* ── Header ── */}
      <div className="np-header">
        <span className="np-title">Notifications</span>
        <div className="np-header-actions">
          {nonLues > 0 && (
            <button className="np-mark-all" onClick={toutLire}>Tout marquer lu</button>
          )}
          <button className="np-icon-btn" onClick={onClose}><X size={15} /></button>
        </div>
      </div>

      {/* ── Onglets ── */}
      <div className="np-tabs">
        <button className={`np-tab${onglet === "inbox"   ? " np-tab--active" : ""}`} onClick={() => setOnglet("inbox")}>
          Inbox {nonLues > 0 && <span className="np-tab-badge">{nonLues}</span>}
        </button>
        <button className={`np-tab${onglet === "general" ? " np-tab--active" : ""}`} onClick={() => setOnglet("general")}>
          Général {notifs.length > 0 && <span className="np-tab-badge np-tab-badge--grey">{notifs.length}</span>}
        </button>
        <span className="np-tab-sep">|</span>
        <button className={`np-tab${onglet === "archived" ? " np-tab--active" : ""}`} onClick={() => setOnglet("archived")}>
          Archivées
        </button>
        <button className="np-icon-btn np-settings-btn" title="Paramètres"><Settings size={14} /></button>
      </div>

      {/* ── Liste ── */}
      <div className="np-list">
        {loading && <p className="np-empty">Chargement…</p>}
        {!loading && listeAffichee.length === 0 && (
          <p className="np-empty">
            <Bell size={28} strokeWidth={1.5} />
            Aucune notification
          </p>
        )}

        {listeAffichee.map((n) => {
          const meta     = TYPE_META[n.type] || { color: "#4f6ef7", bg: "#eef3ff" };
          const auteur   = n.message?.split(" ")[0] || "?";
          const initials = getInitiales(auteur);
          const avatarBg = getAvatarColor(auteur);

          return (
            <div
              key={n.id}
              className={`np-item${!n.lu ? " np-item--unread" : ""}`}
              onClick={() => !n.lu && marquerLu(n.id)}
            >
              {/* Avatar initiales */}
              <div className="np-avatar" style={{ background: avatarBg }}>
                {initials}
                <span className="np-avatar-type" style={{ background: meta.bg, color: meta.color }}>
                  {meta.icon}
                </span>
              </div>

              {/* Contenu */}
              <div className="np-content">
                <p className="np-msg">{parseMessage(n.message)}</p>
                <div className="np-meta">
                  {meta.label && (
                    <span className="np-tag" style={{ background: meta.labelBg, color: meta.labelColor }}>
                      {meta.label}
                    </span>
                  )}
                  <span className="np-time">
                    {tempsRelatif(n.created_at)}
                    {n.projet_nom && <> · <span className="np-projet">{n.projet_nom}</span></>}
                  </span>
                </div>
              </div>

              {/* Dot non lu */}
              {!n.lu && <span className="np-dot" />}

              {/* Supprimer */}
              <button className="np-del" onClick={(e) => supprimer(n.id, e)} title="Supprimer">
                <X size={11} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}