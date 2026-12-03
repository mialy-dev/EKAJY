import { useState } from 'react';
import { Plus, Trash2, Pencil, Copy, Archive, LayoutDashboard, FileText, Mail, List, Users } from 'lucide-react';
import { ModalTableauDeBord, ModalRelances } from './TableauDeBord';
import '../styles/Toolbar.css';

function Toolbar({ onAdd, onDelete, onEdit, onCopy, onArchiver, onListeConstat, onListeRemarques, onUtilisateurs, selectedStatut, userRole }) {
  const [showTDB,      setShowTDB]      = useState(false);
  const [showRelances, setShowRelances] = useState(false);
  const isEditeur = userRole === 'editeur';

  return (
    <>
      <div className="toolbar">
        <div className="toolbar-left">
          {isEditeur && <button className="tbtn tbtn-add"  onClick={onAdd}      title="Ajouter"><Plus    size={13} /></button>}
          {isEditeur && <button className="tbtn tbtn-del"  onClick={onDelete}   title="Supprimer"><Trash2 size={13} /></button>}
          {isEditeur && <button className="tbtn tbtn-edit" onClick={onEdit}     title="Modifier"><Pencil size={13} /></button>}
          {isEditeur && <button className="tbtn tbtn-copy" onClick={onCopy}     title="Copier"><Copy    size={13} /></button>}
          {isEditeur && (
            <button className="tbtn" onClick={onArchiver}>
              <Archive size={13} /> {selectedStatut === 'archive' ? 'Désarchiver' : 'Archiver'}
            </button>
          )}
          <button className="tbtn" onClick={() => setShowTDB(true)}>
            <LayoutDashboard size={13} /> Tableau de bord
          </button>
        </div>
        <div className="toolbar-right">
          <button className="tbtn" onClick={onListeConstat}><FileText size={13} /> Liste constat</button>
          <button className="tbtn" onClick={() => setShowRelances(true)}><Mail size={13} /> Gestion des relances</button>
          <button className="tbtn" onClick={onListeRemarques}><List size={13} /> Liste des remarques</button>
          {isEditeur && <button className="tbtn" onClick={onUtilisateurs}><Users size={13} /> Utilisateurs</button>}
          {!isEditeur && <button className="tbtn" onClick={onUtilisateurs}><Users size={13} /> Mes demandes</button>}
        </div>
      </div>

      {showTDB      && <ModalTableauDeBord onClose={() => setShowTDB(false)} />}
      {showRelances && <ModalRelances      onClose={() => setShowRelances(false)} />}
    </>
  );
}

export default Toolbar;
