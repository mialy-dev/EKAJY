import { useState, useEffect, useRef } from 'react';
import { utilisateurService } from '../services/api';

function ProjetFormGeneral({ form, intervenants, isStatusOpen, onChange, onIntervenantCountChange, onIntervenantChange, onCancel, onSave, canSave, query, onQueryChange }) {
  const [suggestions, setSuggestions] = useState([]);
  const [activeIdx,   setActiveIdx]   = useState(null);
  const [dropdownPos, setDropdownPos] = useState({ top: 0, left: 0, width: 0 });
  const dropdownRef = useRef(null);
  const inputRefs   = useRef({});

  useEffect(() => {
    utilisateurService.suggestions()
      .then(r => setSuggestions(r.data || []))
      .catch(err => console.error('suggestions error:', err));
  }, []);

  useEffect(() => {
    const close = (e) => { if (dropdownRef.current && !dropdownRef.current.contains(e.target)) setActiveIdx(null); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const openDropdown = (index) => {
    const el = inputRefs.current[index];
    if (el) {
      const rect = el.getBoundingClientRect();
      setDropdownPos({ top: rect.bottom + 2, left: rect.left, width: rect.width });
    }
    setActiveIdx(index);
  };

  const emailsUtilises = (idx) =>
    intervenants
      .filter((_, i) => i !== idx)
      .map(it => it.email.toLowerCase())
      .filter(Boolean);

  const filteredFor = (idx) => {
    const q = (query[idx] || '').toLowerCase();
    const utilises = emailsUtilises(idx);
    const dispo = suggestions.filter(s => !utilises.includes(s.email.toLowerCase()));
    if (!q) return dispo;
    return dispo.filter(s => s.email.toLowerCase().includes(q) || s.nom.toLowerCase().includes(q));
  };

  // const hasInvalidIntervenant = intervenants.some((it, i) => !it.email && (query[i] || '').trim().length > 0);

  const selectSuggestion = (idx, s) => {
    onIntervenantChange(idx, 'email',  s.email);
    onIntervenantChange(idx, 'nom',    s.nom);
    onIntervenantChange(idx, 'numero', s.telephone || '');
    setActiveIdx(null);
    onQueryChange(q => ({ ...q, [idx]: '' }));
  };

  return (
    <div className="form-body">
      <div className="form-body-row">
        <div className="form-col">
          <h4 className="section-title">Informations de la société </h4>
          <div className="form-row">
            <label className="form-lbl">Société</label>
            <input className="form-inp" name="societe1" value={form.societe1} onChange={onChange} />
          </div>
          <div className="form-row">
            <label className="form-lbl">Adresse</label>
            <input className="form-inp" name="adresse" value={form.adresse} onChange={onChange} />
          </div>


          <h4 className="section-title" style={{ marginTop: "16px" }}>Equipes Intervenants</h4>
          <div className="form-row">
            <label className="form-lbl">Nb. intervenants</label>
            <input
              className="form-inp small" min="0" max="10"
              name="nbIntervenants" type="number"
              value={form.nbIntervenants}
              onChange={onIntervenantCountChange}
            />
          </div>

          {intervenants.length > 0 && (
            <div className="intervenants-panel" ref={dropdownRef}>
              {intervenants.map((it, index) => {
                const filtered = filteredFor(index);
                return (
                <div className="intervenant-card" key={`intervenant-${index + 1}`}>
                  <div className="intervenant-title">Intervenant {index + 1}</div>
                  <div className="intervenant-grid">
                    <label><span>Nom</span>
                      <input className="form-inp" value={it.nom} readOnly={!!it.email}
                        style={it.email ? { background: '#f8f9fb', cursor: 'default' } : {}}
                        onChange={(e) => !it.email && onIntervenantChange(index, "nom", e.target.value)} />
                    </label>
                    <label style={{ position: 'relative' }}><span>Email</span>
                      {it.email ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <input className="form-inp" value={it.email} readOnly style={{ background: '#f8f9fb', cursor: 'default', flex: 1 }} />
                          <button type="button" onClick={() => {
                            onIntervenantChange(index, 'email', '');
                            onIntervenantChange(index, 'nom', '');
                            onIntervenantChange(index, 'numero', '');
                          }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#9ca3af', fontSize: 14, padding: '0 4px' }} title="Effacer">✕</button>
                        </div>
                      ) : (
                        <>
                          <input
                            ref={el => inputRefs.current[index] = el}
                            className="form-inp" value={query[index] || ''}
                            placeholder="Rechercher un utilisateur..."
                            onChange={(e) => {
                              onQueryChange(q => ({ ...q, [index]: e.target.value }));
                              openDropdown(index);
                            }}
                            onFocus={() => openDropdown(index)}
                            autoComplete="off"
                          />
                          {activeIdx === index && filtered.length > 0 && (
                            <ul ref={dropdownRef} style={{
                              position: 'fixed', top: dropdownPos.top, left: dropdownPos.left, width: dropdownPos.width,
                              zIndex: 9999, background: '#fff', border: '1px solid #d1d5db', borderRadius: 6,
                              margin: 0, padding: 0, listStyle: 'none', maxHeight: 180, overflowY: 'auto',
                              boxShadow: '0 4px 12px rgba(0,0,0,0.15)'
                            }}>
                              {filtered.map((s, i) => (
                                <li key={i}
                                  onMouseDown={() => selectSuggestion(index, s)}
                                  style={{ padding: '7px 12px', cursor: 'pointer', fontSize: 12, borderBottom: '1px solid #f3f4f6' }}
                                  onMouseEnter={e => e.currentTarget.style.background = '#f0f4ff'}
                                  onMouseLeave={e => e.currentTarget.style.background = ''}
                                >
                                  <span style={{ fontWeight: 600 }}>{s.nom}</span>
                                  <span style={{ color: '#6b7280', marginLeft: 8 }}>{s.email}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                          {(query[index] || '').length > 0 && filtered.length === 0 && (
                            <div style={{ position: 'fixed', top: dropdownPos.top, left: dropdownPos.left, width: dropdownPos.width, zIndex: 9999, background: '#fff', border: '1px solid #fca5a5', borderRadius: 6, padding: '8px 12px', fontSize: 12, color: '#dc2626', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
                              ⚠ Cet intervenant n'existe pas dans la base de données
                            </div>
                          )}
                        </>
                      )}``
                    </label>
                    <label><span>Numero</span>
                      <input className="form-inp" value={it.numero}
                        onChange={(e) => onIntervenantChange(index, "numero", e.target.value)} />
                    </label>
                  </div>
                </div>
                );
              })}
            </div>
          )}

          <h4 className="section-title" style={{ marginTop: "16px" }}>Maître d'ouvrage</h4>
          <div className="form-row">
            <label className="form-lbl">Nom du projet</label>
            <input className="form-inp" name="nom" value={form.nom} onChange={onChange} />
          </div>
          <div className="form-row">
            <label className="form-lbl">Nom du maître d'ouvrage</label>
            <input className="form-inp" name="maitreDOuvrage" value={form.maitreDOuvrage} onChange={onChange} />
          </div>
          <div className="form-row">
            <label className="form-lbl">Logo du maître d'ouvrage</label>
            <input
              className="form-inp"
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = (event) => onChange({ target: { name: 'logoMaitreDOuvrage', value: event.target.result } });
                reader.readAsDataURL(file);
              }}
            />
          </div>
          {form.logoMaitreDOuvrage && (
            <div className="form-row">
              <label className="form-lbl">Aperçu</label>
              <img src={form.logoMaitreDOuvrage} alt="Logo du maître d'ouvrage" style={{ maxWidth: 140, maxHeight: 60, objectFit: 'contain' }} />
            </div>
          )}
        </div>

        <div className="form-col">
          <h4 className="section-title">Description des travaux</h4>
          <div className="form-row">
            <label className="form-lbl">Nature des travaux</label>
            <select className="form-sel" name="nature" value={form.nature} onChange={onChange}>
              <option>Construction</option>
              <option>Rénovation</option>
            </select>
            <div className="color-sq" style={{ background: "#00bcd4" }} />
          </div>
          <div className="form-row">
            <label className="form-lbl">Phase contrôle en cours</label>
            <select className="form-sel" name="phase" value={form.phase} onChange={onChange}>
              <option>Réception de supports</option>
              <option>En cours</option>
            </select>
            <div className="color-sq" style={{ background: "#ffee00" }} />
          </div>

          <div className="form-row">
            <label className="form-lbl">Surface travaux</label>
            <input className="form-inp small" name="surface" value={form.surface} onChange={onChange} />
          </div>
          <div className="form-row">
            <label className="form-lbl">Nombre d'ouvriers</label>
            <input
              className="form-inp small"
              name="nombre_ouvriers"
              type="number"
              min="1"
              value={form.nombre_ouvriers}
              onChange={onChange}
            />
          </div>
          {isStatusOpen && (
            <div className="status-inline">
              <h4 className="status-title">Statut du Projet</h4>
              <div className="status-row">
                <button
                  className={`stat-btn stat-localisation${form.statut === 'remarques_localisation' ? ' selected' : ''}`}
                  type="button"
                  onClick={() => onChange({ target: { name: 'statut', value: 'remarques_localisation' } })}
                >
                  Remarques avec Localisation
                </button>
                <button
                  className={`stat-btn stat-archived${form.statut === 'archive' ? ' selected' : ''}`}
                  type="button"
                  onClick={() => onChange({ target: { name: 'statut', value: 'archive' } })}
                >
                  Projet archivé
                </button>
              </div>
              <p className="archive-note">
                Un projet archivé est conservé et reste visible dans les archives ainsi que dans le suivi de chantier.
              </p>
            </div>
          )}

          <div className="form-col-actions">
            <button className="btn-col-cancel" onClick={onCancel} type="button">Annuler</button>
            <button className="btn-col-save" onClick={onSave} type="button" disabled={!canSave} title={!canSave ? (!form.nom.trim() ? 'Nom du projet requis' : 'Intervenants invalides ou plans manquants') : 'Valider'} style={!canSave ? { opacity: 0.5, cursor: 'not-allowed' } : {}}>{canSave === false ? 'Valider' : canSave === 'submitting' ? 'Envoi…' : 'Valider'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ProjetFormGeneral;