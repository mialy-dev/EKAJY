import "../styles/ConstatTable.css";

function ConstatTable({ constats, selectedId, onSelect, onView }) {
  return (
    <div className="table-wrap">
      <table className="constat-table">
        <thead>
          <tr>
            <th>Référence</th>
            <th>Titre</th>
            <th>Projet</th>
            <th style={{ width: "100px" }}>Date</th>
            <th style={{ width: "140px" }}>Phase</th>
            <th style={{ width: "140px" }}>Nature</th>
            <th style={{ width: "120px" }}>Lot</th>
            <th style={{ width: "90px" }}>Statut</th>
          </tr>
        </thead>
        <tbody>
          {constats.map((constat) => (
            <tr
              key={constat.id}
              className={`${selectedId === constat.id ? 'row-selected' : ''} ${constat.statut === 'archive' ? 'row-archived' : ''}`}
              onClick={() => onSelect(constat.id)}
              onDoubleClick={() => onView(constat.id)}
            >
              <td>{constat.reference_doc}</td>
              <td>{constat.titre_constat}</td>
              <td>{constat.projet_nom}</td>
              <td>{new Date(constat.date_constat).toLocaleDateString('fr-FR')}</td>
              <td className="cell-phase">
                <span className="badge" data-value={constat.phase_controle}>{constat.phase_controle}</span>
              </td>
              <td className="cell-nature">
                <span className="badge" data-value={constat.nature}>{constat.nature}</span>
              </td>
              <td>{constat.lot_par_defaut}</td>
              <td style={{ textAlign: 'center', fontSize: '11px', fontWeight: 'bold', color: constat.statut === 'archive' ? '#888' : '#1a4a1a' }}>
                {constat.statut === 'archive' ? 'Archivé' : 'Actif'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default ConstatTable;
