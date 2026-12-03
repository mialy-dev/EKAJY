import { useState, useEffect, useCallback, useRef } from 'react';
import api, { reserveService } from '../services/api';
import logoETC from '../assets/logoETC.jpg';
import { genererQuitusT } from '../utils/genererPVAutres';
import { useEntete } from '../hooks/useEntete';
import '../styles/ListeReserves.css';

const STATUTS        = ['À corriger', 'En cours'];
const STATUTS_CHANGE = ['À corriger', 'En cours', 'Levée'];

const STATUT_STYLE = {
  'À corriger': { background: '#fee2e2', color: '#991b1b', border: '#fca5a5' },
  'En cours':   { background: '#fef3c7', color: '#92400e', border: '#fcd34d' },
  'Levée':      { background: '#dcfce7', color: '#166534', border: '#86efac' },
};

function BadgeStatut({ statut }) {
  const s = STATUT_STYLE[statut] || {};
  return (
    <span style={{
      padding: '3px 10px', fontSize: 11, fontWeight: 700, borderRadius: 10,
      background: s.background, color: s.color, border: `1px solid ${s.border}`,
      whiteSpace: 'nowrap',
    }}>
      {statut}
    </span>
  );
}

function ModaleQuitusReserve({ reserve, onConfirm, onClose }) {
  const [descIntervention, setDescIntervention] = useState('');
  const [generating, setGenerating] = useState(false);
  const { entete, sauvegarder } = useEntete();
  const [formEntete, setFormEntete] = useState(null);

  const ouvrirEntete = () => setFormEntete({ ...entete });
  const fermerEntete = () => setFormEntete(null);
  const sauverEntete = () => { sauvegarder(formEntete); setFormEntete(null); };

  const handleGenerer = async () => {
    setGenerating(true);
    try {
      const constatFactice = {
        projet_nom:    reserve.projet_nom    || '',
        date_constat:  new Date().toISOString().split('T')[0],
        lot_par_defaut: reserve.lot         || '',
        titre_constat: 'Quitus Travaux',
      };
      const pvData = {
        operation:               reserve.projet_nom   || '',
        batiment:                reserve.batiment     || '',
        niveau:                  reserve.niveau       || '',
        numero:                  String(reserve.numero || ''),
        descriptionDegats:       reserve.remarque     || '',
        descriptionIntervention: descIntervention,
      };
      const html = genererQuitusT(constatFactice, [], pvData, reserve.logo_maitre_douvrage || logoETC);

      // Chargement html2pdf si besoin
      if (!window.html2pdf) {
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
          s.onload = resolve; s.onerror = reject;
          document.head.appendChild(s);
        });
      }
      const nomFichier = `Quitus_${reserve.projet_nom}_${reserve.batiment || ''}_${reserve.numero}.pdf`
        .replace(/[^a-zA-Z0-9_.\-]/g, '_');
      const blob = await window.html2pdf().set({
        margin:      [0, 0, 14, 0],
        filename:    nomFichier,
        image:       { type: 'jpeg', quality: 0.95 },
        html2canvas: { scale: 2, useCORS: true, logging: false },
        jsPDF:       { unit: 'mm', format: 'a4', orientation: 'portrait' },
      }).from(html).outputPdf('blob');

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = nomFichier; a.click();
      URL.revokeObjectURL(url);

      onConfirm();
    } catch (err) {
      console.error('Erreur génération quitus:', err);
      alert('Erreur lors de la génération du quitus');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="qr-overlay">
      <div className="qr-modal">

        {/* Header */}
        <div className="qr-header">
          <div className="qr-header-left">
            <div className="qr-header-icon">📝</div>
            <div>
              <div className="qr-pretitle">Quitus d'intervention</div>
              <div className="qr-title">Réserve n°{reserve.numero} — {reserve.projet_nom}</div>
            </div>
          </div>
          <div className="qr-header-actions">
            <button type="button" className={`qr-btn-settings${formEntete ? ' active' : ''}`} onClick={formEntete ? fermerEntete : ouvrirEntete}>
              ⚙️ En-tête
            </button>
            <button className="qr-btn-close" onClick={onClose} type="button">✕</button>
          </div>
        </div>

        {/* Panneau paramètres en-tête */}
        {formEntete && (
          <div className="qr-entete-panel">
            <div className="qr-entete-inner">
              <div className="qr-entete-heading">Paramètres de l'en-tête</div>

              {/* Logo */}
              <div className="qr-entete-logo-row">
                {formEntete.logo
                  ? <img src={formEntete.logo} alt="logo" className="qr-entete-logo-preview" />
                  : <div className="qr-entete-logo-empty">LOGO</div>
                }
                <div className="qr-entete-logo-btns">
                  <label className="qr-btn-upload">
                    {formEntete.logo ? 'Changer le logo' : '+ Importer un logo'}
                    <input type="file" accept="image/*" style={{ display: 'none' }}
                      onChange={(e) => {
                        const file = e.target.files?.[0]; if (!file) return;
                        const r = new FileReader();
                        r.onload = (ev) => setFormEntete(p => ({ ...p, logo: ev.target.result }));
                        r.readAsDataURL(file);
                      }}
                    />
                  </label>
                  {formEntete.logo && (
                    <button type="button" className="qr-btn-remove-logo" onClick={() => setFormEntete(p => ({ ...p, logo: null }))}>Supprimer</button>
                  )}
                </div>
              </div>

              {/* Champs */}
              <div className="qr-entete-fields">
                <div className="qr-entete-field full">
                  <label className="qr-entete-label">Nom de la société</label>
                  <input className="qr-entete-input" value={formEntete.nom || ''} onChange={(e) => setFormEntete(p => ({ ...p, nom: e.target.value }))} />
                </div>
                <div className="qr-entete-field full">
                  <label className="qr-entete-label">Adresse</label>
                  <input className="qr-entete-input" value={formEntete.adresse || ''} onChange={(e) => setFormEntete(p => ({ ...p, adresse: e.target.value }))} />
                </div>
                <div className="qr-entete-field">
                  <label className="qr-entete-label">Ville / Code postal</label>
                  <input className="qr-entete-input" value={formEntete.ville || ''} onChange={(e) => setFormEntete(p => ({ ...p, ville: e.target.value }))} />
                </div>
                <div className="qr-entete-field">
                  <label className="qr-entete-label">Téléphone</label>
                  <input className="qr-entete-input" value={formEntete.tel || ''} onChange={(e) => setFormEntete(p => ({ ...p, tel: e.target.value }))} />
                </div>
                <div className="qr-entete-field full">
                  <label className="qr-entete-label">Email</label>
                  <input className="qr-entete-input" value={formEntete.email || ''} onChange={(e) => setFormEntete(p => ({ ...p, email: e.target.value }))} />
                </div>
              </div>

              <div className="qr-entete-footer">
                <button type="button" className="qr-btn-cancel" onClick={fermerEntete}>Annuler</button>
                <button type="button" className="qr-btn-save" onClick={sauverEntete}>Enregistrer</button>
              </div>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="qr-body">

          {/* Infos réserve */}
          <div className="qr-info-grid">
            <div className="qr-info-item"><span className="qr-info-label">Opération</span><span className="qr-info-value">{reserve.projet_nom || '—'}</span></div>
            <div className="qr-info-item"><span className="qr-info-label">Lot</span><span className="qr-info-value">{reserve.lot || '—'}</span></div>
            <div className="qr-info-item"><span className="qr-info-label">Bâtiment</span><span className="qr-info-value">{reserve.batiment || '—'}</span></div>
            <div className="qr-info-item"><span className="qr-info-label">Niveau</span><span className="qr-info-value">{reserve.niveau || '—'}</span></div>
          </div>

          {/* Description dégâts */}
          <div className="qr-field">
            <label className="qr-label">
              Description Dégâts
              <span className="qr-badge-auto">auto</span>
            </label>
            <div className="qr-degats-box">{reserve.remarque || '—'}</div>
          </div>

          {/* Description intervention */}
          <div className="qr-field">
            <label className="qr-label">
              Description Intervention
              <span className="qr-required">•</span>
            </label>
            <textarea
              className="qr-textarea"
              placeholder="Décrivez l'intervention réalisée…"
              value={descIntervention}
              onChange={(e) => setDescIntervention(e.target.value)}
              rows={4}
            />
          </div>
        </div>

        {/* Footer */}
        <div className="qr-footer">
          <span className="qr-footer-hint">Le statut passera à « Levée » après génération</span>
          <div className="qr-footer-actions">
            <button className="qr-btn-cancel" type="button" onClick={onClose}>Annuler</button>
            <button className="qr-btn-confirm" type="button" onClick={handleGenerer} disabled={generating}>
              {generating
                ? <><span style={{fontSize:14}}>⏳</span> Génération…</>
                : <><span style={{fontSize:14}}>📄</span> Générer le quitus</>
              }
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}

export default function ListeReserves({ userRole }) {
  const [reserves,       setReserves]       = useState([]);
  const [filtered,       setFiltered]       = useState([]);
  const [loading,        setLoading]        = useState(true);
  const [search,         setSearch]         = useState('');
  const [statut,         setStatut]         = useState('');
  const [projet,         setProjet]         = useState('');
  const [changing,       setChanging]       = useState(null);
  const [modaleQuitus,   setModaleQuitus]   = useState(null); // reserve concernée
  const debounceRef = useRef({});

  const charger = useCallback(async () => {
    try {
      setLoading(true);
      const res = await reserveService.obtenirTous();
      if (res.success) {
        setReserves(res.data);
        setFiltered(res.data);
      }
    } catch (err) {
      console.error('Erreur chargement réserves:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { charger(); }, [charger]);

  const filtrer = useCallback((s, st, pr, data) => {
    let r = data;
    if (s)  r = r.filter(x =>
      x.remarque?.toLowerCase().includes(s.toLowerCase()) ||
      x.projet_nom?.toLowerCase().includes(s.toLowerCase()) ||
      x.titre_constat?.toLowerCase().includes(s.toLowerCase()) ||
      String(x.numero).includes(s)
    );
    if (st) r = r.filter(x => x.statut === st);
    if (pr) r = r.filter(x => x.projet_nom === pr);
    setFiltered(r);
  }, []);

  const onSearch  = (e) => { setSearch(e.target.value);  filtrer(e.target.value, statut, projet, reserves); };
  const onStatut  = (e) => { setStatut(e.target.value);  filtrer(search, e.target.value, projet, reserves); };
  const onProjet  = (e) => { setProjet(e.target.value);  filtrer(search, statut, e.target.value, reserves); };

  const handleChangerStatut = async (reserve, nouveauStatut) => {
    if (reserve.statut === nouveauStatut) return;
    // Si passage à "Levée" → ouvrir la modale quitus d'abord
    if (nouveauStatut === 'Levée') {
      setModaleQuitus(reserve);
      return;
    }
    setChanging(reserve.id);
    try {
      const res = await reserveService.changerStatut(reserve.id, nouveauStatut);
      if (res.success) {
        const updated = reserves.map(r =>
          r.id === reserve.id ? { ...r, statut: nouveauStatut } : r
        );
        setReserves(updated);
        filtrer(search, statut, projet, updated);
      }
    } catch (err) {
      console.error('Erreur changement statut:', err);
      alert('Erreur lors du changement de statut');
    } finally {
      setChanging(null);
    }
  };

  // Appelé après génération du quitus : on confirme la levée côté serveur
  const confirmerLevee = async () => {
    const reserve = modaleQuitus;
    setModaleQuitus(null);
    setChanging(reserve.id);
    try {
      const res = await reserveService.changerStatut(reserve.id, 'Levée');
      if (res.success) {
        const actives = reserves.filter(r => r.id !== reserve.id || !['Levée'].includes('Levée'));
        const updated = actives.filter(r => STATUTS.includes(r.statut) || r.id !== reserve.id);
        const finale  = reserves.filter(r => r.id !== reserve.id);
        setReserves(finale);
        filtrer(search, statut, projet, finale);
      }
    } catch (err) {
      console.error('Erreur confirmation levée:', err);
    } finally {
      setChanging(null);
    }
  };

  const handleChangerDateLimite = (reserveId, date) => {
    // Mise à jour optimiste locale
    const updated = reserves.map(r =>
      r.id === reserveId ? { ...r, date_limite_levee: date || null } : r
    );
    setReserves(updated);
    filtrer(search, statut, projet, updated);

    // Debounce : envoie au serveur 600ms après la dernière frappe
    clearTimeout(debounceRef.current[reserveId]);
    debounceRef.current[reserveId] = setTimeout(async () => {
      try {
        await api.patch(`/reserves/${reserveId}/date-limite`, { date_limite_levee: date || null });
      } catch (err) {
        console.error('Erreur sauvegarde date limite:', err);
      }
    }, 600);
  };

  // Couleur de la date selon l'échéance
  const styleDateLimite = (dateStr) => {
    if (!dateStr) return {};
    const diff = Math.ceil((new Date(dateStr) - new Date()) / 86400000);
    if (diff < 0)  return { color: '#dc2626', fontWeight: 700 }; // dépassé
    if (diff <= 1) return { color: '#dc2626', fontWeight: 700 }; // J ou J-1
    if (diff <= 3) return { color: '#d97706', fontWeight: 600 }; // J-3
    if (diff <= 7) return { color: '#ca8a04', fontWeight: 500 }; // J-7
    return { color: '#16a34a' };
  };

  const projetsUniques = [...new Set(reserves.map(r => r.projet_nom).filter(Boolean))].sort();

  const fmt = (d) => d ? new Date(d).toLocaleDateString('fr-FR') : '—';

  const isEnRetard = (r) => {
    if (!r.date_butoir) return false;
    return new Date(r.date_butoir) < new Date();
  };

  if (loading) return <div className="liste-page"><p style={{ padding: 20 }}>Chargement…</p></div>;

  return (
    <div className="liste-page">
      {modaleQuitus && (
        <ModaleQuitusReserve
          reserve={modaleQuitus}
          onConfirm={confirmerLevee}
          onClose={() => setModaleQuitus(null)}
        />
      )}
      {/* Filtres */}
      <div className="filter-box">
        <p className="filter-box-title">Réserves actives</p>
        <div className="filter-box-row">
          <div className="filter-field">
            <label>Recherche</label>
            <div className="filter-input-wrap">
              <input
                className="filter-input"
                placeholder="N°, remarque, projet…"
                value={search}
                onChange={onSearch}
              />
            </div>
          </div>
          <div className="filter-field">
            <label>Statut</label>
            <select className="filter-select" value={statut} onChange={onStatut}>
              <option value="">Tous</option>
              {STATUTS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          {projetsUniques.length > 1 && (
            <div className="filter-field">
              <label>Projet</label>
              <select className="filter-select" value={projet} onChange={onProjet}>
                <option value="">Tous</option>
                {projetsUniques.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Compteur */}
      <div className="result-count">{filtered.length} réserve(s)</div>

      {/* Tableau */}
      <div className="constats-table-wrap">
        <table className="constats-table">
          <thead>
            <tr>
              <th style={{ width: 36 }}>N°</th>
              <th style={{ width: 90 }}>Statut</th>
              <th>Remarque / Lot</th>
              <th style={{ width: 90 }}>Bâtiment</th>
              <th style={{ width: 80 }}>Niveau</th>
              <th style={{ width: 110 }}>Plan</th>
              <th style={{ width: 120 }}>Constat</th>
              <th style={{ width: 120 }}>Projet</th>
              <th style={{ width: 120 }}>Date limite</th>
              <th style={{ width: 110 }}>Changer statut</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={10} className="no-data">Aucune réserve active</td>
              </tr>
            ) : filtered.map((r) => (
              <tr key={r.id}>
                <td style={{ textAlign: 'center' }}>
                  <span className="reserve-pin" style={{ background: r.couleur || '#ef4444' }}>
                    {r.numero}
                  </span>
                </td>
                <td><BadgeStatut statut={r.statut} /></td>
                <td className="reserve-remarque">
                  <div className="reserve-remarque-text">{r.remarque || '—'}</div>
                  {r.lot && <span className="reserve-lot">{r.lot}</span>}
                </td>
                <td className="reserve-cell-sm">{r.batiment || '—'}</td>
                <td className="reserve-cell-sm">{r.niveau || '—'}</td>
                <td className="reserve-cell-sm">{r.plan_designation || '—'}</td>
                <td className="reserve-cell-sm">{r.titre_constat || '—'}</td>
                <td className="reserve-cell-sm" style={{ fontWeight: 600 }}>{r.projet_nom || '—'}</td>
                <td style={{ minWidth: 120 }}>
                  <input
                    type="date"
                    value={r.date_limite_levee ? r.date_limite_levee.split('T')[0] : ''}
                    onChange={(e) => handleChangerDateLimite(r.id, e.target.value)}
                    min={new Date().toISOString().split('T')[0]}
                    style={{ fontSize: 11, border: '1px solid #d1d5db', borderRadius: 4, padding: '2px 4px', ...styleDateLimite(r.date_limite_levee) }}
                  />
                </td>
                <td>
                  <select
                    className="reserve-statut-select"
                    value={r.statut}
                    disabled={changing === r.id}
                    onChange={(e) => handleChangerStatut(r, e.target.value)}
                  >
                    {STATUTS_CHANGE.map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
