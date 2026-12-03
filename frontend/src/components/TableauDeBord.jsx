import { useState, useEffect } from 'react';
import { X, AlertTriangle, CheckCircle, Clock, FolderOpen, FileText, Users } from 'lucide-react';
import api from '../services/api';
import '../styles/TableauDeBord.css';

// ── Tableau de bord ───────────────────────────────────────────
export function ModalTableauDeBord({ onClose }) {
  const [stats,   setStats]   = useState(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState(false);

  const chargerStats = () => {
    setLoading(true);
    setError(false);
    api.get('/stats')
      .then(res => setStats(res.data.data))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => { chargerStats(); }, []);

  return (
    <div className="tdb-overlay" onClick={onClose}>
      <div className="tdb-modal" onClick={e => e.stopPropagation()}>
        <div className="tdb-header">
          <span>Tableau de bord</span>
          <button onClick={onClose}><X size={16} /></button>
        </div>
        <div className="tdb-body">
          {loading ? (
            <p className="tdb-loading">Chargement…</p>
          ) : error ? (
            <div className="tdb-empty">
              <AlertTriangle size={36} color="#dc2626" />
              <p style={{ color: '#dc2626', fontWeight: 600 }}>Impossible de charger les statistiques</p>
              <button className="tdb-btn-relance" onClick={chargerStats} style={{ marginTop: 8 }}>Réessayer</button>
            </div>
          ) : (
            <>
              <div className="tdb-grid">
                <div className="tdb-card tdb-blue">
                  <FolderOpen size={28} />
                  <div>
                    <div className="tdb-card-val">{stats.projets.actifs}</div>
                    <div className="tdb-card-lbl">Projets actifs</div>
                    <div className="tdb-card-sub">{stats.projets.archives} archivé(s)</div>
                  </div>
                </div>
                <div className="tdb-card tdb-indigo">
                  <FileText size={28} />
                  <div>
                    <div className="tdb-card-val">{stats.constats.actifs}</div>
                    <div className="tdb-card-lbl">Constats actifs</div>
                    <div className="tdb-card-sub">{stats.constats.total} au total</div>
                  </div>
                </div>
                <div className="tdb-card tdb-red">
                  <AlertTriangle size={28} />
                  <div>
                    <div className="tdb-card-val">{stats.reserves.a_corriger}</div>
                    <div className="tdb-card-lbl">À corriger</div>
                    <div className="tdb-card-sub">{stats.reserves.en_cours} en cours</div>
                  </div>
                </div>
                <div className="tdb-card tdb-green">
                  <CheckCircle size={28} />
                  <div>
                    <div className="tdb-card-val">{stats.reserves.levees}</div>
                    <div className="tdb-card-lbl">Réserves levées</div>
                    <div className="tdb-card-sub">{stats.reserves.total} au total</div>
                  </div>
                </div>
                <div className="tdb-card tdb-orange">
                  <Clock size={28} />
                  <div>
                    <div className="tdb-card-val">{stats.reservesEnRetard}</div>
                    <div className="tdb-card-lbl">En retard</div>
                    <div className="tdb-card-sub">date limite dépassée</div>
                  </div>
                </div>
                <div className="tdb-card tdb-gray">
                  <Users size={28} />
                  <div>
                    <div className="tdb-card-val">{stats.utilisateurs}</div>
                    <div className="tdb-card-lbl">Utilisateurs actifs</div>
                  </div>
                </div>
              </div>

              {stats.reservesEnRetard > 0 && (
                <div className="tdb-alert">
                  <AlertTriangle size={16} />
                  <span>{stats.reservesEnRetard} réserve(s) ont dépassé leur date limite — consultez la Gestion des relances.</span>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Gestion des relances ──────────────────────────────────────
export function ModalRelances({ onClose }) {
  const [reserves, setReserves] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [sending,  setSending]  = useState({});
  const [sent,     setSent]     = useState({});

  const charger = () => {
    setLoading(true);
    api.get('/reserves')
      .then(res => {
        const pad = n => String(n).padStart(2, '0');
        const now = new Date();
        const aujourdhui = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`;
        const data = (res.data.data || []).filter(r =>
          r.date_limite_levee &&
          r.date_limite_levee.split('T')[0] < aujourdhui &&
          r.statut !== 'Levée'
        );
        setReserves(data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { charger(); }, []);

  const handleRelancer = async (reserve) => {
    setSending(prev => ({ ...prev, [reserve.id]: true }));
    try {
      await api.patch(`/reserves/${reserve.id}/date-limite`, { date_limite_levee: null });
      setSent(prev => ({ ...prev, [reserve.id]: true }));
      setTimeout(() => {
        setReserves(prev => prev.filter(r => r.id !== reserve.id));
        setSent(prev => { const n = { ...prev }; delete n[reserve.id]; return n; });
      }, 800);
    } catch {
      alert('Erreur lors de la relance');
    } finally {
      setSending(prev => ({ ...prev, [reserve.id]: false }));
    }
  };

  const handleRelancerTout = async () => {
    const aRelancer = reserves.filter(r => !sent[r.id]);
    for (const r of aRelancer) {
      await handleRelancer(r);
    }
  };

  const fmt = (d) => {
    if (!d) return '—';
    const [y, m, j] = d.split('-');
    return `${j}/${m}/${y}`;
  };
  const retard = (d) => {
    const pad = n => String(n).padStart(2, '0');
    const now = new Date();
    const aujourdhui = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`;
    const msParJour = 86400000;
    return Math.ceil((new Date(aujourdhui) - new Date(d)) / msParJour);
  };

  return (
    <div className="tdb-overlay" onClick={onClose}>
      <div className="tdb-modal tdb-modal--wide" onClick={e => e.stopPropagation()}>
        <div className="tdb-header">
          <span>Gestion des relances</span>
          <button onClick={onClose}><X size={16} /></button>
        </div>
        <div className="tdb-body">
          {loading ? (
            <p className="tdb-loading">Chargement…</p>
          ) : reserves.length === 0 ? (
            <div className="tdb-empty">
              <CheckCircle size={40} color="#16a34a" />
              <p>Aucune réserve en retard</p>
            </div>
          ) : (
            <>
              <div className="tdb-relance-bar">
                <span className="tdb-relance-count">
                  <AlertTriangle size={14} color="#dc2626" />
                  {reserves.length} réserve(s) en retard
                </span>
                <button className="tdb-btn-relance-all" onClick={handleRelancerTout}>
                  Relancer tout
                </button>
              </div>
              <div className="tdb-relance-list">
                {reserves.map(r => (
                  <div key={r.id} className={`tdb-relance-item${sent[r.id] ? ' tdb-relance-sent' : ''}`}>
                    <div className="tdb-relance-info">
                      <span className="tdb-relance-num">N°{r.numero}</span>
                      <span className="tdb-relance-text">{r.remarque || '—'}</span>
                      <span className="tdb-relance-meta">
                        {r.projet_nom} · {r.titre_constat}
                        {r.batiment ? ` · ${r.batiment}` : ''}
                      </span>
                    </div>
                    <div className="tdb-relance-right">
                      <span className="tdb-relance-date">
                        Limite : {fmt(r.date_limite_levee)}
                        <span className="tdb-retard"> (+{retard(r.date_limite_levee)}j)</span>
                      </span>
                      {sent[r.id] ? (
                        <span className="tdb-relance-ok"><CheckCircle size={14} /> Relancé</span>
                      ) : (
                        <button
                          className="tdb-btn-relance"
                          onClick={() => handleRelancer(r)}
                          disabled={sending[r.id]}
                        >
                          {sending[r.id] ? '…' : 'Relancer'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
