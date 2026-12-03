import { Plus, Trash2, Eye, Pencil, Copy, Archive, Download } from "lucide-react";
import { API_URL } from "../services/api";
import "../styles/Toolbar.css";

function ConstatToolbar({ onAdd, onDelete, onView, onEdit, onCopy, onArchiver, selectedId, selectedStatut, userRole }) {
  const isEditeur = userRole === 'editeur' || userRole === 'admin';
  const isIntervenant = userRole === 'intervenant';

  const handleTelecharger = async () => {
    if (!selectedId) return alert('Sélectionnez un constat');
    try {
      // Vérifier que le constat a au moins une annotation avant de générer
      const { data: plansData } = await import('../services/api').then(m =>
        m.default.get(`/constats/${selectedId}/plans-avec-annotations`)
      );
      const totalAnnotations = (plansData.data || []).reduce((sum, p) => sum + (p.annotations?.length || 0), 0);
      if (totalAnnotations === 0) {
        return alert('Ce constat ne contient aucune annotation. Ouvrez le constat et annotez les plans avant de télécharger le PV.');
      }
      const token = localStorage.getItem('token');
      const r = await fetch(`${API_URL}/constats/${selectedId}/pv-pdf`, { headers: { Authorization: `Bearer ${token}` } });
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `PV_constat_${selectedId}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      alert('Erreur lors du téléchargement du PDF');
    }
  };

  return (
    <div className="toolbar">
      <div className="toolbar-left">
        <button className="tbtn tbtn-add" onClick={onAdd} title="Ajouter"><Plus size={13} /></button>
        {!isIntervenant && <button className="tbtn tbtn-del" onClick={onDelete} title="Supprimer"><Trash2 size={13} /></button>}
        {!isIntervenant && <button className="tbtn tbtn-edit" onClick={onEdit} title="Modifier"><Pencil size={13} /></button>}
        {isEditeur && <button className="tbtn tbtn-copy" onClick={onCopy} title="Copier"><Copy size={13} /></button>}
        {isEditeur && (
          <button className="tbtn" onClick={onArchiver} title="Archiver">
            <Archive size={13} /> {selectedStatut === 'archive' ? 'Désarchiver' : 'Archiver'}
          </button>
        )}
        <button className="tbtn" onClick={onView} title="Voir"><Eye size={13} /> Voir</button>
        {!isIntervenant && (
          <button className="tbtn" onClick={handleTelecharger} title="Télécharger le PV en PDF">
            <Download size={13} /> Télécharger PV
          </button>
        )}
      </div>
    </div>
  );
}

export default ConstatToolbar;