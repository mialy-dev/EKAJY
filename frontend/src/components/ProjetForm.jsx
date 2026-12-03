import { useState, useEffect, useRef, useCallback } from "react";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.mjs?url";
import { useProjetForm, normalisePlans } from "../hooks/useProjetForm";
import { usePdfCrop } from "../hooks/usePdfCrop";
import { sauvegarderFichier } from "../utils/localSave";
import { constatService } from "../services/api";
import ProjetFormGeneral from "./ProjetFormGeneral";
import ProjetFormPlans from "./ProjetFormPlans";
import "../styles/ProjetForm.css";

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const GENERAL_TAB  = "Général";
const PLANS_TAB    = "Locaux et plans";
const CONSTATS_TAB = "Constats";
const LOTS_TAB     = "Lots";
const TABS = [GENERAL_TAB, "Image page de garde", PLANS_TAB, "Docs", LOTS_TAB, CONSTATS_TAB];

const LOTS_DEFAUT = [
  'Carrelage', 'Cloisons', 'Couverture/Bardage', 'Eau chaude solaire',
  'Electricité', 'Etanchéité', 'Gros oeuvre', 'Menuiseries',
  'Peinture', 'Plaquiste', 'Plomberie', 'TCE', 'VRD',
];

function LotsTab({ lots, onChange }) {
  const selected = lots[0] || '';
  return (
    <div className="lots-section">
      <div className="lots-card">
        <h4 className="lots-title">Lot concerné par le projet</h4>
        <div className="lots-grid">
          {LOTS_DEFAUT.map(lot => (
            <button
              key={lot}
              type="button"
              className={`lot-chip ${selected === lot ? 'selected' : ''}`}
              onClick={() => onChange([lot])}
            >
              {selected === lot && <span className="lot-chip-check">✓</span>}
              {lot}
            </button>
          ))}
        </div>
        {selected && (
          <p className="lots-hint">Lot sélectionné : <strong>{selected}</strong></p>
        )}
      </div>
    </div>
  );
}

const STATUT_COLORS = {
  "Prêt":    { bg: "#dcfce7", color: "#166534" },
  "archive": { bg: "#f3f4f6", color: "#6b7280" },
};

function ConstatsProjet({ projetId, onOuvrirConstat, onCreerConstat }) {
  const [result, setResult] = useState({ id: null, data: [] });
  const loading = Boolean(projetId) && result.id !== projetId;

  useEffect(() => {
    if (!projetId) return;
    let cancelled = false;
    constatService.obtenirParProjet(projetId)
      .then(res => { if (!cancelled) setResult({ id: projetId, data: res.success ? res.data : [] }); })
      .catch(() => { if (!cancelled) setResult({ id: projetId, data: [] }); });
    return () => { cancelled = true; };
  }, [projetId]);

  const constatsAffiches = (projetId && result.id === projetId) ? result.data : [];

  const actifs   = constatsAffiches.filter(c => c.statut !== 'archive');
  const archives = constatsAffiches.filter(c => c.statut === 'archive');

  const renderListe = (liste) => liste.map(c => {
    const style = STATUT_COLORS[c.statut] || { bg: "#f0f4ff", color: "#1e40af" };
    return (
      <tr key={c.id}>
        <td>{c.reference_doc}</td>
        <td style={{ fontWeight: 600 }}>{c.titre_constat}</td>
        <td>{c.phase_controle}</td>
        <td>{c.nature}</td>
        <td>{c.lot_par_defaut}</td>
        <td>{c.date_constat ? new Date(c.date_constat).toLocaleDateString('fr-FR') : '—'}</td>
        <td style={{ textAlign: 'center' }}>
          <span style={{ ...style, padding: '2px 8px', borderRadius: 10, fontSize: 11, fontWeight: 600 }}>
            {c.statut === 'archive' ? 'Archivé' : 'Actif'}
          </span>
        </td>
        <td style={{ textAlign: 'center' }}>
          <button
            className="btn-import"
            style={{ padding: '3px 12px', fontSize: 11 }}
            onClick={() => onOuvrirConstat?.(c.id)}
          >
            Ouvrir
          </button>
        </td>
      </tr>
    );
  });

  if (!projetId) return (
    <div className="tab-placeholder">Enregistrez d'abord le projet pour gérer ses constats.</div>
  );

  return (
    <div style={{ padding: '20px 24px', flex: 1, overflow: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <span style={{ fontWeight: 700, fontSize: 14, color: '#1e2a3a' }}>
          {loading ? 'Chargement…' : `${constatsAffiches.length} constat${constatsAffiches.length !== 1 ? 's' : ''}`}
        </span>
        <button className="btn-col-save" style={{ padding: '6px 16px', fontSize: 12 }} onClick={onCreerConstat}>
          + Nouveau constat
        </button>
      </div>

      {!loading && constatsAffiches.length === 0 && (
        <p style={{ color: '#9aa3b1', fontStyle: 'italic', fontSize: 13 }}>Aucun constat pour ce projet.</p>
      )}

      {!loading && constatsAffiches.length > 0 && (
        <div style={{ border: '1px solid #e6e9ef', borderRadius: 8, overflow: 'hidden', background: '#fff' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ background: '#f8f9fb' }}>
                {['Référence', 'Titre', 'Phase', 'Nature', 'Lot', 'Date', 'Statut', ''].map(h => (
                  <th key={h} style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 700, fontSize: 11, color: '#4b5563', borderBottom: '1px solid #e6e9ef', whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {renderListe(actifs)}
              {archives.length > 0 && (
                <>
                  <tr><td colSpan={8} style={{ padding: '6px 10px', fontSize: 11, color: '#9aa3b1', background: '#f8f9fb', fontStyle: 'italic' }}>Archivés</td></tr>
                  {renderListe(archives)}
                </>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// Génère deux rendus depuis une page PDF :
// - fullPageImage : PNG haute résolution (max 1800px) stocké en BDD, affiché dans la modal
// - thumbnail     : JPEG basse résolution (max 300px) pour la miniature dans la liste
async function renderPageToDataURL(pdf, pageNumber) {
  const page         = await pdf.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });

  // Rendu haute qualité — on plafonne à 1800px de large, scale max 3
  const scaleHQ  = Math.min(1800 / baseViewport.width, 3);
  const vpHQ     = page.getViewport({ scale: scaleHQ });
  const canvasHQ = document.createElement("canvas");
  canvasHQ.width  = Math.round(vpHQ.width);
  canvasHQ.height = Math.round(vpHQ.height);
  await page.render({ canvasContext: canvasHQ.getContext("2d"), viewport: vpHQ }).promise;
  const dataURL = canvasHQ.toDataURL("image/png");

  // Miniature légère pour la liste (réduite depuis le canvas HQ déjà rendu)
  const thumbW      = Math.round(Math.min(300, canvasHQ.width));
  const thumbH      = Math.round(canvasHQ.height * (thumbW / canvasHQ.width));
  const canvasThumb = document.createElement("canvas");
  canvasThumb.width  = thumbW;
  canvasThumb.height = thumbH;
  canvasThumb.getContext("2d").drawImage(canvasHQ, 0, 0, thumbW, thumbH);
  const thumbnail = canvasThumb.toDataURL("image/jpeg", 0.75);

  return {
    dataURL,
    thumbnail,
    renderScale: scaleHQ,
    pdfWidthPt:  baseViewport.width,
    pdfHeightPt: baseViewport.height,
  };
}

function ProjetForm({ initial = {}, onSave, onCancel, onRegisterSave, onFormChange, projetId, onOuvrirConstat, onCreerConstat, isSubmitting = false }) {
  const [activeTab,    setActiveTab]    = useState(GENERAL_TAB);
  const [isStatusOpen] = useState(true);
  const [savedMsg,     setSavedMsg]     = useState('');
  // const [intervenantsValides, setIntervenantsValides] = useState(true);
  const [queryIntervenants,   setQueryIntervenants]   = useState({});
  const fileHandleRef = useRef(null);

  const formState = useProjetForm(initial);
  const {
    form, intervenants, plans, setPlans,
    pdfDocument, setPdfDocument,
    selectedPlanId, setSelectedPlanId,
    isPreviewOpen, setIsPreviewOpen,
    isImportingPlans, setIsImportingPlans,
    importProgress, setImportProgress,
    handleChange, handleIntervenantCountChange,
    handleIntervenantChange, handlePlanChange, openPlanPreview,
    duplicatePlan, deletePlan, mergePlans,
  } = formState;

  const [lots,          setLots]          = useState(() => initial.lots || []);
  const [echelleGlobale, setEchelleGlobale] = useState(() => initial.echelleGlobale || '');

  const selectedPlan = plans.find((p) => p.id === selectedPlanId);
  const cropState = usePdfCrop({ selectedPlanId, isPreviewOpen, pdfDocument, selectedPlan, setPlans });

  const handlePlansImport = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setIsImportingPlans(true);
    try {
      const data        = await file.arrayBuffer();
      const pdf         = await getDocument({ data }).promise;
      const designation = file.name.replace(/\.pdf$/i, "");
      setImportProgress({ current: 0, total: pdf.numPages });

      const importedPlans = [];
      const BATCH = 3;
      for (let i = 0; i < pdf.numPages; i += BATCH) {
        const batch = [];
        for (let j = i; j < Math.min(i + BATCH, pdf.numPages); j++) {
          batch.push(
            renderPageToDataURL(pdf, j + 1).then(({ dataURL, thumbnail, renderScale, pdfWidthPt, pdfHeightPt }) => ({ index: j, pageNumber: j + 1, fullPageImage: dataURL, thumbnail, renderScale, pdfWidthPt, pdfHeightPt }))
          );
        }
        const results = await Promise.all(batch);
        results.forEach(({ index, pageNumber, fullPageImage, thumbnail, renderScale, pdfWidthPt, pdfHeightPt }) => {
          importedPlans[index] = {
            id: `${file.name}-${pageNumber}`, pageNumber,
            type: "", originalDesignation: designation,
            designation: "", batiment: "", niveau: "",
            planSituation: "", crop: null, croppedImage: null,
            fullPageImage, thumbnail,
            renderScale, pdfWidthPt, pdfHeightPt,
          };
        });
        setImportProgress({ current: Math.min(i + BATCH, pdf.numPages), total: pdf.numPages });
      }
      setPdfDocument(pdf);
      setPlans(importedPlans);
      setSelectedPlanId(importedPlans[0]?.id || "");
    } catch (error) {
      console.error("Impossible d'importer le plan PDF :", error);
    } finally {
      setIsImportingPlans(false);
      setImportProgress({ current: 0, total: 0 });
      event.target.value = "";
    }
  };

  const hasInvalidIntervenant = intervenants.some((it, i) => !it.email && (queryIntervenants[i] || '').trim().length > 0);
  const canSave = form.nom.trim().length > 0 && plans.length > 0 && !hasInvalidIntervenant;

  const handleSave = () => {
    if (!onSave || !canSave || isSubmitting) return;
    onSave({ ...form, lots, echelleGlobale, intervenants, plans: normalisePlans(plans) });
  };

  // Enregistrement sur le disque (Ctrl+S ou bouton)
  const handleEnregistrerLocal = useCallback(async () => {
    const data = { ...form, echelleGlobale, intervenants, plans: normalisePlans(plans) };
    const result = await sauvegarderFichier(data, fileHandleRef.current);
    if (result?.aborted) return;
    if (result?.ok) {
      if (result.fileHandle) fileHandleRef.current = result.fileHandle;
      setSavedMsg('✔ Fichier enregistré');
    } else {
      setSavedMsg('✖ Erreur enregistrement');
    }
    setTimeout(() => setSavedMsg(''), 2500);
  }, [form, intervenants, plans]);

  // Notifie le parent des données courantes à chaque changement
  useEffect(() => {
    onFormChange?.({ ...form, lots, echelleGlobale, intervenants, plans: normalisePlans(plans) });
  }, [form, lots, echelleGlobale, intervenants, plans, onFormChange]);

  // Ctrl+S → enregistrer sur disque
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        handleEnregistrerLocal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleEnregistrerLocal]);

  // Expose le callback au parent pour le FileMenu
  useEffect(() => {
    onRegisterSave?.(handleEnregistrerLocal);
  }, [handleEnregistrerLocal, onRegisterSave]);

  return (
    <div className="projet-form">
      <div className="form-tabs">
        {TABS.map((tab) => (
          <button
            key={tab}
            className={`form-tab ${activeTab === tab ? "active" : ""}`}
            onClick={() => setActiveTab(tab)}
            type="button"
          >
            {tab}
          </button>
        ))}
      </div>

      {activeTab === GENERAL_TAB && (
        <ProjetFormGeneral
          form={form}
          intervenants={intervenants}
          isStatusOpen={isStatusOpen}
          onChange={handleChange}
          onIntervenantCountChange={handleIntervenantCountChange}
          onIntervenantChange={handleIntervenantChange}
          onCancel={onCancel}
          onSave={handleSave}
          canSave={canSave && !isSubmitting}
          query={queryIntervenants}
          onQueryChange={setQueryIntervenants}
        />
      )}

      {activeTab === PLANS_TAB && (
        <ProjetFormPlans
          plans={plans}
          selectedPlanId={selectedPlanId}
          isPreviewOpen={isPreviewOpen}
          isImportingPlans={isImportingPlans}
          importProgress={importProgress}
          onImport={handlePlansImport}
          onPlanChange={handlePlanChange}
          onOpenPreview={openPlanPreview}
          onClosePreview={() => setIsPreviewOpen(false)}
          onDuplicate={duplicatePlan}
          onDelete={deletePlan}
          onMerge={mergePlans}
          echelleGlobale={echelleGlobale}
          onEchelleGlobaleChange={setEchelleGlobale}
          crop={cropState}
        />
      )}

      {activeTab === CONSTATS_TAB && (
        <ConstatsProjet
          projetId={projetId}
          onOuvrirConstat={onOuvrirConstat}
          onCreerConstat={onCreerConstat}
        />
      )}

      {activeTab === LOTS_TAB && (
        <LotsTab lots={lots} onChange={setLots} />
      )}

      {activeTab !== GENERAL_TAB && activeTab !== PLANS_TAB && activeTab !== CONSTATS_TAB && activeTab !== LOTS_TAB && (
        <div className="tab-placeholder">
          <p>Section « {activeTab} » - à implémenter</p>
        </div>
      )}

      {activeTab !== GENERAL_TAB && (
        <div className="form-actions">
          {savedMsg && <span className="form-saved-msg">{savedMsg}</span>}
          <button className="btn-save" onClick={handleSave} type="button" title={!canSave ? (!form.nom.trim() ? 'Nom du projet requis' : plans.length === 0 ? 'Importez au moins un plan' : 'Intervenants invalides') : isSubmitting ? 'Envoi en cours…' : 'Valider'} disabled={!canSave || isSubmitting} style={(!canSave || isSubmitting) ? { opacity: 0.5, cursor: 'not-allowed' } : {}}>✔</button>
          <button className="btn-cancel" onClick={onCancel}   type="button" title="Annuler">✕</button>
        </div>
      )}
    </div>
  );
}

export default ProjetForm;