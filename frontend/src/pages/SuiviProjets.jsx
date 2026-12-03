import { useState, useEffect } from 'react';
import api from '../services/api';
import '../styles/SuiviProjets.css';

const COLONNES = [
  { key: 'nouveau',  label: 'Nouveau',  color: '#f59e0b', bg: '#fffbeb' },
  { key: 'en_cours', label: 'En cours', color: '#6366f1', bg: '#eef2ff' },
  { key: 'termine',  label: 'Terminé',  color: '#22c55e', bg: '#f0fdf4' },
  { key: 'archive',  label: 'Archivé',  color: '#94a3b8', bg: '#f8fafc' },
];

function BarreProgression({ avecPv, total, label = 'zone' }) {
  if (!total) return <span className="sp-bar-empty">Aucune zone définie</span>;
  const restant = total - avecPv;
  const pct     = Math.round((avecPv / total) * 100);
  const color   = pct === 100 ? '#22c55e' : pct >= 50 ? '#f59e0b' : '#ef4444';
  const lbl     = avecPv > 1 ? `${label}s` : label;
  const lblR    = restant > 1 ? `${label}s` : label;
  return (
    <div>
      <div className="sp-bar-wrap">
        <div className="sp-bar-bg">
          <div className="sp-bar-fill" style={{ width: `${pct}%`, background: color }} />
        </div>
        <span className="sp-bar-pct" style={{ color }}>{pct}%</span>
      </div>
      <div className="sp-bar-legend">
        <span style={{ color: '#16a34a' }}>{avecPv} {lbl} avec PV</span>
        <span style={{ color: '#94a3b8' }}>{restant} {lblR} restante{restant > 1 ? 's' : ''}</span>
        <span style={{ color: '#475569' }}>{total} total</span>
      </div>
    </div>
  );
}

function CarteProjet({ p, onClick }) {
  const nbOuvertes = Number(p.nb_ouvertes || 0);
  const nbConstats = Number(p.nb_constats || 0);
  const structure  = p.structure || [];

  return (
    <div className="sp-card" onClick={onClick}>
      <div className="sp-card-nom">{p.nom}</div>
      {p.nature && <div className="sp-card-nature">{p.nature}</div>}
      <div className="sp-card-chips">
        {p.colonne === 'archive' ? (
          <span className="sp-chip sp-chip--muted">Projet archivé</span>
        ) : p.colonne === 'nouveau' ? (
          structure.length > 0
            ? structure.map(b => (
                <span key={b.batiment} className="sp-chip">{b.batiment}</span>
              ))
            : <span className="sp-chip sp-chip--muted">Aucun bâtiment</span>
        ) : (
          <>
            <span className="sp-chip">{nbConstats} PV</span>
            <span className={`sp-chip${nbOuvertes > 0 ? ' sp-chip--alert' : ' sp-chip--ok'}`}>
              {nbOuvertes > 0 ? `${nbOuvertes} réserve${nbOuvertes > 1 ? 's' : ''}` : 'Tout levé'}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

function ZonesNiveau({ zones }) {
  if (!zones.length) return <span className="sp-niv-empty">Aucune zone</span>;
  const traitees = zones.filter(z => Number(z.nb_annotations) > 0).length;
  const restantes = zones.length - traitees;
  return (
    <>
      <div className="sp-zones-stats">
        <span className="sp-zones-stat sp-zones-stat--ok">{traitees} traitée{traitees > 1 ? 's' : ''}</span>
        <span className="sp-zones-stat sp-zones-stat--rest">{restantes} restante{restantes > 1 ? 's' : ''}</span>
        <span className="sp-zones-stat sp-zones-stat--total">{zones.length} total</span>
      </div>
      <div className="sp-zones-grid">
        {zones.map(z => (
          <div key={z.id} className={`sp-zone-chip${Number(z.nb_annotations) > 0 ? ' sp-zone-chip--done' : ''}`}>
            {z.nom}{z.surface ? ` · ${z.surface}m²` : ''}
          </div>
        ))}
      </div>
    </>
  );
}

// ── Drawer Nouveau : bâtiments > niveaux > zones ──────────────
function DrawerNouveau({ p }) {
  const structure = p.structure || [];
  if (!structure.length) return <p className="sp-empty-msg">Aucun plan défini pour ce projet.</p>;
  return (
    <>
      <div className="sp-section-title">Structure du projet</div>
      {structure.map(bat => (
        <div key={bat.batiment} className="sp-bat-block">
          <div className="sp-bat-title">{bat.batiment}</div>
          {bat.niveaux.map(niv => (
            <div key={niv.niveau} className="sp-niv-block">
              <div className="sp-niv-title">{niv.niveau}</div>
              <ZonesNiveau zones={niv.zones} />
            </div>
          ))}
        </div>
      ))}
    </>
  );
}

// ── Drawer En cours / Terminé : bâtiments + PV + réserves ─────
function DrawerActif({ p }) {
  const [reserves, setReserves] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const nbZonesTotal  = Number(p.nb_zones_total  || 0);
  const nbZonesAvecPv = Number(p.nb_zones_avec_pv || 0);
  const nbOuvertes    = Number(p.nb_ouvertes      || 0);
  // Si aucune zone n'est définie, le suivi retombe sur le nombre de plans.
  const progTotal  = nbZonesTotal > 0 ? nbZonesTotal  : Number(p.nb_plans_total   || 0);
  const progAvecPv = nbZonesTotal > 0 ? nbZonesAvecPv : Number(p.nb_plans_avec_pv || 0);
  const progLabel  = nbZonesTotal > 0 ? 'zone' : 'plan';

  useEffect(() => {
    if (nbOuvertes === 0) return;
    api.get(`/stats/projet/${p.id}/reserves`)
      .then(r => setReserves((r.data.data || []).filter(r => r.statut !== 'Levée')))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [p.id, nbOuvertes]);

  const structure  = p.structure || [];
  const pvList     = Array.isArray(p.pv_list) ? p.pv_list : [];

  return (
    <>
      {/* Progression zones */}
      <div className="sp-section-title">Avancement des zones</div>
      <BarreProgression avecPv={progAvecPv} total={progTotal} label={progLabel} />

      {/* Structure bâtiments / niveaux / zones */}
      {structure.length > 0 && (
        <>
          <div className="sp-section-title" style={{ marginTop: 16 }}>Structure du projet</div>
          {structure.map(bat => (
            <div key={bat.batiment} className="sp-bat-block">
              <div className="sp-bat-title">{bat.batiment}</div>
              {bat.niveaux.map(niv => (
                <div key={niv.niveau} className="sp-niv-block">
                  <div className="sp-niv-title">{niv.niveau}</div>
                  <ZonesNiveau zones={niv.zones} />
                </div>
              ))}
            </div>
          ))}
        </>
      )}

      {/* PV */}
      {pvList.length > 0 && (
        <>
          <div className="sp-section-title" style={{ marginTop: 16 }}>PV / Constats ({pvList.length})</div>
          <div className="sp-pv-list">
            {pvList.map(pv => (
              <div key={pv.id} className="sp-pv-item">
                <div className="sp-pv-titre">{pv.titre}</div>
                <div className="sp-pv-meta">
                  {pv.nature && <span className="sp-chip sp-chip--muted">{pv.nature}</span>}
                  {pv.date   && <span className="sp-pv-date">{new Date(pv.date).toLocaleDateString('fr-FR')}</span>}
                  <span className={`sp-chip ${pv.statut === 'archive' ? 'sp-chip--muted' : 'sp-chip--ok'}`}>
                    {pv.statut === 'archive' ? 'Archivé' : 'Actif'}
                  </span>
                </div>
                <div className="sp-pv-locs">
                  {pv.batiments?.map(b => <span key={b} className="sp-loc-chip sp-loc-bat">{b}</span>)}
                  {pv.niveaux?.map(n   => <span key={n} className="sp-loc-chip sp-loc-niv">{n}</span>)}
                  {pv.zones?.map(z     => <span key={z} className="sp-loc-chip sp-loc-zone">{z}</span>)}
                  {pv.lots?.map(l      => <span key={l} className="sp-loc-chip sp-loc-lot">{l}</span>)}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Réserves ouvertes */}
      {nbOuvertes > 0 && (
        <>
          <div className="sp-section-title" style={{ marginTop: 16 }}>Réserves ouvertes ({nbOuvertes})</div>
          {loading ? <p className="sp-loading">Chargement...</p> : (
            <div className="sp-reserve-list">
              {reserves.slice(0, 10).map(r => (
                <div key={r.id} className="sp-reserve-item">
                  <span className="sp-reserve-num">#{r.numero}</span>
                  <span className="sp-reserve-rem">{r.remarque || '—'}</span>
                  <span className={`sp-reserve-statut ${r.statut === 'En cours' ? 'sp-rs-orange' : 'sp-rs-red'}`}>
                    {r.statut === 'ouvert' ? 'À corriger' : r.statut}
                  </span>
                </div>
              ))}
              {reserves.length > 10 && <div className="sp-reserve-more">+{reserves.length - 10} autres</div>}
            </div>
          )}
        </>
      )}
    </>
  );
}

function DrawerRecap({ p, onClose }) {
  if (!p) return null;
  return (
    <>
      <div className="sp-overlay" onClick={onClose} />
      <div className="sp-drawer">
        <div className="sp-drawer-header">
          <div>
            <div className="sp-drawer-pretitle">Récapitulatif projet</div>
            <div className="sp-drawer-title">{p.nom}</div>
            {p.nature && <div className="sp-drawer-sub">{p.nature}{p.phase ? ` · ${p.phase}` : ''}</div>}
          </div>
          <button className="sp-drawer-close" onClick={onClose}>✕</button>
        </div>
        <div className="sp-drawer-body">
          {p.colonne === 'archive'
            ? <p className="sp-empty-msg">Projet archivé. Les constats et réserves ne sont plus affichés.</p>
            : p.colonne === 'nouveau'
            ? <DrawerNouveau p={p} />
            : <DrawerActif   p={p} />
          }
        </div>
      </div>
    </>
  );
}

export default function SuiviProjets() {
  const [projets,  setProjets]  = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [search,   setSearch]   = useState('');
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    api.get('/stats/suivi')
      .then(r => setProjets(r.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtered = projets.filter(p =>
    p.nom?.toLowerCase().includes(search.toLowerCase())
  );

  const parColonne = {};
  COLONNES.forEach(c => { parColonne[c.key] = []; });
  filtered.forEach(p => {
    const col = COLONNES.find(c => c.key === p.colonne) ? p.colonne : 'en_cours';
    parColonne[col].push(p);
  });

  if (loading) return <div className="sp-page"><p className="sp-loading">Chargement...</p></div>;

  return (
    <div className="sp-page">
      <div className="sp-topbar">
        <h2 className="sp-title">Suivi de chantier</h2>
        <input
          className="sp-search"
          placeholder="Rechercher un projet..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      <div className="sp-board">
        {COLONNES.map(col => (
          <div key={col.key} className="sp-col">
            <div className="sp-col-header" style={{ borderTopColor: col.color, background: col.bg }}>
              <span className="sp-col-label" style={{ color: col.color }}>{col.label}</span>
              <span className="sp-col-count" style={{ background: col.color }}>{parColonne[col.key].length}</span>
            </div>
            <div className="sp-col-body">
              {parColonne[col.key].length === 0
                ? <div className="sp-col-empty">Aucun projet</div>
                : parColonne[col.key].map(p => (
                    <CarteProjet key={p.id} p={p} onClick={() => setSelected(p)} />
                  ))
              }
            </div>
          </div>
        ))}
      </div>

      <DrawerRecap p={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
