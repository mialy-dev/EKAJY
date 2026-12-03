import { useState, useEffect } from 'react';
import api from '../services/api';
import '../styles/ListeProjets.css';

const STATUTS = ['', 'À corriger', 'Corrigé', 'Non applicable'];

function ListeRemarques({ setActivePage }) {
  const [remarques, setRemarques]   = useState([]);
  const [filtered,  setFiltered]    = useState([]);
  const [search,    setSearch]      = useState('');
  const [statut,    setStatut]      = useState('');
  const [loading,   setLoading]     = useState(true);

  useEffect(() => { charger(); }, []);

  const charger = async () => {
    try {
      const { data } = await api.get('/remarques');
      if (data.success) {
        setRemarques(data.data);
        setFiltered(data.data);
      }
    } catch (err) {
      console.error('Erreur chargement remarques:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleFilter = (s, st) => {
    let result = remarques;
    if (s)  result = result.filter(r => r.texte?.toLowerCase().includes(s.toLowerCase()) || r.projet_nom?.toLowerCase().includes(s.toLowerCase()));
    if (st) result = result.filter(r => r.statut === st);
    setFiltered(result);
  };

  const onSearch = (e) => { setSearch(e.target.value); handleFilter(e.target.value, statut); };
  const onStatut = (e) => { setStatut(e.target.value); handleFilter(search, e.target.value); };

  const getStatutStyle = (s) => {
    if (s === 'Corrigé')        return { background: '#90ee90', color: '#1a4a1a' };
    if (s === 'À corriger')     return { background: '#ffff00', color: '#5a4a00' };
    if (s === 'Non applicable') return { background: '#e0e0e0', color: '#555' };
    return {};
  };

  if (loading) return <div className="liste-page">Chargement...</div>;

  return (
    <div className="liste-page">
      <div style={{ background: '#fff', border: '1px solid #e8e4da', margin: '8px', padding: '12px 16px', display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
        <strong style={{ fontSize: '14px' }}>Filtrer les Remarques</strong>
        <input
          placeholder="Rechercher..."
          value={search}
          onChange={onSearch}
          style={{ height: '30px', border: '1px solid #d7dce3', padding: '0 10px', fontSize: '12px', width: '220px' }}
        />
        <select value={statut} onChange={onStatut} style={{ height: '30px', border: '1px solid #d7dce3', padding: '0 8px', fontSize: '12px' }}>
          {STATUTS.map(s => <option key={s} value={s}>{s || 'Tous les statuts'}</option>)}
        </select>
        <button className="tbtn" onClick={() => setActivePage('liste')}>Retour projets</button>
      </div>

      <div className="result-count">{filtered.length} remarque(s)</div>

      <div className="constats-table-wrap">
        <table className="constats-table" style={{ minWidth: 800 }}>
          <thead>
            <tr>
              <th>N°</th>
              <th>Texte</th>
              <th>Statut</th>
              <th>Lot</th>
              <th>Projet</th>
              <th>Constat</th>
              <th>Plan</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={8} style={{ textAlign: 'center', padding: '20px' }}>Aucune remarque</td></tr>
            ) : filtered.map((r) => (
              <tr key={r.id}>
                <td style={{ textAlign: 'center', fontWeight: 'bold' }}>{r.annotation_numero || '-'}</td>
                <td>{r.texte || '-'}</td>
                <td>
                  <span style={{ padding: '2px 8px', fontSize: '11px', fontWeight: 'bold', ...getStatutStyle(r.statut) }}>
                    {r.statut || '-'}
                  </span>
                </td>
                <td>{r.lot || '-'}</td>
                <td>{r.projet_nom || '-'}</td>
                <td>{r.titre_constat || '-'}</td>
                <td>{r.plan_designation || '-'} {r.batiment ? `/ ${r.batiment}` : ''} {r.niveau ? `/ ${r.niveau}` : ''}</td>
                <td>{r.created_at ? new Date(r.created_at).toLocaleDateString('fr-FR') : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default ListeRemarques;
