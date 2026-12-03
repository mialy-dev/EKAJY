import { useState, useEffect } from "react";
import { constatService, projetService } from "../services/api";
import "../styles/CreerConstat.css";

const LOTS = [
  "Carrelage",
  "Cloisons",
  "Couverture / Bardage",
  "Eau chaude solaire",
  "Electricité",
  "Etanchéité",
  "Gros oeuvre",
  "Menuiseries",
  "Peinture",
  "Plaquiste",
  "Plomberie",
  "TCE",
  "VRD",
];

const TITRES = [
  "PV d'autocontrôle",
  "PV de mise en eau",
  "PV fumigène",
  "PV de Réception",
  "Quitus Travaux",
  "Quitus GPA",
];

const NATURES = [
  "Réserve",
  "Observation",
  "Information",
];

const CODES_TITRE = {
  "PV d'autocontrôle":  "PVA",
  "PV de mise en eau":   "PVE",
  "PV fum igène":        "PVF",
  "PV fumigène":         "PVF",
  "Levée des réserves":  "LR",
  "PV de réception":     "PVR",
  "Réception":           "REC",
  "OPR":                 "OPR",
  "Quitus Travaux":      "QT",
  "Quitus GPA":          "QGPA",
};

function genererReference(projets, projetId, titreConstat, dateConstat) {
  if (!projetId || !titreConstat || !dateConstat) return "";
  const projet = projets.find(p => String(p.id) === String(projetId));
  if (!projet) return "";
  const initiales = projet.nom
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, "")
    .split(" ")
    .filter(Boolean)
    .map(w => w[0])
    .join("")
    .slice(0, 4);
  const code = CODES_TITRE[titreConstat] || "PV";
  const date = dateConstat.replace(/-/g, "");
  return `${initiales}-${code}-${date}`;
}

const TABS = ["Général","Options","Locaux des constats"];

export default function CreerConstat({ setActivePage, constatId }) {
  const [activeTab, setActiveTab] = useState("Général");
  const [projets, setProjets] = useState([]);
  const [plansProjet, setPlansProjet] = useState([]);
  const [lotsProjet, setLotsProjet] = useState([]);
  const [plansSelectionnes, setPlansSelectionnes] = useState([]);
  const [loading, setLoading] = useState(!!constatId);
  const [form, setForm] = useState({
    projet: "",
    referenceDoc: "",
    titreConstat: "",
    dateConstat: "",
    derniereMiseAJour: "",
    phaseControle: "Réception de supports",
    nature: "Réserve",
    lotParDefaut: "",
  });

  useEffect(() => {
    chargerProjets();
    if (constatId) chargerConstat();
  }, [constatId]);

  const chargerProjets = async () => {
    try {
      const result = await projetService.obtenirTous();
      setProjets(result.data || []);
    } catch (err) {
      console.error("Erreur chargement projets :", err);
    }
  };

  const chargerConstat = async () => {
    try {
      const result = await constatService.obtenirParId(constatId);
      const c = result.data;
      setForm({
        projet:            String(c.projet_id),
        referenceDoc:      c.reference_doc                    || "",
        titreConstat:      c.titre_constat                    || "",
        dateConstat:       c.date_constat?.slice(0, 10)       || "",
        derniereMiseAJour: c.derniere_mise_a_jour?.slice(0, 10) || "",
        phaseControle:     c.phase_controle                   || "Réception de supports",
        nature:            c.nature                           || "Réserve",
        lotParDefaut:      c.lot_par_defaut                   || "",
      });
      const plansResult = await projetService.obtenirParId(c.projet_id);
      setPlansProjet(plansResult.data?.plans || []);
      let lots = plansResult.data?.lots || [];
      if (typeof lots === 'string') {
        try { lots = JSON.parse(lots); } catch { lots = []; }
      }
      setLotsProjet(Array.isArray(lots) && lots.length > 0 ? lots : []);
      setPlansSelectionnes(c.plans?.map(p => p.id) || []);
    } catch (err) {
      console.error("Erreur chargement constat :", err);
      alert("Impossible de charger le constat à modifier");
    } finally {
      setLoading(false);
    }
  };

  const chargerPlans = async (projetId) => {
    try {
      const result = await projetService.obtenirParId(projetId);
      const plans = result.data?.plans || [];
      let lots = result.data?.lots || [];
      if (typeof lots === 'string') {
        try { lots = JSON.parse(lots); } catch { lots = []; }
      }
      setPlansProjet(plans);
      const lotsActifs = Array.isArray(lots) && lots.length > 0 ? lots : [];
      setLotsProjet(lotsActifs);
      const defaut = lotsActifs.includes('Gros oeuvre') ? 'Gros oeuvre' : lotsActifs[0] || 'Gros oeuvre';
      setForm(prev => ({ ...prev, lotParDefaut: defaut }));
    } catch (error) {
      console.error("Erreur lors du chargement des plans :", error);
      setPlansProjet([]);
      setLotsProjet(LOTS);
    }
  };

  
const handleChange = (e) => {
  const { name, value } = e.target;

  const newForm = { ...form, [name]: value };

  // Recalcul automatique de la référence
  newForm.referenceDoc = genererReference(
    projets,
    name === "projet"       ? value : form.projet,
    name === "titreConstat" ? value : form.titreConstat,
    name === "dateConstat"  ? value : form.dateConstat,
  );

  setForm(newForm);

  if (name === "projet" && value) {
    chargerPlans(parseInt(value));
    setPlansSelectionnes([]);
  }
};
  const togglePlan = (planId) => {
    setPlansSelectionnes(prev => {
      if (prev.includes(planId)) {
        return prev.filter(id => id !== planId);
      } else {
        return [...prev, planId];
      }
    });
  };

  // Trier les plans par type (1.0, 1.1, 2.0, etc.)
  const plansTries = [...plansProjet].sort((a, b) => {
    if (!a.type && !b.type) return 0;
    if (!a.type) return 1;
    if (!b.type) return -1;
    return parseFloat(a.type) - parseFloat(b.type);
  });

  const handleSave = async () => {
    try {
      const champsManquants = [];
      if (!form.projet) champsManquants.push("projet");
      if (!form.titreConstat) champsManquants.push("titreConstat");
      if (!form.dateConstat) champsManquants.push("dateConstat");
      if (!form.phaseControle) champsManquants.push("phaseControle");
      if (!form.nature) champsManquants.push("nature");
      if (!form.lotParDefaut) champsManquants.push("lotParDefaut");

      if (champsManquants.length > 0) {
        alert(`Veuillez remplir tous les champs obligatoires.\n\nChamps manquants : ${champsManquants.join(", ")}`);
        return;
      }
      if (plansSelectionnes.length === 0) {
        alert("Veuillez sélectionner au moins un plan dans l'onglet 'Locaux des constats'");
        return;
      }

      const dataToSend = { ...form, plansSelectionnesIds: plansSelectionnes };

      if (constatId) {
        await constatService.mettreAJour(constatId, dataToSend);
        alert("Constat modifié avec succès");
      } else {
        await constatService.creer(dataToSend);
        alert("Constat créé avec succès");
      }
      setActivePage("constats");
    } catch (error) {
      console.error("Erreur sauvegarde constat :", error);
      alert(error.response?.data?.message || "Erreur lors de la sauvegarde du constat");
    }
  };
  
  const handleCancel = () => {
    setActivePage("constats");
  };

  if (loading) return <div className="constat-container"><p style={{ padding: 20 }}>Chargement…</p></div>;

  return (
    <div className="constat-container">
      <div className="constat-tabs">
        {TABS.map((tab) => (
          <button
            key={tab}
            className={`constat-tab ${activeTab === tab ? "active" : ""}`}
            onClick={() => setActiveTab(tab)}
            type="button"
          >
            {tab}
          </button>
        ))}
      </div>

      {activeTab === "Général" && (
        <div className="constat-body">
          <div className="constat-card">
            <span className="constat-status-badge">Statut : Prêt</span>

            <div className="constat-field">
              <label className="constat-label">Projet *</label>
              <select className="constat-select highlighted" name="projet" value={form.projet} onChange={handleChange} required>
                <option value="">Sélectionner un projet</option>
                {projets.map((p) => (
                  <option key={p.id} value={p.id}>{p.nom}</option>
                ))}
              </select>
            </div>

            <div className="constat-field">
              <label className="constat-label">Référence doc.</label>
              <div className="constat-ref-auto">
                {form.referenceDoc || <span className="constat-ref-placeholder">Générée automatiquement</span>}
              </div>
            </div>

            <div className="constat-field">
              <label className="constat-label">Titre du constat *</label>
              <select className="constat-select highlighted" name="titreConstat" value={form.titreConstat} onChange={handleChange} required>
                <option value="">Sélectionner</option>
                {/* {TITRES.map((t) => (
                  <option key={t}>{t}</option>
                ))} */}
                {TITRES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>

            <div className="constat-field">
              <label className="constat-label">Date du constat *</label>
              <input className="constat-input highlighted" type="date" name="dateConstat" value={form.dateConstat} onChange={handleChange}  required />
              <span className="constat-date-range">au</span>
              <input className="constat-input" type="date" style={{width: '170px'}}  />
            </div>

            <div className="constat-field">
              <label className="constat-label">Dernière mise à jour </label>
              <input className="constat-input" type="date" name="derniereMiseAJour" value={form.derniereMiseAJour} onChange={handleChange} />
            </div>

            <div className="constat-field">
              <label className="constat-label">Phase contrôle *</label>
              <select className="constat-select highlighted" name="phaseControle" value={form.phaseControle} onChange={handleChange} required>
                <option value="Réception de supports">Réception de supports</option>
              </select>
            </div>
            <div className="constat-field">
              <label className="constat-label">Nature *</label>
              <select className="constat-select highlighted" name="nature" value={form.nature} onChange={handleChange} required>
                {NATURES.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </div>

            <div className="constat-field">
              <label className="constat-label">Lot par défaut *</label>
              <select className="constat-select highlighted" name="lotParDefaut" value={form.lotParDefaut} onChange={handleChange} required>
                <option value="">Sélectionner</option>
                {lotsProjet.length > 0 ? (
                  <>
                    <optgroup label="Lots du projet">
                      {lotsProjet.map((l) => (
                        <option key={l}>{l}</option>
                      ))}
                    </optgroup>
                    <optgroup label="Tous les lots">
                      {LOTS.filter(l => !lotsProjet.includes(l)).map((l) => (
                        <option key={l}>{l}</option>
                      ))}
                    </optgroup>
                  </>
                ) : (
                  LOTS.map((l) => <option key={l}>{l}</option>)
                )}
              </select>
            </div>

            <button className="constat-btn-archive" type="button">Constat archivé *</button>

            <div>
              <button className="constat-btn-import" type="button">
                <span style={{color: '#16a34a', fontSize: '18px', fontWeight: 'bold'}}>+</span>
                Charger des listes de contrôles types sur les locaux
              </button>
            </div>

            <p className="constat-note">
              * un constat archivé sera conservé mais n'apparaîtra plus dans les différentes listes
            </p>

            <div className="constat-actions-inline">
              <button className="constat-btn-cancel" onClick={handleCancel} type="button">Annuler</button>
              <button className="constat-btn-save" onClick={handleSave} type="button">Valider</button>
            </div>
          </div>
        </div>
      )}

      {activeTab === "Locaux des constats" && (
        <div className="constat-body">
          {!form.projet ? (
            <p className="constat-placeholder">Veuillez d'abord sélectionner un projet dans l'onglet Général</p>
          ) : plansProjet.length === 0 ? (
            <p className="constat-placeholder">Aucun plan importé pour ce projet</p>
          ) : (
            <div className="constat-card" style={{ maxWidth: "none" }}>
              <h4 className="constat-title">Sélectionnez les plans pour ce constat *</h4>
              <p style={{ marginBottom: '16px', color: '#8a93a3', fontSize: '12.5px' }}>Cochez les plans que vous souhaitez inclure dans ce constat</p>
              <div className="plans-table-container">
                <table className="plans-table">
                  <thead>
                    <tr>
                      <th>✓</th>
                      <th>Type</th>
                      <th>Bâtiment</th>
                      <th>Niveau</th>
                      <th>Désignation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plansTries.map((plan) => (
                      <tr 
                        key={plan.id} 
                        className={plansSelectionnes.includes(plan.id) ? 'selected' : ''}
                        onClick={() => togglePlan(plan.id)}
                      >
                        <td>
                          <input 
                            type="checkbox" 
                            checked={plansSelectionnes.includes(plan.id)}
                            onChange={() => {}} 
                          />
                        </td>
                        <td>{plan.type || '-'}</td>
                        <td>{plan.batiment || '-'}</td>
                        <td>{plan.niveau || '-'}</td>
                        <td>{plan.designation || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {plansSelectionnes.length > 0 && (
                <p style={{ marginTop: '16px', color: '#16a34a', fontWeight: 'bold', fontSize: '12.5px' }}>
                  {plansSelectionnes.length} plan{plansSelectionnes.length > 1 ? 's' : ''} sélectionné{plansSelectionnes.length > 1 ? 's' : ''}
                </p>
              )}
              <div className="constat-actions-inline">
                <button className="constat-btn-cancel" onClick={handleCancel} type="button">Annuler</button>
                <button className="constat-btn-save" onClick={handleSave} type="button">Valider</button>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab !== "Général" && activeTab !== "Locaux des constats" && (
        <div className="constat-body">
          <p className="constat-placeholder">Section « {activeTab} » - à implémenter</p>
          <div className="constat-actions-inline">
            <button className="constat-btn-cancel" onClick={handleCancel} type="button">Annuler</button>
            <button className="constat-btn-save" onClick={handleSave} type="button">Valider</button>
          </div>
        </div>
      )}
    </div>
  );
}