import { useState, useEffect } from 'react';
import FilterBox from "../components/FilterBox";
import ConstatToolbar from "../components/ConstatToolbar";
import ConstatTable from "../components/ConstatTable";
import api, { constatService } from '../services/api';
import '../styles/ListeProjets.css';

function ListeConstats({ setActivePage, onSelectConstat, onEditConstat, userRole }) {
  const [constats,      setConstats]      = useState([]);
  const [filtered,      setFiltered]      = useState([]);
  const [selectedId,    setSelectedId]    = useState(null);
  const [loading,       setLoading]       = useState(true);
  const [currentFilter, setCurrentFilter] = useState({});

  useEffect(() => { chargerConstats({}); }, []);

  const chargerConstats = async (filters = {}) => {
    try {
      const { data } = await api.get('/constats');
      if (data.success) {
        setConstats(data.data);
        appliquerFiltre(data.data, filters);
      }
    } catch (error) {
      console.error('Erreur chargement constats:', error);
    } finally {
      setLoading(false);
    }
  };

  const appliquerFiltre = (data, filters) => {
    let result = data;
    if (filters.nom)
      result = result.filter(c => c.projet_nom?.toLowerCase().includes(filters.nom.toLowerCase()));
    if (filters.nature)
      result = result.filter(c => c.nature === filters.nature);
    if (filters.phase)
      result = result.filter(c => c.phase_controle === filters.phase);
    if (!filters.archive)
      result = result.filter(c => c.statut !== 'archive');
    else
      result = result.filter(c => c.statut === 'archive');
    setFiltered(result);
  };

  const handleFilter = (filters) => {
    setCurrentFilter(filters);
    appliquerFiltre(constats, filters);
  };

  const handleCopy = async () => {
    if (!selectedId) return;
    try {
      const { data } = await api.get(`/constats/${selectedId}`);
      const original = data.data;
      await api.post('/constats', {
        projet:               original.projet_id,
        referenceDoc:         `${original.reference_doc}-copie`,
        titreConstat:         original.titre_constat,
        dateConstat:          original.date_constat,
        derniereMiseAJour:    original.derniere_mise_a_jour,
        phaseControle:        original.phase_controle,
        nature:               original.nature,
        lotParDefaut:         original.lot_par_defaut,
        plansSelectionnesIds: original.plans?.map(p => p.id) || []
      });
      await chargerConstats(currentFilter);
    } catch (error) {
      alert('Erreur lors de la copie du constat',error);
    }
  };

  const handleArchiver = async () => {
    if (!selectedId) return;
    try {
      const constat = constats.find(c => c.id === selectedId);
      const newStatut = constat.statut === 'archive' ? 'Prêt' : 'archive';
      await constatService.changerStatut(selectedId, newStatut);
      await chargerConstats(currentFilter);
    } catch (error) {
      alert("Erreur lors de l'archivage du constat",error);
    }
  };

  const handleEdit = () => {
    if (!selectedId) return;
    onEditConstat(selectedId);
  };

  // "Voir" → retour sur Home en mode constats avec le constat sélectionné
  const handleView = (id) => {
    const targetId = id || selectedId;
    if (!targetId) return;
    onSelectConstat(targetId);
    setActivePage('constats');
  };

  const handleDelete = async () => {
    if (!selectedId) return;
    try {
      const { data } = await api.delete(`/constats/${selectedId}`);
      if (data.success) {
        const updated = constats.filter(c => c.id !== selectedId);
        setConstats(updated);
        appliquerFiltre(updated, currentFilter);
        setSelectedId(null);
      }
    } catch (error) {
      console.error('Erreur suppression :', error);
      alert('Erreur lors de la suppression du constat');
    }
  };

  if (loading) return <div className="liste-page">Chargement...</div>;

  return (
    <div className="liste-page">
      <FilterBox onFilter={handleFilter} />
      <div className="result-count">{filtered.length} constats correspondent aux critères</div>
      <ConstatToolbar
        onAdd={()  => setActivePage('creer-constat')}
        onDelete={handleDelete}
        onCopy={handleCopy}
        onEdit={handleEdit}
        onArchiver={handleArchiver}
        selectedId={selectedId}
        selectedStatut={constats.find(c => c.id === selectedId)?.statut}
        onView={() => handleView()}
        userRole={userRole}
      />
      <ConstatTable
        constats={filtered}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onView={(id) => handleView(id)}
      />
    </div>
  );
}

export default ListeConstats;