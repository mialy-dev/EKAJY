import "../styles/ProjetTable.css";

function ProjetTable({ projets, selectedId, onSelect, onDoubleClick }) {
  return (
    <div className="table-wrap">
      <table className="proj-table">
        <thead>
          <tr>
            <th>Nom du projet</th>
            <th style={{ width: "300px" }}>Bâtiments</th>
            <th style={{ width: "300px" }}>Nature Travaux</th>
            <th style={{ width: "300px" }}>Phase contrôle en cours</th>
            <th style={{ width: "300px" }}>Date</th>
          </tr>
        </thead>
        <tbody>
          {projets.map((projet) => {
            const batiments = (projet.batiments || "")
              .split(",")
              .map((b) => b.trim())
              .filter(Boolean);

            return (
              <tr
                key={projet.id}
                className={selectedId === projet.id ? "row-selected" : ""}
                onClick={() => onSelect(projet.id)}
                onDoubleClick={() => onDoubleClick && onDoubleClick(projet.id)}
              >
                <td>{projet.nom}</td>
                <td className="cell-batiments">
                  {batiments.length === 0 ? (
                    <span className="batiment-empty">—</span>
                  ) : (
                    <>
                      {batiments.slice(0, 3).map((b, i) => (
                        <span key={i} className="batiment-badge">{b}</span>
                      ))}
                      {batiments.length > 3 && (
                        <span className="batiment-badge batiment-more">
                          +{batiments.length - 3}
                        </span>
                      )}
                    </>
                  )}
                </td>
                <td className="cell-nature">{projet.nature}</td>
                <td className={`cell-phase ${projet.phaseClass}`}>
                  {projet.phase}
                </td>
                <td className="cell-date">
                  {projet.date
                    ? new Date(projet.date).toLocaleDateString("fr-FR")
                    : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default ProjetTable;