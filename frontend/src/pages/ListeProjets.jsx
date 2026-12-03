import { useState, useEffect, useRef } from "react";
import { projetService, constatService, documentService } from "../services/api";
import FilterBox from "../components/FilterBox";
import Toolbar from "../components/Toolbar";
import ProjetTable from "../components/ProjetTable";
import EditeurPDF from "../components/EditeurPDF";
import "../styles/ListeProjets.css";

// ── Visionneuse PDF ──────────────────────────────────────────────
function VisionneurPDF({ url, nom, onClose }) {
  const canvasRef  = useRef(null);
  const [pdf,      setPdf]      = useState(null);
  const [page,     setPage]     = useState(1);
  const [total,    setTotal]    = useState(0);
  const [loading,  setLoading]  = useState(true);
  const [erreur,   setErreur]   = useState(null);
  const renderRef  = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErreur(null);

    const token = localStorage.getItem('token');
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.arrayBuffer())
      .then(async (buf) => {
        if (cancelled) return;
        const pdfjsLib = await import('pdfjs-dist');
        const workerUrl = (await import('pdfjs-dist/build/pdf.worker.mjs?url')).default;
        pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
        const doc = await pdfjsLib.getDocument({ data: buf }).promise;
        if (cancelled) return;
        setPdf(doc);
        setTotal(doc.numPages);
        setPage(1);
        setLoading(false);
      })
      .catch(err => { if (!cancelled) { setErreur(err.message); setLoading(false); } });

    return () => { cancelled = true; };
  }, [url]);

  useEffect(() => {
    if (!pdf || !canvasRef.current) return;
    let cancelled = false;
    if (renderRef.current) renderRef.current.cancel?.();

    pdf.getPage(page).then(p => {
      if (cancelled) return;
      const viewport = p.getViewport({ scale: 1.5 });
      const canvas   = canvasRef.current;
      canvas.width   = viewport.width;
      canvas.height  = viewport.height;
      const task = p.render({ canvasContext: canvas.getContext('2d'), viewport });
      renderRef.current = task;
      task.promise.catch(() => {});
    });
    return () => { cancelled = true; };
  }, [pdf, page]);

  return (
    <div className="pv-overlay" onClick={onClose} style={{ zIndex: 300 }}>
      <div className="pv-viewer" onClick={e => e.stopPropagation()}>
        <div className="pv-viewer-bar">
          <span className="pv-viewer-nom">{nom}</span>
          <div className="pv-viewer-nav">
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1}>‹</button>
            <span>{page} / {total}</span>
            <button onClick={() => setPage(p => Math.min(total, p + 1))} disabled={page >= total}>›</button>
          </div>
          <button className="pv-modal-close" onClick={onClose}>×</button>
        </div>
        <div className="pv-viewer-body">
          {loading && <p className="pv-empty">Chargement…</p>}
          {erreur  && <p className="pv-empty" style={{ color: '#dc2626' }}>{erreur}</p>}
          <canvas ref={canvasRef} style={{ display: loading || erreur ? 'none' : 'block', maxWidth: '100%' }} />
        </div>
      </div>
    </div>
  );
}

// ── Onglet Documents ──────────────────────────────────────────────
function OngletDocuments({ constatId }) {
  const [docs,       setDocs]       = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [uploading,  setUploading]  = useState(false);
  const [docOuvert,  setDocOuvert]  = useState(null);
  const [docEdite,   setDocEdite]   = useState(null);
  const inputRef = useRef(null);

  const charger = () => {
    setLoading(true);
    documentService.obtenirParConstat(constatId)
      .then(res => setDocs(res.success ? res.data : []))
      .catch(() => setDocs([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => { charger(); }, [constatId]);

  const handleUpload = async (e) => {
    const fichier = e.target.files?.[0];
    if (!fichier) return;
    setUploading(true);
    try {
      await documentService.uploader(constatId, fichier);
      charger();
    } catch (err) {
      alert(err?.response?.data?.message || 'Erreur upload');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSupprimer = async (doc) => {
    if (!window.confirm(`Supprimer « ${doc.nom} » ?`)) return;
    await documentService.supprimer(doc.id);
    charger();
  };

  const fmt = (octets) => {
    if (!octets) return '';
    if (octets < 1024) return `${octets} o`;
    if (octets < 1024 * 1024) return `${(octets / 1024).toFixed(0)} Ko`;
    return `${(octets / 1024 / 1024).toFixed(1)} Mo`;
  };

  const handleSauvegarderEdition = async (fichier) => {
    try {
      await documentService.supprimer(docEdite.id);
      await documentService.uploader(constatId, fichier);
      setDocEdite(null);
      charger();
    } catch (err) {
      alert('Erreur lors de la sauvegarde',err);
    }
  };

  return (
    <div style={{ padding: '16px 22px', flex: 1, overflow: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <span style={{ fontWeight: 700, fontSize: 13, color: '#1e2a3a' }}>
          {loading ? 'Chargement…' : `${docs.length} document${docs.length !== 1 ? 's' : ''}`}
        </span>
        <label className="pv-upload-btn">
          {uploading ? 'Envoi…' : '+ Ajouter un PDF'}
          <input ref={inputRef} type="file" accept="application/pdf" style={{ display: 'none' }} onChange={handleUpload} disabled={uploading} />
        </label>
      </div>

      {!loading && docs.length === 0 && (
        <p className="pv-empty">Aucun document. Importez un PDF exporté.</p>
      )}

      {docs.length > 0 && (
        <div className="pv-doc-list">
          {docs.map(doc => (
            <div key={doc.id} className="pv-doc-item">
              <span className="pv-doc-icon">📄</span>
              <div className="pv-doc-info">
                <span className="pv-doc-nom">{doc.nom}</span>
                <span className="pv-doc-meta">
                  {fmt(doc.taille)} · {new Date(doc.created_at).toLocaleDateString('fr-FR')}
                </span>
              </div>
              <div className="pv-doc-actions">
                <button className="pv-doc-btn" onClick={() => setDocOuvert(doc)} title="Visualiser">👁</button>
                <button className="pv-doc-btn" onClick={() => setDocEdite(doc)} title="Éditer">✏️</button>
                <button className="pv-doc-btn pv-doc-btn--del" onClick={() => handleSupprimer(doc)} title="Supprimer">🗑</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {docOuvert && (
        <VisionneurPDF
          url={documentService.urlFichier(docOuvert.id)}
          nom={docOuvert.nom}
          onClose={() => setDocOuvert(null)}
        />
      )}

      {docEdite && (
        <EditeurPDF
          docId={docEdite.id}
          nomFichier={docEdite.nom}
          onClose={() => setDocEdite(null)}
          onSave={handleSauvegarderEdition}
        />
      )}
    </div>
  );
}

// ── Modal principale ──────────────────────────────────────────────
function ModalConstatsProjet({ projet, onClose, onOuvrirConstat }) {
  const [onglet,   setOnglet]   = useState('constats');
  const [constats, setConstats] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [constatActif, setConstatActif] = useState(null);

  useEffect(() => {
    constatService.obtenirParProjet(projet.id)
      .then(res => setConstats(res.success ? res.data : []))
      .catch(() => setConstats([]))
      .finally(() => setLoading(false));
  }, [projet.id]);

  const actifs   = constats.filter(c => c.statut !== 'archive');
  const archives = constats.filter(c => c.statut === 'archive');

  const renderLigne = (c) => (
    <tr
      key={c.id}
      className={`pv-row${constatActif?.id === c.id ? ' pv-row--actif' : ''}`}
      onClick={() => setConstatActif(c.id === constatActif?.id ? null : c)}
      onDoubleClick={() => { onClose(); onOuvrirConstat(c.id); }}
    >
      <td>{c.reference_doc || '—'}</td>
      <td className="pv-titre">{c.titre_constat}</td>
      <td>{c.phase_controle}</td>
      <td>{c.nature}</td>
      <td>{c.date_constat ? new Date(c.date_constat).toLocaleDateString('fr-FR') : '—'}</td>
      <td>
        <span className={`pv-badge ${c.statut === 'archive' ? 'pv-badge--archive' : 'pv-badge--actif'}`}>
          {c.statut === 'archive' ? 'Archivé' : 'Actif'}
        </span>
      </td>
    </tr>
  );

  return (
    <div className="pv-overlay" onClick={onClose}>
      <div className="pv-modal" onClick={e => e.stopPropagation()}>

        <div className="pv-modal-header">
          <div>
            <div className="pv-modal-title">{projet.nom}</div>
            <div className="pv-modal-sub">{projet.adresse}</div>
          </div>
          <button className="pv-modal-close" onClick={onClose}>×</button>
        </div>

        {/* Onglets */}
        <div className="pv-tabs">
          <button className={`pv-tab${onglet === 'constats' ? ' active' : ''}`} onClick={() => setOnglet('constats')}>
            Constats {!loading && `(${constats.length})`}
          </button>
          <button
            className={`pv-tab${onglet === 'documents' ? ' active' : ''}`}
            onClick={() => { if (constatActif) setOnglet('documents'); }}
            disabled={!constatActif}
            title={!constatActif ? 'Sélectionnez un constat' : ''}
          >
            Documents{constatActif ? ` — ${constatActif.titre_constat}` : ''}
          </button>
        </div>

        <div className="pv-modal-body">
          {onglet === 'constats' && (
            <>
              {loading && <p className="pv-empty">Chargement…</p>}
              {!loading && constats.length === 0 && (
                <p className="pv-empty">Aucun constat pour ce projet.</p>
              )}
              {!loading && constats.length > 0 && (
                <table className="pv-table">
                  <thead>
                    <tr>
                      {['Référence', 'Titre', 'Phase', 'Nature', 'Date', 'Statut'].map(h => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {actifs.map(renderLigne)}
                    {archives.length > 0 && (
                      <>
                        <tr className="pv-sep-row"><td colSpan={6}>Archivés</td></tr>
                        {archives.map(renderLigne)}
                      </>
                    )}
                  </tbody>
                </table>
              )}
            </>
          )}

          {onglet === 'documents' && constatActif && (
            <OngletDocuments constatId={constatActif.id} />
          )}
        </div>

        <div className="pv-modal-footer">
          <span className="pv-count">
            {onglet === 'constats' && constatActif && (
              <>
                <strong>{constatActif.titre_constat}</strong> sélectionné
                {' · '}
                <button className="pv-link" onClick={() => { onClose(); onOuvrirConstat(constatActif.id); }}>Ouvrir</button>
                {' · '}
                <button className="pv-link" onClick={() => setOnglet('documents')}>Voir documents</button>
              </>
            )}
            {onglet === 'constats' && !constatActif && constats.length > 0 && (
              <span style={{ color: '#9aa3b1' }}>Cliquez sur un constat · Double-clic pour ouvrir</span>
            )}
          </span>
          <button className="pv-modal-btn-close" onClick={onClose}>Fermer</button>
        </div>
      </div>
    </div>
  );
}

function ListeProjets({ setActivePage, onEditProjet, onOuvrirConstat, userRole }) {
  const [projets,       setProjets]       = useState([]);
  const [filtered,      setFiltered]      = useState([]);
  const [selectedId,    setSelectedId]    = useState(null);
  const [loading,       setLoading]       = useState(true);
  const [currentFilter, setCurrentFilter] = useState({});
  const [projetModal,   setProjetModal]   = useState(null);

  useEffect(() => { chargerProjets(currentFilter); }, []);

  const chargerProjets = async (filters = {}) => {
    try {
      const result = await projetService.obtenirTous();
      const data = (result.data || []).map(p => ({
        ...p,
        codePostal: p.code_postal || '',
        nature:     p.nature      || 'Construction',
        phase:      p.phase       || 'Réception de supports',
        phaseClass: getPhaseClass(p.phase),
        date:       p.created_at  || null,
        batiments:  p.batiments   || ''
      }));
      setProjets(data);
      appliquerFiltre(data, filters);
    } catch (error) {
      console.error("Erreur chargement projets :", error);
    } finally {
      setLoading(false);
    }
  };

  const appliquerFiltre = (data, filters) => {
    let result = data;
    if (filters.nom)
      result = result.filter(p => p.nom?.toLowerCase().includes(filters.nom.toLowerCase()));
    if (filters.nature)
      result = result.filter(p => p.nature === filters.nature);
    if (filters.phase)
      result = result.filter(p => p.phase === filters.phase);
    if (!filters.archive)
      result = result.filter(p => p.statut !== 'archive');
    else
      result = result.filter(p => p.statut === 'archive');
    setFiltered(result);
  };

  const getPhaseClass = (phase) => {
    if (!phase) return 'phase-yellow';
    if (phase.includes('Réception')) return 'phase-yellow';
    if (phase.includes('cours')) return 'phase-blue';
    return 'phase-yellow';
  };

  const handleFilter = (filters) => {
    setCurrentFilter(filters);
    appliquerFiltre(projets, filters);
  };

  const handleDelete = async () => {
    if (!selectedId) return;
    if (!window.confirm('Supprimer ce projet ?')) return;
    try {
      await projetService.supprimer(selectedId);
      const updated = projets.filter(p => p.id !== selectedId);
      setProjets(updated);
      appliquerFiltre(updated, currentFilter);
      setSelectedId(null);
    } catch (error) {
      alert("Erreur lors de la suppression du projet",error);
    }
  };
  
  const handleCopy = async () => {
    if (!selectedId) return;
    try {
      const result = await projetService.obtenirParId(selectedId);
      const original = result.data;
      const copie = {
        ...original,
        nom: `${original.nom} (copie)`,
        intervenants: original.intervenants || [],
        plans: (original.plans || []).map(({ id, projet_id, created_at, ...plan }) => plan)
      };
      await projetService.creer(copie);
      await chargerProjets(currentFilter);
    } catch (error) {
      alert("Erreur lors de la copie du projet",error);
    }
  };

  const handleArchiver = async () => {
    if (!selectedId) return;
    try {
      const projet = projets.find(p => p.id === selectedId);
      const newStatut = projet.statut === 'archive' ? 'remarques_localisation' : 'archive';
      await projetService.changerStatut(selectedId, newStatut);
      await chargerProjets(currentFilter);
    } catch (error) {
      alert("Erreur lors de l'archivage",error);
    }
  };

  if (loading) return <div className="liste-page">Chargement...</div>;

  return (
    <div className="liste-page">
      <FilterBox onFilter={handleFilter} mode="projets" />
      <div className="result-count">{filtered.length} projets correspondent aux critères</div>
      <Toolbar
        onAdd={()    => setActivePage("creer")}
        onDelete={handleDelete}
        onEdit={()   => selectedId && onEditProjet(selectedId)}
        onCopy={handleCopy}
        onArchiver={handleArchiver}
        selectedStatut={projets.find(p => p.id === selectedId)?.statut}
        onListeConstat={() => setActivePage("liste-constats")}
        onListeRemarques={() => setActivePage("liste-remarques")}
        onUtilisateurs={() => setActivePage("utilisateurs")}
        userRole={userRole}
      />
      <ProjetTable
        projets={filtered}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onDoubleClick={(id) => {
          const projet = projets.find(p => p.id === id);
          if (projet) setProjetModal(projet);
        }}
      />

      {projetModal && (
        <ModalConstatsProjet
          projet={projetModal}
          onClose={() => setProjetModal(null)}
          onOuvrirConstat={(id) => {
            setProjetModal(null);
            onOuvrirConstat?.(id);
          }}
        />
      )}
    </div>
  );
}

export default ListeProjets;