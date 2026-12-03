import { useState, useEffect } from 'react';
import { FileText, Search, Plus, ChevronDown } from 'lucide-react';
import api from '../services/api';
import '../styles/Brouillons.css';

const isBrouillon = c => c.statut !== 'Finalisé' && c.statut !== 'finalise' && c.statut !== 'archive';

function fmt(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function Brouillons({ setActivePage, onOuvrirConstat, userRole }) {
  const isIntervenant = userRole === 'intervenant';
  const [constats,  setConstats]  = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [recherche, setRecherche] = useState('');
  const [filtres,   setFiltres]   = useState({ nature: '', projet: '' });

  useEffect(() => {
    api.get('/constats')
      .then(res => setConstats(res.data.success ? res.data.data.filter(isBrouillon) : []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtered = constats.filter(c => {
    if (filtres.nature && c.nature !== filtres.nature) return false;
    if (filtres.projet && !c.projet_nom?.toLowerCase().includes(filtres.projet.toLowerCase())) return false;
    const q = recherche.toLowerCase();
    return !q
      || c.titre_constat?.toLowerCase().includes(q)
      || c.projet_nom?.toLowerCase().includes(q)
      || c.reference_doc?.toLowerCase().includes(q);
  });

  const natures = [...new Set(constats.map(c => c.nature).filter(Boolean))];
  const projets = [...new Set(constats.map(c => c.projet_nom).filter(Boolean))];

  const totalLabel = `${constats.length} brouillon${constats.length !== 1 ? 's' : ''}`;

  return (
    <div className="brou-page">

      {/* ── Header ── */}
      <div className="brou-header">
        <div className="brou-header-left">
          <h1 className="brou-title">Brouillons</h1>
          <span className="brou-subtitle">{totalLabel} sans PV exporté</span>
        </div>
        <button
            className="brou-btn-new"
            onClick={() => setActivePage('creer-constat')}
          >
            <Plus size={15} /> Nouveau constat
          </button>
      </div>

      {/* ── Filtres + Recherche ── */}
      <div className="brou-toolbar">
        <div className="brou-search-bar">
          <Search size={14} className="brou-search-icon" />
          <input
            className="brou-search-input"
            placeholder="Rechercher par titre, projet, référence…"
            value={recherche}
            onChange={e => setRecherche(e.target.value)}
          />
        </div>
        <div className="brou-filters">
          <div className="brou-select-wrap">
            <select className="brou-select" value={filtres.nature} onChange={e => setFiltres(f => ({ ...f, nature: e.target.value }))}>
              <option value="">Nature</option>
              {natures.map(n => <option key={n} value={n}>{n}</option>)}
            </select>
            <ChevronDown size={13} className="brou-select-icon" />
          </div>
          <div className="brou-select-wrap">
            <select className="brou-select" value={filtres.projet} onChange={e => setFiltres(f => ({ ...f, projet: e.target.value }))}>
              <option value="">Projet</option>
              {projets.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
            <ChevronDown size={13} className="brou-select-icon" />
          </div>
        </div>
      </div>

      {/* ── Tableau ── */}
      {loading ? (
        <div className="brou-empty">Chargement…</div>
      ) : filtered.length === 0 ? (
        <div className="brou-empty">
          <FileText size={40} strokeWidth={1} />
          <p>Aucun brouillon trouvé</p>
        </div>
      ) : (
        <div className="brou-table-wrap">
          <table className="brou-table">
            <thead>
              <tr>
                <th>Référence</th>
                <th>Titre</th>
                <th>Projet</th>
                <th>Nature</th>
                <th>État</th>
                <th>Mise à jour</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(c => {
                return (
                  <tr key={c.id} className="brou-row" onClick={() => onOuvrirConstat?.(c.id)}>
                    <td className="brou-ref">{c.reference_doc || '—'}</td>
                    <td className="brou-titre">{c.titre_constat}</td>
                    <td className="brou-projet">{c.projet_nom || '—'}</td>
                    <td>{c.nature || '—'}</td>
                    <td><span className="brou-etat">En cours</span></td>
                    <td>{fmt(c.updated_at)}</td>
                    <td>
                      <button
                        className="brou-btn-ouvrir"
                        onClick={e => { e.stopPropagation(); onOuvrirConstat?.(c.id); }}
                      >
                        Ouvrir →
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
