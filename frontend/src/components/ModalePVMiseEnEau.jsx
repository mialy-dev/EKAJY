import { useState } from "react";
import { SignaturePad } from "./SignaturePad";
import "../styles/ModalePVMiseEnEau.css";

// Petit astérisque rouge pour marquer un champ obligatoire.
// Déclaré au niveau module (pas dans le composant) pour éviter que React
// ne le recrée à chaque rendu — sinon il est traité comme un nouveau type
// de composant à chaque fois ("Cannot create components during render").
function Obligatoire() {
  return <span style={{ color: "#dc2626", marginLeft: 3 }}>*</span>;
}

// `groupes` : [{ key, label }] — un groupe par bâtiment (ou un groupe
// unique si le constat n'a pas de bâtiment/un seul bâtiment).
// `dataParGroupe` : { [groupKey]: pvData }
// `typeParGroupe` : { [groupKey]: "sdb" | "toiture" | null } — type de PV
//   détecté à partir du lot des annotations pour chaque groupe. Utilisé
//   pour n'autoriser la duplication qu'entre bâtiments de même type.
// `onChangeGroupe(groupKey, prev => nextPvData)` : met à jour un groupe
// `onDupliquerVersTous(sourceGroupKey)` : copie les infos de ce groupe
//   vers les autres bâtiments du MÊME type (personnes, essai, constat —
//   PAS les dates, propres à chaque bâtiment).
export function ModalePVMiseEnEau({
  groupes,
  dataParGroupe,
  typeParGroupe = {},
  onChangeGroupe,
  onDupliquerVersTous,
  onConfirm,
  onClose,
  loading,
  logoPV,
  onLogoChange,
}) {
  const [ongletActif, setOngletActif] = useState(groupes[0]?.key);
  // Sélection des lots à exporter — tous cochés par défaut
  const [lotsSelectionnes, setLotsSelectionnes] = useState(
    () => new Set(groupes.map((g) => g.key))
  );
  // Mode d'export : "batiment" (un PDF par bâtiment) ou "lot" (un PDF par logement/zone)
  const [modeExport, setModeExport] = useState("batiment");

  const data = dataParGroupe[ongletActif];
  const plusieursGroupes = groupes.length > 1;

  // Sécurité : les données de l'onglet actif ne sont pas encore prêtes
  // (initialisation en cours côté parent).
  if (!data) return null;

  // ── Validation des champs obligatoires ──────────────────────────────────
  // Un groupe est considéré complet si : au moins une personne nommée au
  // début ET à la fin, l'essai réalisé par est renseigné, les deux dates
  // sont renseignées, et la localisation des fuites est renseignée si le
  // constat indique une fuite.
  const estGroupeValide = (d) => {
    if (!d) return false;
    const auMoinsUnePersonneDebut = d.personnesDebut.some((p) => p.nom.trim());
    const auMoinsUnePersonneFin   = d.personnesFin.some((p) => p.nom.trim());
    const datesRemplies           = !!d.dateHeureDebut && !!d.dateHeureFin;
    const fuiteRenseignee         = d.constat !== "fuite" || !!d.localisationFuites?.trim();
    return auMoinsUnePersonneDebut && auMoinsUnePersonneFin && datesRemplies && fuiteRenseignee;
  };

  const groupeActifValide = estGroupeValide(data);
  const tousLesGroupesValides = groupes.every((g) => estGroupeValide(dataParGroupe[g.key]));

  // Le bouton "Dupliquer" ne s'affiche que s'il existe au moins un AUTRE
  // bâtiment du même type que l'onglet actif (le type doit avoir pu être
  // détecté). Dupliquer vers un type différent (ex: salle de bains vers
  // toiture) n'a pas de sens : le protocole d'essai diffère entièrement.
  const typeActif = typeParGroupe[ongletActif];
  const existeGroupeMemeType = typeActif != null && groupes.some(
    (g) => g.key !== ongletActif && typeParGroupe[g.key] === typeActif
  );

  // ── Helpers state (agissent sur l'onglet actif) ─────────────────────────
  const update = (key, val) =>
    onChangeGroupe(ongletActif, (prev) => ({ ...prev, [key]: val }));

  const addPersonne = (liste) =>
    onChangeGroupe(ongletActif, (prev) => ({
      ...prev,
      [liste]: [...prev[liste], { id: `${Date.now()}_${Math.random()}`, nom: "" }],
    }));

  const removePersonne = (liste, id) =>
    onChangeGroupe(ongletActif, (prev) => ({
      ...prev,
      [liste]: prev[liste].filter((p) => p.id !== id),
    }));

  const updatePersonne = (liste, id, nom) =>
    onChangeGroupe(ongletActif, (prev) => ({
      ...prev,
      [liste]: prev[liste].map((p) => (p.id === id ? { ...p, nom } : p)),
    }));

  // ── Rendu ──────────────────────────────────────────────────────────────────
  return (
    <div className="mpv-overlay">
      <div className="mpv-modal">

        {/* En-tête */}
        <div className="mpv-header">
          <h3 className="mpv-title">
            Mise en eau — informations complémentaires
            {plusieursGroupes && ` — ${groupes.find((g) => g.key === ongletActif)?.label}`}
          </h3>
          <button className="mpv-close" onClick={onClose} type="button" aria-label="Fermer">✕</button>
        </div>

        {/* Logo PV */}
        <div className="mpv-logo-bar">
          <label className="mpv-logo-label">Logo de l'en-tête du PV</label>
          <div className="mpv-logo-row">
            {logoPV && (
              <img src={logoPV} alt="logo" className="mpv-logo-preview" />
            )}
            <label className="mpv-logo-btn">
              {logoPV ? "Changer" : "+ Choisir un logo"}
              <input
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = (ev) => onLogoChange?.(ev.target.result);
                  reader.readAsDataURL(file);
                }}
              />
            </label>
            {logoPV && (
              <button type="button" className="mpv-logo-remove" onClick={() => onLogoChange?.(null)} title="Supprimer le logo">✕</button>
            )}
          </div>
        </div>

        {/* Onglets bâtiments — uniquement si le constat a plusieurs bâtiments */}
        {plusieursGroupes && (
          <>
            <div className="mpv-tabs" role="tablist">
              {groupes.map((g) => {
                const valide = estGroupeValide(dataParGroupe[g.key]);
                return (
                  <button
                    key={g.key}
                    type="button"
                    role="tab"
                    aria-selected={g.key === ongletActif}
                    className={`mpv-tab${g.key === ongletActif ? " is-active" : ""}`}
                    onClick={() => setOngletActif(g.key)}
                    title={valide ? undefined : "Champs obligatoires manquants pour ce bâtiment"}
                  >
                    {g.label}
                    {!valide && (
                      <span
                        style={{
                          display: "inline-block",
                          width: 6,
                          height: 6,
                          borderRadius: "50%",
                          background: "#dc2626",
                          marginLeft: 6,
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
            {existeGroupeMemeType && (
              <div className="mpv-duplicate-bar">
                <button
                  type="button"
                  className="mpv-btn-duplicate"
                  onClick={() => onDupliquerVersTous(ongletActif)}
                  title="Copie les personnes, l'essai réalisé par et le constat de cet onglet vers les autres bâtiments du même type (les dates restent propres à chaque bâtiment)"
                >
                  Dupliquer vers les bâtiments de même type
                </button>
              </div>
            )}
          </>
        )}

        {/* Corps */}
        <div className="mpv-body">

          {/* ── Personnes présentes — début ── */}
          <p className="mpv-section">
            Personnes présentes lors de la mise en eau
            <Obligatoire />
          </p>
          {data.personnesDebut.map((p) => (
            <div key={p.id} className="mpv-person-row">
              <input
                type="text"
                className="mpv-input"
                placeholder="Nom / Prénom / Organisme"
                value={p.nom}
                onChange={(e) => updatePersonne("personnesDebut", p.id, e.target.value)}
              />
              {data.personnesDebut.length > 1 && (
                <button
                  type="button"
                  className="mpv-btn-remove"
                  onClick={() => removePersonne("personnesDebut", p.id)}
                  aria-label="Supprimer"
                >
                  ✕
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            className="mpv-btn-add"
            onClick={() => addPersonne("personnesDebut")}
          >
            + Ajouter une personne
          </button>

          {/* ── Personnes présentes — fin ── */}
          <p className="mpv-section">
            Personnes présentes lors de la fin de la mise en eau
            <Obligatoire />
          </p>
          {data.personnesFin.map((p) => (
            <div key={p.id} className="mpv-person-row">
              <input
                type="text"
                className="mpv-input"
                placeholder="Nom / Prénom / Organisme"
                value={p.nom}
                onChange={(e) => updatePersonne("personnesFin", p.id, e.target.value)}
              />
              {data.personnesFin.length > 1 && (
                <button
                  type="button"
                  className="mpv-btn-remove"
                  onClick={() => removePersonne("personnesFin", p.id)}
                  aria-label="Supprimer"
                >
                  ✕
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            className="mpv-btn-add"
            onClick={() => addPersonne("personnesFin")}
          >
            + Ajouter une personne
          </button>

          {/* ── Essai ── */}
          <p className="mpv-section">Essai</p>

          <div className="mpv-row2">
            <div className="mpv-field">
              <label className="mpv-label">
                Date et heure de mise en eau
                <Obligatoire />
              </label>
              <input
                type="datetime-local"
                className="mpv-input"
                value={data.dateHeureDebut}
                onChange={(e) => update("dateHeureDebut", e.target.value)}
              />
            </div>
            <div className="mpv-field">
              <label className="mpv-label">
                Date et heure de fin de l'essai
                <Obligatoire />
              </label>
              <input
                type="datetime-local"
                className="mpv-input"
                value={data.dateHeureFin}
                onChange={(e) => update("dateHeureFin", e.target.value)}
              />
            </div>
          </div>

          {/* ── Constat ── */}
          <p className="mpv-section">
            Constat
            <Obligatoire />
          </p>
          <label className="mpv-radio-row">
            <input
              type="radio"
              name={`constat-pv-${ongletActif}`}
              value="ok"
              checked={data.constat === "ok"}
              onChange={() => update("constat", "ok")}
            />
            Pas d'infiltrations
          </label>
          <label className="mpv-radio-row">
            <input
              type="radio"
              name={`constat-pv-${ongletActif}`}
              value="fuite"
              checked={data.constat === "fuite"}
              onChange={() => update("constat", "fuite")}
            />
            Infiltrations et/ou fuites
          </label>
          {data.constat === "fuite" && (
            <textarea
              className="mpv-textarea"
              placeholder="Localisation des infiltrations / fuites..."
              value={data.localisationFuites}
              onChange={(e) => update("localisationFuites", e.target.value)}
            />
          )}

          {!groupeActifValide && (
            <p style={{ color: "#dc2626", fontSize: 12, marginTop: 10 }}>
              Merci de compléter tous les champs obligatoires (*) avant de générer le PDF.
            </p>
          )}

          {/* Signatures numériques */}
<p className="mpv-section">Signatures</p>
<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 12 }}>
  {(data.signatures || [
    { id: "s1", label: "Entreprise", dataURL: null },
  ]).map((sig) => (
    <div key={sig.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {sig.id !== 's1' ? (
        <input
          className="mpv-input"
          value={sig.label}
          onChange={e => update('signatures', (data.signatures || []).map(s => s.id === sig.id ? { ...s, label: e.target.value } : s))}
          placeholder="Intitulé..."
          style={{ fontSize: 11, padding: '3px 6px', marginBottom: 2 }}
        />
      ) : null}
      <SignaturePad
        label={sig.id === 's1' ? sig.label : undefined}
        value={sig.dataURL}
        onChange={(dataURL) =>
          update("signatures", (data.signatures || []).map(s => s.id === sig.id ? { ...s, dataURL } : s))
        }
      />
      {sig.id !== 's1' && (
        <button type="button" onClick={() => update('signatures', (data.signatures || []).filter(s => s.id !== sig.id))}
          style={{ fontSize: 10, color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}>✕ Retirer</button>
      )}
    </div>
  ))}
</div>
<button type="button" className="mpv-btn-add" style={{ marginTop: 8 }}
  onClick={() => update('signatures', [...(data.signatures || []), { id: `s_${Date.now()}`, label: 'Autres', dataURL: null }])}>
  + Autres
</button>

        </div>

        {/* Pied */}
        <div className="mpv-footer">

          {/* Toggle mode d'export */}
          <div className="mpv-export-mode">
            <p className="mpv-lots-label">Mode d'export :</p>
            <div className="mpv-export-toggle">
              <button
                type="button"
                className={`mpv-toggle-btn${modeExport === "batiment" ? " active" : ""}`}
                onClick={() => setModeExport("batiment")}
              >
                Par bâtiment
              </button>
              <button
                type="button"
                className={`mpv-toggle-btn${modeExport === "niveau" ? " active" : ""}`}
                onClick={() => setModeExport("niveau")}
              >
                Par niveau
              </button>
              <button
                type="button"
                className={`mpv-toggle-btn${modeExport === "lot" ? " active" : ""}`}
                onClick={() => setModeExport("lot")}
              >
                Par lot
              </button>
            </div>
            <p className="mpv-export-mode-hint">
              {modeExport === "batiment"
                ? "Un PDF par bâtiment sélectionné"
                : modeExport === "niveau"
                ? "Un PDF par niveau (RDC, R+1…) — regroupe tous les logements du niveau"
                : "Un PDF par logement — tous les logements de chaque bâtiment sélectionné"}
            </p>
          </div>

          {/* Sélection des lots à exporter — uniquement si plusieurs bâtiments */}
          {plusieursGroupes && (
            <div className="mpv-lots-selection">
              <p className="mpv-lots-label">Bâtiments à exporter :</p>
              <div className="mpv-lots-checkboxes">
                <label className="mpv-lot-check">
                  <input
                    type="checkbox"
                    checked={lotsSelectionnes.size === groupes.length}
                    onChange={(e) => {
                      if (e.target.checked) setLotsSelectionnes(new Set(groupes.map((g) => g.key)));
                      else setLotsSelectionnes(new Set());
                    }}
                  />
                  <span>Tous</span>
                </label>
                {groupes.map((g) => (
                  <label key={g.key} className="mpv-lot-check">
                    <input
                      type="checkbox"
                      checked={lotsSelectionnes.has(g.key)}
                      onChange={(e) => {
                        const next = new Set(lotsSelectionnes);
                        if (e.target.checked) next.add(g.key);
                        else next.delete(g.key);
                        setLotsSelectionnes(next);
                      }}
                    />
                    <span
                      style={{ color: estGroupeValide(dataParGroupe[g.key]) ? undefined : "#dc2626" }}
                      title={!estGroupeValide(dataParGroupe[g.key]) ? "Champs obligatoires manquants" : undefined}
                    >
                      {g.label}
                      {!estGroupeValide(dataParGroupe[g.key]) && " ⚠"}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="mpv-footer-actions">
            <button type="button" className="mpv-btn-cancel" onClick={onClose}>
              Annuler
            </button>
            <button
              type="button"
              className="mpv-btn-confirm"
              onClick={() => onConfirm(
                plusieursGroupes ? Array.from(lotsSelectionnes) : null,
                modeExport
              )}
              disabled={
                loading ||
                (plusieursGroupes
                  ? lotsSelectionnes.size === 0 ||
                    Array.from(lotsSelectionnes).some((k) => !estGroupeValide(dataParGroupe[k]))
                  : !tousLesGroupesValides)
              }
              title={
                plusieursGroupes && lotsSelectionnes.size === 0
                  ? "Sélectionnez au moins un bâtiment"
                  : !tousLesGroupesValides
                  ? "Complétez les champs obligatoires pour chaque bâtiment sélectionné"
                  : undefined
              }
            >
              {loading
                ? "Génération…"
                : modeExport === "lot"
                ? "Générer les PDF par lot"
                : modeExport === "niveau"
                ? "Générer les PDF par niveau"
                : plusieursGroupes
                ? `Générer ${lotsSelectionnes.size} PDF`
                : "Générer le PDF"}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}