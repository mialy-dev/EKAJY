import { useState, useEffect } from 'react';
import api from '../services/api';
import '../styles/Avancements.css';

const STATUT_STYLE = {
  'À corriger': { bg: '#fee2e2', color: '#991b1b', border: '#fca5a5' },
  'ouvert':      { bg: '#fee2e2', color: '#991b1b', border: '#fca5a5' },
  'En cours':   { bg: '#fef3c7', color: '#92400e', border: '#fcd34d' },
  'Levée':      { bg: '#dcfce7', color: '#166534', border: '#86efac' },
};

function BarreProgression({ levees, total }) {
  if (!total) return <span style={{ color: '#aaa', fontSize: 11 }}>Aucune réserve</span>;
  const pct   = Math.round((levees / total) * 100);
  const color = pct === 100 ? '#16a34a' : pct >= 50 ? '#d97706' : '#dc2626';
  return (
    <div className="av-bar-wrap">
      <div className="av-bar-bg">
        <div className="av-bar-fill" style={{ width: `${pct}%`, background: color }} />
      </div>
      <span className="av-bar-pct" style={{ color }}>{pct}%</span>
    </div>
  );
}

function BadgeStatut({ statut }) {
  const s = STATUT_STYLE[statut] || { bg: '#f3f4f6', color: '#374151', border: '#d1d5db' };
  const label = statut === 'ouvert' ? 'À corriger' : statut;
  return (
    <span style={{
      padding: '2px 8px', borderRadius: 10, fontSize: 11, fontWeight: 700,
      background: s.bg, color: s.color, border: `1px solid ${s.border}`, whiteSpace: 'nowrap',
    }}>
      {label}
    </span>
  );
}

// ── Diagramme barres horizontales par lot ─────────────────────────────────────
function DiagrammeLots({ reserves }) {
  const lots = {};
  reserves.forEach(r => {
    const lot = r.lot || 'Sans lot';
    if (!lots[lot]) lots[lot] = { aCorriger: 0, enCours: 0, levee: 0 };
    if (r.statut === 'À corriger' || r.statut === 'ouvert') lots[lot].aCorriger++;
    else if (r.statut === 'En cours') lots[lot].enCours++;
    else if (r.statut === 'Levée') lots[lot].levee++;
  });

  const entries = Object.entries(lots).sort((a, b) => {
    const totalA = a[1].aCorriger + a[1].enCours;
    const totalB = b[1].aCorriger + b[1].enCours;
    return totalB - totalA;
  });

  if (!entries.length) return <p className="av-chart-empty">Aucune réserve enregistrée</p>;

  const maxTotal = Math.max(...entries.map(([, v]) => v.aCorriger + v.enCours + v.levee));

  return (
    <div className="av-diag">
      <div className="av-diag-legend">
        <span className="av-leg av-leg-red">À corriger</span>
        <span className="av-leg av-leg-orange">En cours</span>
        <span className="av-leg av-leg-green">Levée</span>
      </div>
      {entries.map(([lot, v]) => {
        const total = v.aCorriger + v.enCours + v.levee;
        const pct   = (n) => maxTotal ? `${(n / maxTotal) * 100}%` : '0%';
        return (
          <div key={lot} className="av-diag-row">
            <div className="av-diag-lot" title={lot}>{lot}</div>
            <div className="av-diag-bars">
              {v.aCorriger > 0 && (
                <div className="av-diag-seg av-diag-seg-red" style={{ width: pct(v.aCorriger) }} title={`À corriger : ${v.aCorriger}`}>
                  {v.aCorriger}
                </div>
              )}
              {v.enCours > 0 && (
                <div className="av-diag-seg av-diag-seg-orange" style={{ width: pct(v.enCours) }} title={`En cours : ${v.enCours}`}>
                  {v.enCours}
                </div>
              )}
              {v.levee > 0 && (
                <div className="av-diag-seg av-diag-seg-green" style={{ width: pct(v.levee) }} title={`Levée : ${v.levee}`}>
                  {v.levee}
                </div>
              )}
            </div>
            <span className="av-diag-total">{total}</span>
          </div>
        );
      })}
    </div>
  );
}

// ── Temps de réponse attendu ──────────────────────────────────────────────────
function styleDelai(dateStr) {
  if (!dateStr) return { label: '—', color: '#9ca3af', urgent: false };
  const diff = Math.ceil((new Date(dateStr) - new Date()) / 86400000);
  if (diff < 0)  return { label: `${Math.abs(diff)}j de retard`, color: '#dc2626', urgent: true };
  if (diff === 0) return { label: "Aujourd'hui",                  color: '#dc2626', urgent: true };
  if (diff <= 3)  return { label: `J-${diff}`,                    color: '#d97706', urgent: true };
  if (diff <= 7)  return { label: `J-${diff}`,                    color: '#ca8a04', urgent: false };
  return { label: `J-${diff}`, color: '#16a34a', urgent: false };
}

// ── Donut SVG ─────────────────────────────────────────────────────────────────
function DonutStatut({ aCorriger, enCours, levees }) {
  const total = aCorriger + enCours + levees;
  if (!total) return <p className="av-chart-empty">Aucune réserve</p>;
  const r = 40, cx = 50, cy = 50, stroke = 28;
  const circ = 2 * Math.PI * r;
  const segments = [
    { val: aCorriger, color: '#ef4444', label: 'À corriger' },
    { val: enCours,   color: '#f59e0b', label: 'En cours' },
    { val: levees,    color: '#22c55e', label: 'Levées' },
  ];
  let offset = 0;
  const arcs = segments.map(s => {
    const dash = (s.val / total) * circ;
    const arc  = { ...s, dash, offset };
    offset += dash;
    return arc;
  });
  const pct = Math.round((levees / total) * 100);
  return (
    <div className="av-donut-wrap">
      <svg viewBox="0 0 100 100" className="av-donut-svg">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#f3f4f6" strokeWidth={stroke} />
        {arcs.map((a, i) => a.val > 0 && (
          <circle key={i} cx={cx} cy={cy} r={r} fill="none"
            stroke={a.color} strokeWidth={stroke}
            strokeDasharray={`${a.dash} ${circ - a.dash}`}
            strokeDashoffset={circ / 4 - a.offset}
            style={{ transition: 'stroke-dasharray 0.5s ease' }}
          />
        ))}
        <text x={cx} y={cy - 4} textAnchor="middle" fontSize="14" fontWeight="800" fill="#1e2a3a">{pct}%</text>
        <text x={cx} y={cy + 10} textAnchor="middle" fontSize="7" fill="#6b7280">levées</text>
      </svg>
      <div className="av-donut-legend">
        {segments.map(s => (
          <div key={s.label} className="av-donut-leg-item">
            <span className="av-donut-dot" style={{ background: s.color }} />
            <span className="av-donut-leg-lbl">{s.label}</span>
            <span className="av-donut-leg-val">{s.val}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Graphique évolution par mois ──────────────────────────────────────────────
function GraphiqueMois({ parMois }) {
  if (!parMois?.length) return <p className="av-chart-empty">Pas de données sur 6 mois</p>;
  const maxLevees = Math.max(...parMois.map(m => Number(m.levees)), 1);
  const MOIS_FR = ['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc'];
  return (
    <div className="av-graph-bars">
      {parMois.map(m => {
        const pct = Math.round((Number(m.levees) / maxLevees) * 100);
        const [, month] = m.mois.split('-');
        return (
          <div key={m.mois} className="av-graph-col">
            <span className="av-graph-val">{m.levees}</span>
            <div className="av-graph-bar-bg">
              <div className="av-graph-bar-fill" style={{ height: `${pct}%` }} />
            </div>
            <span className="av-graph-lbl">{MOIS_FR[parseInt(month, 10) - 1]}</span>
          </div>
        );
      })}
    </div>
  );
}

// ── Barres intervenants ───────────────────────────────────────────────────────
function GraphiqueIntervenants({ parIntervenant }) {
  if (!parIntervenant?.length) return <p className="av-chart-empty">Aucun intervenant</p>;
  const maxTotal = Math.max(...parIntervenant.map(i => Number(i.actives) + Number(i.levees)), 1);
  return (
    <div className="av-interv-list">
      {parIntervenant.map(i => {
        const total  = Number(i.actives) + Number(i.levees);
        const pctAct = (Number(i.actives) / maxTotal) * 100;
        const pctLev = (Number(i.levees)  / maxTotal) * 100;
        return (
          <div key={i.intervenant} className="av-interv-row">
            <div className="av-interv-name" title={i.intervenant}>{i.intervenant}</div>
            <div className="av-interv-bars">
              {Number(i.actives) > 0 && <div className="av-interv-seg av-interv-red" style={{ width: `${pctAct}%` }} title={`Actives : ${i.actives}`}>{i.actives}</div>}
              {Number(i.levees)  > 0 && <div className="av-interv-seg av-interv-green" style={{ width: `${pctLev}%` }} title={`Levées : ${i.levees}`}>{i.levees}</div>}
            </div>
            <span className="av-interv-total">{total}</span>
          </div>
        );
      })}
    </div>
  );
}

// ── Drawer détail projet ──────────────────────────────────────────────────────
function DrawerProjet({ projet, onClose }) {
  const [reserves,       setReserves]       = useState([]);
  const [parMois,        setParMois]        = useState([]);
  const [parIntervenant, setParIntervenant] = useState([]);
  const [loading,        setLoading]        = useState(true);
  const [changing,       setChanging]       = useState(null);
  const [filtreStatut,   setFiltreStatut]   = useState('');
  const [filtreLot,      setFiltreLot]      = useState('');

  useEffect(() => {
    if (!projet) return;
    setLoading(true);
    api.get(`/stats/projet/${projet.id}/reserves`)
      .then(r => {
        setReserves(r.data?.data || []);
        setParMois(r.data?.parMois || []);
        setParIntervenant(r.data?.parIntervenant || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [projet?.id]);

  const handleChangerStatut = async (reserve, nouveauStatut) => {
    if (reserve.statut === nouveauStatut) return;
    setChanging(reserve.id);
    try {
      await api.patch(`/reserves/${reserve.id}/statut`, { statut: nouveauStatut });
      setReserves(prev => prev.map(r =>
        r.id === reserve.id ? { ...r, statut: nouveauStatut } : r
      ));
    } catch (e) {
      console.error('Erreur changement statut:', e);
    } finally {
      setChanging(null);
    }
  };

  if (!projet) return null;

  const total     = Number(projet.nb_reserves);
  const levees    = Number(projet.nb_levees);
  const aCorriger = Number(projet.nb_a_corriger);
  const enCours   = Number(projet.nb_en_cours);
  const enRetard  = reserves.filter(r => r.statut !== 'Levée' && r.date_limite_levee && new Date(r.date_limite_levee) < new Date()).length;
  const actives   = reserves.filter(r => r.statut !== 'Levée');

  const lotsUniques = [...new Set(actives.map(r => r.lot).filter(Boolean))];
  const activesFiltrees = actives.filter(r => {
    if (filtreStatut && r.statut !== filtreStatut && !(filtreStatut === 'À corriger' && r.statut === 'ouvert')) return false;
    if (filtreLot && r.lot !== filtreLot) return false;
    return true;
  });

  return (
    <>
      <div className="av-drawer-overlay" onClick={onClose} />
      <div className="av-drawer">
        {/* Header */}
        <div className="av-drawer-header">
          <div>
            <div className="av-drawer-pretitle">Vue d'ensemble</div>
            <div className="av-drawer-title">{projet.nom}</div>
          </div>
          <button className="av-drawer-close" onClick={onClose}>✕</button>
        </div>

        <div className="av-drawer-body">
          {/* KPI cards */}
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

          {/* Barre globale */}
          <div className="av-progress-wrap">
            <div className="av-progress-header">
              <span>Progression globale</span>
              {enRetard > 0 && <span className="av-retard-badge">{enRetard} en retard</span>}
            </div>
            <BarreProgression levees={levees} total={total} />
          </div>

          {loading ? (
            <p style={{ color: '#9ca3af', fontSize: 13, padding: '20px 0' }}>Chargement…</p>
          ) : (
            <>
              {/* Ligne 1 : Donut + Évolution */}
              <div className="av-charts-row">
                <div className="av-chart-card">
                  <div className="av-chart-title">Réserves par statut</div>
                  <DonutStatut aCorriger={aCorriger} enCours={enCours} levees={levees} />
                </div>
                <div className="av-chart-card">
                  <div className="av-chart-title">Levées par mois</div>
                  <GraphiqueMois parMois={parMois} />
                </div>
              </div>

              {/* Ligne 2 : Barres par lot */}
              <div className="av-chart-card av-chart-full">
                <div className="av-chart-title">Réserves par lot</div>
                <DiagrammeLots reserves={reserves} />
              </div>

              {/* Ligne 3 : Intervenants */}
              <div className="av-chart-card av-chart-full">
                <div className="av-chart-title">Réserves par intervenant</div>
                <GraphiqueIntervenants parIntervenant={parIntervenant} />
              </div>

              {/* Liste réserves actives */}
              <div className="av-section-title">Réserves à lever ({actives.length})</div>

              {/* Filtres rapides */}
              {actives.length > 0 && (
                <div className="av-reserve-filtres">
                  <select className="av-reserve-filtre-sel" value={filtreStatut} onChange={e => setFiltreStatut(e.target.value)}>
                    <option value="">Tous statuts</option>
                    <option value="À corriger">À corriger</option>
                    <option value="En cours">En cours</option>
                  </select>
                  {lotsUniques.length > 1 && (
                    <select className="av-reserve-filtre-sel" value={filtreLot} onChange={e => setFiltreLot(e.target.value)}>
                      <option value="">Tous les lots</option>
                      {lotsUniques.map(l => <option key={l} value={l}>{l}</option>)}
                    </select>
                  )}
                  {(filtreStatut || filtreLot) && (
                    <button className="av-reserve-filtre-reset" onClick={() => { setFiltreStatut(''); setFiltreLot(''); }}>× Réinit.</button>
                  )}
                  <span className="av-reserve-filtre-count">{activesFiltrees.length} / {actives.length}</span>
                </div>
              )}

              <div className="av-reserve-list">
                {actives.length === 0 ? (
                  <p style={{ color: '#16a34a', fontSize: 13, padding: '12px 0', fontWeight: 600 }}>Toutes les réserves sont levées</p>
                ) : activesFiltrees.length === 0 ? (
                  <p style={{ color: '#9ca3af', fontSize: 12, padding: '8px 0' }}>Aucune réserve pour ces filtres</p>
                ) : activesFiltrees.map(r => {
                  const delai = styleDelai(r.date_limite_levee);
                  return (
                    <div key={r.id} className={`av-reserve-item${delai.urgent ? ' av-reserve-urgent' : ''}`}>
                      <div className="av-reserve-top">
                        <span className="av-reserve-num">#{r.numero}</span>
                        <BadgeStatut statut={r.statut} />
                        <select
                          className="av-statut-select"
                          value=""
                          disabled={changing === r.id}
                          onChange={e => handleChangerStatut(r, e.target.value)}
                          onClick={e => e.stopPropagation()}
                        >
                          <option value="" disabled>Changer…</option>
                          {(r.statut !== 'À corriger' && r.statut !== 'ouvert') && <option value="À corriger">À corriger</option>}
                          {r.statut !== 'En cours' && <option value="En cours">En cours</option>}
                          {r.statut !== 'Levée' && <option value="Levée">Levée</option>}
                        </select>
                        <span className="av-reserve-delai" style={{ color: delai.color }}>
                          {r.date_limite_levee ? delai.label : ''}
                        </span>
                      </div>
                      <div className="av-reserve-localisation">
                        {r.batiment && <span className="av-loc-badge av-loc-batiment">{r.batiment}</span>}
                        {r.lot      && <span className="av-loc-badge av-loc-lot">{r.lot}</span>}
                        {r.niveau   && <span className="av-loc-badge av-loc-niveau">{r.niveau}</span>}
                        {!r.batiment && !r.lot && !r.niveau && <span style={{ color: '#9ca3af', fontSize: 11 }}>Localisation non précisée</span>}
                      </div>
                      <div className="av-reserve-remarque">{r.remarque || '—'}</div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────
export default function Avancements({ onNavigateToReserves }) {
  const [data,          setData]          = useState([]);
  const [loading,       setLoading]       = useState(true);
  const [search,        setSearch]        = useState('');
  const [projetSelecte, setProjetSelecte] = useState(null);

  useEffect(() => {
    api.get('/stats/avancements')
      .then(res => setData(res.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtered = data.filter(p =>
    p.nom?.toLowerCase().includes(search.toLowerCase())
  );

  const totaux = filtered.reduce((acc, p) => ({
    reserves:   acc.reserves   + Number(p.nb_reserves),
    levees:     acc.levees     + Number(p.nb_levees),
    a_corriger: acc.a_corriger + Number(p.nb_a_corriger),
    en_cours:   acc.en_cours   + Number(p.nb_en_cours),
  }), { reserves: 0, levees: 0, a_corriger: 0, en_cours: 0 });

  if (loading) return <div className="liste-page"><p style={{ padding: 20 }}>Chargement…</p></div>;

  return (
    <div className="liste-page">
      <div className="av-header">
        <h2 className="av-title">Avancements des projets</h2>
        <input
          className="av-search"
          placeholder="Rechercher un projet…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {/* Résumé global */}
      <div className="av-summary">
        <div className="av-stat-card">
          <span className="av-stat-val">{filtered.length}</span>
          <span className="av-stat-lbl">Projets actifs</span>
        </div>
        <div className="av-stat-card">
          <span className="av-stat-val">{totaux.reserves}</span>
          <span className="av-stat-lbl">Réserves totales</span>
        </div>
        <div className="av-stat-card av-stat-red">
          <span className="av-stat-val">{totaux.a_corriger}</span>
          <span className="av-stat-lbl">À corriger</span>
        </div>
        <div className="av-stat-card av-stat-orange">
          <span className="av-stat-val">{totaux.en_cours}</span>
          <span className="av-stat-lbl">En cours</span>
        </div>
        <div className="av-stat-card av-stat-green">
          <span className="av-stat-val">{totaux.levees}</span>
          <span className="av-stat-lbl">Levées</span>
        </div>
      </div>

      <div className="constats-table-wrap">
        <table className="constats-table" style={{ minWidth: 900 }}>
          <thead>
            <tr>
              <th className="av-col-progression-header" style={{ width: 200 }}>Progression</th>
              <th className="av-col-projet">Projet</th>
              <th className="av-col-hide-mobile">Nature</th>
              <th className="av-col-hide-mobile" style={{ minWidth: 160 }}>Phase</th>
              <th className="av-col-hide-mobile" style={{ width: 60, textAlign: 'center' }}>Constats</th>
              <th className="av-col-nb" style={{ width: 70, textAlign: 'center' }}>Réserves</th>
              <th className="av-col-hide-mobile" style={{ width: 70, textAlign: 'center' }}>À corriger</th>
              <th className="av-col-hide-mobile" style={{ width: 70, textAlign: 'center' }}>En cours</th>
              <th className="av-col-nb" style={{ width: 70, textAlign: 'center' }}>Levées</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={9} className="no-data">Aucun projet actif</td></tr>
            ) : filtered.map(p => (
              <tr
                key={p.id}
                className={`av-row-clickable${projetSelecte?.id === p.id ? ' av-row-selected' : ''}`}
                onClick={() => setProjetSelecte(projetSelecte?.id === p.id ? null : p)}
                title="Cliquer pour voir le détail des réserves"
              >
                <td className="av-col-progression">
                  <BarreProgression
                    levees={Number(p.nb_levees)}
                    total={Number(p.nb_reserves)}
                  />
                </td>
                <td className="av-col-projet" style={{ fontWeight: 600 }}>{p.nom}</td>
                <td className="av-col-hide-mobile" style={{ whiteSpace: 'nowrap' }}>{p.nature || '—'}</td>
                <td className="av-col-hide-mobile" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>{p.phase || '—'}</td>
                <td className="av-col-hide-mobile" style={{ textAlign: 'center' }}>{p.nb_constats}</td>
                <td className="av-col-nb" style={{ textAlign: 'center', fontWeight: 700 }}>{p.nb_reserves}</td>
                <td className="av-col-hide-mobile" style={{ textAlign: 'center', color: '#dc2626', fontWeight: 600 }}>{p.nb_a_corriger}</td>
                <td className="av-col-hide-mobile" style={{ textAlign: 'center', color: '#d97706', fontWeight: 600 }}>{p.nb_en_cours}</td>
                <td className="av-col-nb" style={{ textAlign: 'center', color: '#16a34a', fontWeight: 600 }}>{p.nb_levees}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <DrawerProjet
        projet={projetSelecte}
        onClose={() => setProjetSelecte(null)}
      />
    </div>
  );
}
