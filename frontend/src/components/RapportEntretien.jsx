import { useState, useEffect } from "react";
import { Plus, Trash2, X, FileText } from "lucide-react";
import { projetService } from "../services/api";
import { genererRapportEntretien } from "../utils/genererRapportEntretien";

const EMPTY_FORM = {
  date:           new Date().toISOString().slice(0, 10),
  heure:          "",
  objet:          "",
  avancement:     "",
  pointsPositifs: "",
  problemes:      "",
  prochaineDate:  "",
  observations:   "",
  participants:   [{ nom: "", role: "" }],
  decisions:      [{ action: "", responsable: "", delai: "" }],
};

export default function RapportEntretien({ onClose }) {
  const [projets,    setProjets]    = useState([]);
  const [projetId,   setProjetId]   = useState("");
  const [projet,     setProjet]     = useState(null);
  const [form,       setForm]       = useState(EMPTY_FORM);
  const [loading,    setLoading]    = useState(true);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    projetService.obtenirTous()
      .then(r => setProjets(r.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleProjetChange = async (id) => {
    setProjetId(id);
    if (!id) { setProjet(null); return; }
    try {
      const r = await projetService.obtenirParId(id);
      setProjet(r.data);
    } catch { setProjet(null); }
  };

  const set = (field, value) => setForm(f => ({ ...f, [field]: value }));

  const setParticipant = (i, field, value) => {
    const next = [...form.participants];
    next[i] = { ...next[i], [field]: value };
    setForm(f => ({ ...f, participants: next }));
  };

  const setDecision = (i, field, value) => {
    const next = [...form.decisions];
    next[i] = { ...next[i], [field]: value };
    setForm(f => ({ ...f, decisions: next }));
  };

  const generer = () => {
    if (!projet) return;
    setGenerating(true);
    try {
      const html = genererRapportEntretien(projet, form);
      const win  = window.open("", "_blank");
      win.document.write(html);
      win.document.close();
      setTimeout(() => { win.print(); setGenerating(false); }, 400);
    } catch { setGenerating(false); }
  };

  return (
    <div style={styles.overlay} onClick={onClose}>
      <div style={styles.modal} onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div style={styles.header}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <FileText size={16} color="#1b2644" />
            <span style={styles.headerTitle}>Rapport d'entretien de chantier</span>
          </div>
          <button style={styles.closeBtn} onClick={onClose}><X size={16} /></button>
        </div>

        <div style={styles.body}>

          {/* Sélection projet */}
          <div style={styles.section}>
            <label style={styles.label}>Projet *</label>
            <select
              style={styles.select}
              value={projetId}
              onChange={e => handleProjetChange(e.target.value)}
              disabled={loading}
            >
              <option value="">{loading ? "Chargement des projets…" : "— Sélectionner un projet —"}</option>
              {projets.map(p => <option key={p.id} value={p.id}>{p.nom}</option>)}
            </select>
          </div>

          {projet && (
            <div style={styles.projetInfo}>
              {projet.adresse && <span>{projet.adresse}</span>}
              {projet.phase   && <span style={{ color: "#6b7280" }}> · {projet.phase}</span>}
            </div>
          )}

          {/* Infos visite */}
          <div style={styles.row}>
            <div style={{ flex: 1 }}>
              <label style={styles.label}>Date de la visite *</label>
              <input style={styles.input} type="date" value={form.date} onChange={e => set("date", e.target.value)} />
            </div>
            <div style={{ width: 120 }}>
              <label style={styles.label}>Heure</label>
              <input style={styles.input} type="time" value={form.heure} onChange={e => set("heure", e.target.value)} />
            </div>
          </div>

          <div style={styles.section}>
            <label style={styles.label}>Objet de la réunion / visite</label>
            <input style={styles.input} placeholder="Ex : Visite de chantier hebdomadaire" value={form.objet} onChange={e => set("objet", e.target.value)} />
          </div>

          {/* Participants */}
          <div style={styles.section}>
            <div style={styles.sectionHeader}>
              <span style={styles.sectionTitle}>Participants</span>
              <button style={styles.addBtn} onClick={() => setForm(f => ({ ...f, participants: [...f.participants, { nom: "", role: "" }] }))}>
                <Plus size={12} /> Ajouter
              </button>
            </div>
            {form.participants.map((p, i) => (
              <div key={i} style={styles.row}>
                <input style={{ ...styles.input, flex: 1 }} placeholder="Nom / Prénom" value={p.nom} onChange={e => setParticipant(i, "nom", e.target.value)} />
                <input style={{ ...styles.input, flex: 1 }} placeholder="Rôle / Organisme" value={p.role} onChange={e => setParticipant(i, "role", e.target.value)} />
                {form.participants.length > 1 && (
                  <button style={styles.delBtn} onClick={() => setForm(f => ({ ...f, participants: f.participants.filter((_, j) => j !== i) }))}>
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Avancement */}
          <div style={styles.section}>
            <label style={styles.label}>État d'avancement général</label>
            <textarea style={styles.textarea} rows={2} placeholder="Décrivez l'avancement global du chantier…" value={form.avancement} onChange={e => set("avancement", e.target.value)} />
          </div>

          {/* Points observés */}
          <div style={styles.row}>
            <div style={{ flex: 1 }}>
              <label style={styles.label}>Points positifs</label>
              <textarea style={styles.textarea} rows={3} placeholder="Ce qui va bien…" value={form.pointsPositifs} onChange={e => set("pointsPositifs", e.target.value)} />
            </div>
            <div style={{ flex: 1 }}>
              <label style={styles.label}>Problèmes / Points négatifs</label>
              <textarea style={styles.textarea} rows={3} placeholder="Ce qui pose problème…" value={form.problemes} onChange={e => set("problemes", e.target.value)} />
            </div>
          </div>

          {/* Décisions */}
          <div style={styles.section}>
            <div style={styles.sectionHeader}>
              <span style={styles.sectionTitle}>Décisions et actions</span>
              <button style={styles.addBtn} onClick={() => setForm(f => ({ ...f, decisions: [...f.decisions, { action: "", responsable: "", delai: "" }] }))}>
                <Plus size={12} /> Ajouter
              </button>
            </div>
            {form.decisions.map((d, i) => (
              <div key={i} style={styles.row}>
                <input style={{ ...styles.input, flex: 2 }} placeholder="Action à mener" value={d.action} onChange={e => setDecision(i, "action", e.target.value)} />
                <input style={{ ...styles.input, flex: 1 }} placeholder="Responsable" value={d.responsable} onChange={e => setDecision(i, "responsable", e.target.value)} />
                <input style={{ ...styles.input, width: 110 }} type="date" value={d.delai} onChange={e => setDecision(i, "delai", e.target.value)} />
                {form.decisions.length > 1 && (
                  <button style={styles.delBtn} onClick={() => setForm(f => ({ ...f, decisions: f.decisions.filter((_, j) => j !== i) }))}>
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Prochaine réunion + observations */}
          <div style={styles.row}>
            <div style={{ width: 180 }}>
              <label style={styles.label}>Prochaine réunion</label>
              <input style={styles.input} type="date" value={form.prochaineDate} onChange={e => set("prochaineDate", e.target.value)} />
            </div>
            <div style={{ flex: 1 }}>
              <label style={styles.label}>Observations diverses</label>
              <textarea style={styles.textarea} rows={2} value={form.observations} onChange={e => set("observations", e.target.value)} />
            </div>
          </div>

        </div>

        {/* Footer */}
        <div style={styles.footer}>
          <button style={styles.cancelBtn} onClick={onClose}>Annuler</button>
          <button
            style={{ ...styles.generateBtn, opacity: (!projet || generating) ? 0.6 : 1 }}
            disabled={!projet || generating}
            onClick={generer}
          >
            <FileText size={14} />
            {generating ? "Génération…" : "Générer le PDF"}
          </button>
        </div>

      </div>
    </div>
  );
}

const styles = {
  overlay:       { position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" },
  modal:         { background: "#fff", borderRadius: 12, width: "min(780px, 96vw)", maxHeight: "90vh", display: "flex", flexDirection: "column", boxShadow: "0 20px 60px rgba(0,0,0,0.2)" },
  header:        { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 20px", borderBottom: "1px solid #e5e7eb", flexShrink: 0 },
  headerTitle:   { fontSize: 14, fontWeight: 700, color: "#111827" },
  closeBtn:      { background: "none", border: "none", cursor: "pointer", color: "#6b7280", display: "flex", alignItems: "center" },
  body:          { overflowY: "auto", padding: "16px 20px", display: "flex", flexDirection: "column", gap: 14 },
  footer:        { display: "flex", justifyContent: "flex-end", gap: 10, padding: "12px 20px", borderTop: "1px solid #e5e7eb", flexShrink: 0 },
  section:       { display: "flex", flexDirection: "column", gap: 6 },
  sectionHeader: { display: "flex", alignItems: "center", justifyContent: "space-between" },
  sectionTitle:  { fontSize: 12, fontWeight: 700, color: "#374151", textTransform: "uppercase", letterSpacing: "0.04em" },
  row:           { display: "flex", gap: 10, alignItems: "flex-start" },
  label:         { fontSize: 11, fontWeight: 600, color: "#6b7280", marginBottom: 2 },
  input:         { width: "100%", padding: "6px 10px", border: "1px solid #d1d5db", borderRadius: 6, fontSize: 12, outline: "none", fontFamily: "inherit" },
  select:        { width: "100%", padding: "6px 10px", border: "1px solid #d1d5db", borderRadius: 6, fontSize: 12, outline: "none", fontFamily: "inherit" },
  textarea:      { width: "100%", padding: "6px 10px", border: "1px solid #d1d5db", borderRadius: 6, fontSize: 12, outline: "none", fontFamily: "inherit", resize: "vertical" },
  projetInfo:    { fontSize: 11, color: "#6b7280", background: "#f9fafb", padding: "6px 10px", borderRadius: 6, border: "1px solid #e5e7eb" },
  addBtn:        { display: "flex", alignItems: "center", gap: 4, background: "none", border: "1px solid #d1d5db", borderRadius: 5, padding: "3px 8px", fontSize: 11, cursor: "pointer", color: "#374151" },
  delBtn:        { background: "none", border: "none", cursor: "pointer", color: "#dc2626", padding: "6px 4px", flexShrink: 0 },
  cancelBtn:     { padding: "7px 16px", border: "1px solid #d1d5db", borderRadius: 6, background: "#fff", fontSize: 12, cursor: "pointer" },
  generateBtn:   { display: "flex", alignItems: "center", gap: 6, padding: "7px 18px", background: "#1b2644", color: "#fff", border: "none", borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: "pointer" },
};