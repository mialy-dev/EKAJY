import { Search } from "lucide-react";
import { useState } from "react";
import "../styles/FilterBox.css";

function FilterBox({ onFilter, mode = "constats" }) {
  const [filters, setFilters] = useState({ nom: "", nature: "", phase: "", archive: false });

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    const updated = { ...filters, [name]: type === "checkbox" ? checked : value };
    setFilters(updated);
    if (onFilter) onFilter(updated);
  };

  const label = mode === "projets" ? "Nom du projet" : "Nom du projet";
  const archiveLabel = mode === "projets" ? "Projets archivés" : "Constats archivés";
  const title = mode === "projets" ? "Filtrer les Projets" : "Filtrer les Constats";

  return (
    <div className="filter-box">
      <div className="filter-title">{title}</div>
      <div className="filter-row">
        <label className="filter-label wide">{label}</label>
        <div className="filter-input-wrap">
          <input className="filter-input large" name="nom" value={filters.nom} onChange={handleChange} />
          <Search className="filter-search-icon" />
        </div>
      </div>
      <div className="filter-row">
        <label className="filter-label wide">Nature
           des travaux</label>
        <select className="filter-select" name="nature" value={filters.nature} onChange={handleChange}>
          <option value="">Toutes</option>
          <option value="Construction">Construction</option>
          <option value="Rénovation">Rénovation</option>
        </select>
        <select className="filter-select" name="phase" value={filters.phase} onChange={handleChange}>
          <option value="">Phase contrôle en cours</option>
          <option value="Réception de supports">Réception de supports</option>
        </select>
        <label className="filter-checkbox">
          <input type="checkbox" name="archive" checked={filters.archive} onChange={handleChange} />
          {archiveLabel}
        </label>
      </div>
    </div>
  );
}

export default FilterBox;