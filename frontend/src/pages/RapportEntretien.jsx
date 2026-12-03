import { useState, useEffect, useCallback } from "react";
import { Plus, Trash2, FileText, Printer, Eye, EyeOff, Pencil, X, ChevronDown, ChevronUp } from "lucide-react";
import { projetService, rapportEntretienService } from "../services/api";
import { genererRapportEntretien } from "../utils/genererRapportEntretien";
import "../styles/RapportEntretien.css";

const EMPTY_FORM = {
  date_visite:    new Date().toISOString().slice(0, 10),
  heure:          "",
  objet:          "",
  avancement:     "",
  points_positifs: "",
  problemes:      "",
  prochaine_date: "",
  observations:   "",
  participants:   [{ nom: "", role: "" }],
  decisions:      [{ action: "", responsable: "", delai: "" }],
};

function fmt(d) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("fr-FR");
}

// ── Section accordéon ────────────────────────────────────────────────────────
function Section({ id, label, openSections, toggleSection, children }) {
  return (
    <div className="re-modal-section">
      <button className="re-modal-section-toggle" onClick={() => toggleSection(id)}>
        <span>{label}</span>
        {openSections[id] ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>
      {openSections[id] && <div className="re-modal-section-body">{children}</div>}
    </div>
  );
}

// ── Modal formulaire ──────────────────────────────────────────────────────────
function ModalRapport({ projets, rapport, onSave, onClose }) {
  const [projetId, setProjetId] = useState(rapport?.projet_id ? String(rapport.projet_id) : "");
  const [form, setForm] = useState(
    rapport
      ? {
          date_visite:    rapport.date_visite?.slice(0, 10) || EMPTY_FORM.date_visite,
          heure:          rapport.heure          || "",
          objet:          rapport.objet          || "",
          avancement:     rapport.avancement     || "",
          points_positifs: rapport.points_positifs || "",
          problemes:      rapport.problemes      || "",
          prochaine_date: rapport.prochaine_date?.slice(0, 10) || "",
          observations:   rapport.observations   || "",
          participants:   rapport.participants?.length ? rapport.participants : [{ nom: "", role: "" }],
          decisions:      rapport.decisions?.length    ? rapport.decisions    : [{ action: "", responsable: "", delai: "" }],
        }
      : EMPTY_FORM
  );
  const [saving, setSaving] = useState(false);
  const [openSections, setOpenSections] = useState({ infos: true, participants: false, avancement: false, decisions: false });

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const toggleSection = (k) => setOpenSections(s => ({ ...s, [k]: !s[k] }));

  const setParticipant = (i, k, v) => {
    const n = [...form.participants]; n[i] = { ...n[i], [k]: v };
    setForm(f => ({ ...f, participants: n }));
  };
  const setDecision = (i, k, v) => {
    const n = [...form.decisions]; n[i] = { ...n[i], [k]: v };
    setForm(f => ({ ...f, decisions: n }));
  };

  const handleSave = async () => {
    if (!projetId || !form.date_visite) return;
    setSaving(true);
    try {
      const payload = { ...form, projet_id: projetId };
      if (rapport?.id) await rapportEntretienService.modifier(rapport.id, payload);
      else await rapportEntretienService.creer(payload);
      onSave();
    } catch { setSaving(false); }
  };

  const handleGenerer = async () => {
    const projet = projets.find(p => String(p.id) === String(projetId));
    if (!projet) return;
    const html = genererRapportEntretien(projet, {
      date: form.date_visite, heure: form.heure, objet: form.objet,
      participants: form.participants, avancement: form.avancement,
      pointsPositifs: form.points_positifs, problemes: form.problemes,
      decisions: form.decisions, prochaineDate: form.prochaine_date,
      observations: form.observations,
    });
    const win = window.open("", "_blank");
    win.document.write(html);
    win.document.close();
    setTimeout(() => win.print(), 400);
  };

  return (
    <div className="re-overlay">
      <div className="re-modal">
        {/* Header modal */}
        <div className="re-modal-header">
          <div className="re-modal-header-left">
            <div className="re-modal-icon"><FileText size={16} /></div>
            <span className="re-modal-title">{rapport ? "Modifier le rapport" : "Nouveau rapport d'entretien"}</span>
          </div>
          <div className="re-modal-header-actions">
            <button className="re-btn-pdf" onClick={handleGenerer} disabled={!projetId}>
              <Printer size={13} /> PDF
            </button>
            <button className="re-modal-close" onClick={onClose}><X size={16} /></button>
          </div>
        </div>

        <div className="re-modal-body">
          {/* Projet */}
          <div className="re-modal-field">
            <label className="re-modal-label">Projet *</label>
            <select className="re-modal-select" value={projetId} onChange={e => setProjetId(e.target.value)}>
              <option value="">— Sélectionner —</option>
              {projets.map(p => <option key={p.id} value={p.id}>{p.nom}</option>)}
            </select>
          </div>

          {/* Section Infos visite */}
          <Section id="infos" label="Informations de la visite" openSections={openSections} toggleSection={toggleSection}>
            <div className="re-modal-row">
              <div className="re-modal-field">
                <label className="re-modal-label">Date *</label>
                <input className="re-modal-input" type="date" value={form.date_visite} onChange={e => set("date_visite", e.target.value)} />
              </div>
              <div className="re-modal-field" style={{ width: 110 }}>
                <label className="re-modal-label">Heure</label>
                <input className="re-modal-input" type="time" value={form.heure} onChange={e => set("heure", e.target.value)} />
              </div>
              <div className="re-modal-field re-modal-field--grow">
                <label className="re-modal-label">Objet</label>
                <input className="re-modal-input" placeholder="Visite hebdomadaire…" value={form.objet} onChange={e => set("objet", e.target.value)} />
              </div>
            </div>
          </Section>

          {/* Section Participants */}
          <Section id="participants" label={`Participants (${form.participants.filter(p => p.nom).length})`} openSections={openSections} toggleSection={toggleSection}>
            <table className="re-modal-table">
              <thead><tr><th>Nom / Prénom</th><th>Rôle / Organisme</th><th style={{ width: 32 }}></th></tr></thead>
              <tbody>
                {form.participants.map((p, i) => (
                  <tr key={i}>
                    <td><input className="re-modal-input re-modal-input--cell" placeholder="Nom Prénom" value={p.nom} onChange={e => setParticipant(i, "nom", e.target.value)} /></td>
                    <td><input className="re-modal-input re-modal-input--cell" placeholder="Maître d'œuvre…" value={p.role} onChange={e => setParticipant(i, "role", e.target.value)} /></td>
                    <td>
                      {form.participants.length > 1 &&
                        <button className="re-btn-del" onClick={() => setForm(f => ({ ...f, participants: f.participants.filter((_, j) => j !== i) }))}><Trash2 size={12} /></button>
                      }
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="re-btn-add-row" onClick={() => setForm(f => ({ ...f, participants: [...f.participants, { nom: "", role: "" }] }))}>
              <Plus size={12} /> Ajouter
            </button>
          </Section>

          {/* Section Avancement */}
          <Section id="avancement" label="Avancement & Points observés" openSections={openSections} toggleSection={toggleSection}>
            <div className="re-modal-field">
              <label className="re-modal-label">État d'avancement général</label>
              <textarea className="re-modal-textarea" rows={2} placeholder="Avancement global…" value={form.avancement} onChange={e => set("avancement", e.target.value)} />
            </div>
            <div className="re-modal-row re-modal-row--stretch">
              <div className="re-modal-field re-modal-field--grow">
                <label className="re-modal-label re-modal-label--green">✓ Points positifs</label>
                <textarea className="re-modal-textarea re-modal-textarea--green" rows={3} placeholder="Ce qui avance bien…" value={form.points_positifs} onChange={e => set("points_positifs", e.target.value)} />
              </div>
              <div className="re-modal-field re-modal-field--grow">
                <label className="re-modal-label re-modal-label--red">✕ Problèmes</label>
                <textarea className="re-modal-textarea re-modal-textarea--red" rows={3} placeholder="Ce qui pose problème…" value={form.problemes} onChange={e => set("problemes", e.target.value)} />
              </div>
            </div>
          </Section>

          {/* Section Décisions */}
          <Section id="decisions" label={`Décisions & Actions (${form.decisions.filter(d => d.action).length})`} openSections={openSections} toggleSection={toggleSection}>
            <table className="re-modal-table">
              <thead><tr><th>Action</th><th style={{ width: 140 }}>Responsable</th><th style={{ width: 110 }}>Délai</th><th style={{ width: 32 }}></th></tr></thead>
              <tbody>
                {form.decisions.map((d, i) => (
                  <tr key={i}>
                    <td><input className="re-modal-input re-modal-input--cell" placeholder="Action à mener…" value={d.action} onChange={e => setDecision(i, "action", e.target.value)} /></td>
                    <td><input className="re-modal-input re-modal-input--cell" placeholder="Responsable" value={d.responsable} onChange={e => setDecision(i, "responsable", e.target.value)} /></td>
                    <td><input className="re-modal-input re-modal-input--cell" type="date" value={d.delai} min={new Date().toISOString().split('T')[0]} onChange={e => setDecision(i, "delai", e.target.value)} /></td>
                    <td>
                      {form.decisions.length > 1 &&
                        <button className="re-btn-del" onClick={() => setForm(f => ({ ...f, decisions: f.decisions.filter((_, j) => j !== i) }))}><Trash2 size={12} /></button>
                      }
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="re-btn-add-row" onClick={() => setForm(f => ({ ...f, decisions: [...f.decisions, { action: "", responsable: "", delai: "" }] }))}>
              <Plus size={12} /> Ajouter
            </button>
            <div className="re-modal-row" style={{ marginTop: 10 }}>
              <div className="re-modal-field" style={{ width: 180 }}>
                <label className="re-modal-label">Prochaine réunion</label>
                <input className="re-modal-input" type="date" value={form.prochaine_date} min={new Date().toISOString().split('T')[0]} onChange={e => set("prochaine_date", e.target.value)} />
              </div>
              <div className="re-modal-field re-modal-field--grow">
                <label className="re-modal-label">Observations diverses</label>
                <textarea className="re-modal-textarea" rows={2} value={form.observations} onChange={e => set("observations", e.target.value)} />
              </div>
            </div>
          </Section>
        </div>

        {/* Footer */}
        <div className="re-modal-footer">
          <button className="re-btn-cancel" onClick={onClose}>Annuler</button>
          <button className="re-btn-save" onClick={handleSave} disabled={!projetId || !form.date_visite || saving}>
            {saving ? "Enregistrement…" : rapport ? "Enregistrer" : "Créer le rapport"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────
export default function RapportEntretien() {
  const [rapports,  setRapports]  = useState([]);
  const [projets,   setProjets]   = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [modal,     setModal]     = useState(null); // null | "new" | rapport
  const [search,    setSearch]    = useState("");
  const [filtreSuivi, setFiltreSuivi] = useState("");

  const charger = useCallback(async () => {
    try {
      const [r, p] = await Promise.all([
        rapportEntretienService.obtenirTous(),
        projetService.obtenirTous(),
      ]);
      setRapports(r.data || []);
      setProjets(p.data || []);
    } catch {}
    finally { setLoading(false); }
  }, []);

  useEffect(() => { charger(); }, [charger]);

  const handleToggleSuivi = async (rapport) => {
    try {
      await rapportEntretienService.toggleSuivi(rapport.id, !rapport.afficher_suivi);
      setRapports(prev => prev.map(r => r.id === rapport.id ? { ...r, afficher_suivi: !r.afficher_suivi } : r));
    } catch {}
  };

  const handleSupprimer = async (id) => {
    if (!window.confirm("Supprimer ce rapport ?")) return;
    try {
      await rapportEntretienService.supprimer(id);
      setRapports(prev => prev.filter(r => r.id !== id));
    } catch {}
  };

  const handleGenerer = (rapport) => {
    const projet = projets.find(p => p.id === rapport.projet_id);
    if (!projet) return;
    const html = genererRapportEntretien(projet, {
      date: rapport.date_visite, heure: rapport.heure, objet: rapport.objet,
      participants: rapport.participants || [], avancement: rapport.avancement,
      pointsPositifs: rapport.points_positifs, problemes: rapport.problemes,
      decisions: rapport.decisions || [], prochaineDate: rapport.prochaine_date,
      observations: rapport.observations,
    });
    const win = window.open("", "_blank");
    win.document.write(html);
    win.document.close();
    setTimeout(() => win.print(), 400);
  };

  const filtered = rapports.filter(r => {
    const q = search.toLowerCase();
    const matchSearch = !q || r.projet_nom?.toLowerCase().includes(q) || r.objet?.toLowerCase().includes(q);
    const matchSuivi  = filtreSuivi === "" ? true : filtreSuivi === "oui" ? r.afficher_suivi : !r.afficher_suivi;
    return matchSearch && matchSuivi;
  });

  if (loading) return <div className="re-page"><p style={{ padding: 20 }}>Chargement…</p></div>;

  return (
    <div className="re-page">
      {modal && (
        <ModalRapport
          projets={projets}
          rapport={modal === "new" ? null : modal}
          onSave={() => { setModal(null); charger(); }}
          onClose={() => setModal(null)}
        />
      )}

      {/* Header */}
      <div className="re-page-header">
        <div className="re-page-header-left">
          <div className="re-page-icon"><FileText size={18} /></div>
          <div>
            <div className="re-page-pretitle">Outils</div>
            <div className="re-page-title">Rapports d'entretien</div>
          </div>
        </div>
        <button className="re-btn-new" onClick={() => setModal("new")}>
          <Plus size={14} /> Nouveau rapport
        </button>
      </div>

      {/* Filtres */}
      <div className="re-filters">
        <input
          className="re-filter-input"
          placeholder="Rechercher projet, objet…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <select className="re-filter-select" value={filtreSuivi} onChange={e => setFiltreSuivi(e.target.value)}>
          <option value="">Tous</option>
          <option value="oui">Affiché dans suivi</option>
          <option value="non">Non affiché</option>
        </select>
        <span className="re-count">{filtered.length} rapport(s)</span>
      </div>

      {/* Tableau */}
      <div className="re-table-wrap">
        <table className="re-table">
          <thead>
            <tr>
              <th style={{ width: 100 }}>Date</th>
              <th>Projet</th>
              <th>Objet</th>
              <th style={{ width: 80 }}>Décisions</th>
              <th style={{ width: 90 }}>Suivi chantier</th>
              <th style={{ width: 110 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={6} className="re-no-data">Aucun rapport</td></tr>
            ) : filtered.map(r => (
              <tr key={r.id}>
                <td className="re-cell-date">{fmt(r.date_visite)}</td>
                <td className="re-cell-projet">{r.projet_nom || "—"}</td>
                <td className="re-cell-objet">{r.objet || <span className="re-muted">—</span>}</td>
                <td style={{ textAlign: "center" }}>
                  {r.decisions?.filter(d => d.action).length > 0
                    ? <span className="re-badge-decisions">{r.decisions.filter(d => d.action).length}</span>
                    : <span className="re-muted">—</span>
                  }
                </td>
                <td style={{ textAlign: "center" }}>
                  <button
                    className={`re-toggle-suivi${r.afficher_suivi ? " re-toggle-suivi--on" : ""}`}
                    onClick={() => handleToggleSuivi(r)}
                    title={r.afficher_suivi ? "Retirer du suivi chantier" : "Afficher dans suivi chantier"}
                  >
                    {r.afficher_suivi ? <Eye size={14} /> : <EyeOff size={14} />}
                    {r.afficher_suivi ? "Affiché" : "Masqué"}
                  </button>
                </td>
                <td>
                  <div className="re-actions">
                    <button className="re-action-btn" title="Générer PDF" onClick={() => handleGenerer(r)}>
                      <Printer size={13} />
                    </button>
                    <button className="re-action-btn" title="Modifier" onClick={() => setModal(r)}>
                      <Pencil size={13} />
                    </button>
                    <button className="re-action-btn re-action-btn--del" title="Supprimer" onClick={() => handleSupprimer(r.id)}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
