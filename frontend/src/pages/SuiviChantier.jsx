import { useState, useEffect } from "react";
import api from "../services/api";
import { useTheme } from "../context/ThemeContext";
import "../styles/SuiviChantier.css";
import "../styles/Avancements.css";

const STATUTS = [
  { key: "nouveau",  label: "Nouveau",  color: "#64748b" },
  { key: "en_cours", label: "En cours", color: "#3b82f6" },
  { key: "termine",  label: "Terminé",  color: "#16a34a" },
  { key: "archive",  label: "Archivé",  color: "#94a3b8" },
];

// ── Drawer état du projet (réutilise les styles Avancements) ─────────────────
function DrawerEtatProjet({ projet, onClose }) {
  const [reserves, setReserves] = useState([]);
  const [parMois,   setParMois]  = useState([]);
  const [loading,   setLoading]  = useState(true);

  useEffect(() => {
    if (!projet) return;
    setLoading(true);
    api.get(`/stats/projet/${projet.id}/reserves`)
      .then(r => {
        setReserves(r.data?.data || []);
        setParMois(r.data?.parMois || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [projet?.id]);

  if (!projet) return null;

  const total     = Number(projet.nb_reserves ?? 0) + Number(projet.nb_reserves_levees ?? 0);
  const levees    = reserves.filter(r => r.statut === 'Levée').length;
  const aCorriger = reserves.filter(r => r.statut === 'À corriger' || r.statut === 'ouvert').length;
  const enCours   = reserves.filter(r => r.statut === 'En cours').length;
  const pct       = total > 0 ? Math.round(((total - Number(projet.nb_reserves ?? 0)) / total) * 100) : (projet.statut === 'termine' ? 100 : 0);
  const color     = pct === 100 ? '#16a34a' : pct >= 50 ? '#d97706' : '#dc2626';

  const MOIS_FR = ['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc'];

  return (
    <>
      <div className="av-drawer-overlay" onClick={onClose} />
      <div className="av-drawer">
        <div className="av-drawer-header">
          <div>
            <div className="av-drawer-pretitle">État du projet</div>
            <div className="av-drawer-title">{projet.nom}</div>
          </div>
          <button className="av-drawer-close" onClick={onClose}>✕</button>
        </div>
        <div className="av-drawer-body">
          <div className="av-kpi-grid">
            <div className="av-kpi av-kpi-blue">
              <span className="av-kpi-val">{total}</span>
              <span className="av-kpi-lbl">Total réserves</span>
            </div>
            <div className="av-kpi av-kpi-red">
              <span className="av-kpi-val">{aCorriger}</span>
              <span className="av-kpi-lbl">À corriger</span>
            </div>
            <div className="av-kpi av-kpi-orange">
              <span className="av-kpi-val">{enCours}</span>
              <span className="av-kpi-lbl">En cours</span>
            </div>
            <div className="av-kpi av-kpi-green">
              <span className="av-kpi-val">{levees}</span>
              <span className="av-kpi-lbl">Levées</span>
            </div>
          </div>

          <div className="av-progress-wrap">
            <div className="av-progress-header">
              <span>Progression réserves levées</span>
              <span style={{ fontWeight: 700, color }}>{pct}%</span>
            </div>
            <div className="av-bar-wrap">
              <div className="av-bar-bg">
                <div className="av-bar-fill" style={{ width: `${pct}%`, background: color }} />
              </div>
            </div>
          </div>

          {loading ? (
            <p style={{ color: '#9ca3af', fontSize: 13, padding: '20px 0' }}>Chargement…</p>
          ) : (
            <>
              {parMois.length > 0 && (
                <div className="av-chart-card av-chart-full" style={{ marginTop: 16 }}>
                  <div className="av-chart-title">Levées par mois</div>
                  <div className="av-graph-bars">
                    {(() => {
                      const maxL = Math.max(...parMois.map(m => Number(m.levees)), 1);
                      return parMois.map(m => {
                        const p = Math.round((Number(m.levees) / maxL) * 100);
                        const [, month] = m.mois.split('-');
                        return (
                          <div key={m.mois} className="av-graph-col">
                            <span className="av-graph-val">{m.levees}</span>
                            <div className="av-graph-bar-bg">
                              <div className="av-graph-bar-fill" style={{ height: `${p}%` }} />
                            </div>
                            <span className="av-graph-lbl">{MOIS_FR[parseInt(month, 10) - 1]}</span>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}

              {reserves.length > 0 && (
                <div className="av-section-title" style={{ marginTop: 16 }}>Réserves actives ({reserves.filter(r => r.statut !== 'Levée').length})</div>
              )}
              <div className="av-reserve-list">
                {reserves.filter(r => r.statut !== 'Levée').length === 0 ? (
                  <p style={{ color: '#16a34a', fontSize: 13, padding: '12px 0', fontWeight: 600 }}>Toutes les réserves sont levées ✓</p>
                ) : reserves.filter(r => r.statut !== 'Levée').map(r => (
                  <div key={r.id} className="av-reserve-item">
                    <div className="av-reserve-top">
                      <span className="av-reserve-num">#{r.numero}</span>
                      <span style={{
                        padding: '2px 8px', borderRadius: 10, fontSize: 11, fontWeight: 700,
                        background: r.statut === 'En cours' ? '#fef3c7' : '#fee2e2',
                        color: r.statut === 'En cours' ? '#92400e' : '#991b1b',
                        border: `1px solid ${r.statut === 'En cours' ? '#fcd34d' : '#fca5a5'}`,
                      }}>{r.statut === 'ouvert' ? 'À corriger' : r.statut}</span>
                    </div>
                    <div className="av-reserve-localisation">
                      {r.batiment && <span className="av-loc-badge av-loc-batiment">{r.batiment}</span>}
                      {r.lot      && <span className="av-loc-badge av-loc-lot">{r.lot}</span>}
                      {r.niveau   && <span className="av-loc-badge av-loc-niveau">{r.niveau}</span>}
                    </div>
                    <div className="av-reserve-remarque">{r.remarque || '—'}</div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

function CarteProjet({ projet, onOuvrir, dark, accentColor }) {
  const derniere = projet.derniere_activite
    ? new Date(projet.derniere_activite).toLocaleDateString("fr-FR")
    : null;

  return (
    <div
      className={`sc-carte${dark ? " sc-carte--dark" : ""}`}
      style={{ borderLeftColor: accentColor }}
      onClick={() => onOuvrir?.(projet.id)}
    >
      <div className="sc-carte__nom">{projet.nom}</div>
      <div className="sc-carte__stats">
        {projet.nb_constats > 0 && (
          <span className="sc-stat">
            <span className="sc-stat__val">{projet.nb_constats}</span>
            <span className="sc-stat__lbl">{projet.nb_constats > 1 ? 'constats' : 'constat'}</span>
          </span>
        )}
        {projet.nb_reserves > 0 && (
          <span className="sc-stat">
            <span className="sc-stat__val sc-stat__val--red">{projet.nb_reserves}</span>
            <span className="sc-stat__lbl">{projet.nb_reserves > 1 ? 'réserves' : 'réserve'}</span>
          </span>
        )}
        {projet.nb_reserves === 0 && projet.nb_reserves_levees > 0 && (
          <span className="sc-stat">
            <span className="sc-stat__val sc-stat__val--green">{projet.nb_reserves_levees} levées</span>
          </span>
        )}
      </div>
      {derniere && (
        <div className="sc-carte__footer">
          <span className="sc-carte__date">{derniere}</span>
        </div>
      )}
    </div>
  );
}

function Colonne({ statut, projets, onOuvrir, dark }) {
  const bgHeader = {
    nouveau:  '#fef9ec',
    en_cours: '#eff6ff',
    termine:  '#f0fdf4',
    archive:  '#f8fafc',
  }[statut.key] || '#f8fafc';

  const borderColor = {
    nouveau:  '#fbbf24',
    en_cours: '#3b82f6',
    termine:  '#22c55e',
    archive:  '#cbd5e1',
  }[statut.key] || '#cbd5e1';

  return (
    <div className={`sc-colonne${dark ? " sc-colonne--dark" : ""}`}>
      <div className="sc-colonne__header" style={{
        background: dark ? undefined : bgHeader,
        borderBottom: `2px solid ${borderColor}`,
      }}>
        <span className="sc-colonne__titre">{statut.label}</span>
        <span className="sc-colonne__count">{projets.length}</span>
      </div>
      <div className="sc-colonne__body">
        {projets.length === 0 && (
          <p className="sc-colonne__empty">Aucun projet</p>
        )}
        {projets.map(p => (
          <CarteProjet key={p.id} projet={p} onOuvrir={onOuvrir} dark={dark} accentColor={borderColor} />
        ))}
      </div>
    </div>
  );
}

export default function SuiviChantier({ onOuvrirProjet }) {
  const { dark } = useTheme();
  const [projets,       setProjets]       = useState([]);
  const [loading,       setLoading]       = useState(true);
  const [recherche,     setRecherche]     = useState("");
  const [projetSelecte, setProjetSelecte] = useState(null);

  useEffect(() => {
    setLoading(true);
    api.get("/projets/suivi")
      .then(r => setProjets(r.data.success ? r.data.data : []))
      .catch(() => setProjets([]))
      .finally(() => setLoading(false));
  }, []);

  const filtre = recherche.trim().toLowerCase();
  const projetsFiltres = filtre
    ? projets.filter(p => p.nom?.toLowerCase().includes(filtre) || p.adresse?.toLowerCase().includes(filtre))
    : projets;

  const parStatut = (key) => projetsFiltres.filter(p => (p.statut || "en_cours") === key);

  return (
    <div className={`sc-page${dark ? " sc-page--dark" : ""}`}>
      <DrawerEtatProjet projet={projetSelecte} onClose={() => setProjetSelecte(null)} />
      <div className="sc-toolbar">
        <h2 className="sc-titre">Suivi de chantier</h2>
        <input
          className="sc-search"
          placeholder="Rechercher un projet…"
          value={recherche}
          onChange={e => setRecherche(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="sc-loading">Chargement…</div>
      ) : (
        <div className="sc-board">
          {STATUTS.map(s => (
            <Colonne
              key={s.key}
              statut={s}
              projets={parStatut(s.key)}
              onOuvrir={(id) => {
                const p = projets.find(x => x.id === id);
                setProjetSelecte(p || null);
              }}
              dark={dark}
            />
          ))}
        </div>
      )}
    </div>
  );
}
