import { useEffect, useRef, useState } from "react";
import logoETC from "../assets/logoETC.jpg";
import { useEntete } from "../hooks/useEntete";
import { SignaturePad } from "./SignaturePad";
import api from "../services/api";
import { BASE_URL } from "../config";
import "../styles/ModalePVMiseEnEau.css";
import "../styles/remarquePanel.css";

// Champs affichés selon le type de PV
const CONFIG = {
  "PV d'autocontrôle": {
    champs: ["personnesPresentes", "observations", "visa"],
  },
  "PV fumigène": {
    champs: ["personnesDebutFin", "typeToiture", "dateHeureDebut", "dateHeureFin", "resultatFumigene", "observations"],
  },
  "Levée des réserves": {
    champs: ["dateEtat", "refOPR"],
  },
  "PV de réception": {
    champs: ["dateEtat", "refOPR"],
  },
  "Réception": {
    champs: ["personnesPresentes", "decisionReception", "reservesEmises", "observations"],
  },
  "OPR": {
    champs: ["personnesPresentes", "observations"],
  },
  "Quitus Travaux": {
    champs: ["descriptionDegats", "descriptionIntervention"],
  },
  "Quitus GPA": {
    champs: ["personnesPresentes", "dateReception", "dateFinGPA", "desordresSignales", "desordresTraites", "observations"],
  },
};

function creerDataInitiale() {
  return {
    personnesPresentes: [{ id: `p_${Date.now()}`, nom: "" }],
    essaiPar:           "",
    dateHeureDebut:     "",
    dateHeureFin:       "",
    typeToiture:        "accessible",
    resultatFumigene:   "conforme",
    decisionReception:  "avec_reserves",
    reservesEmises:     "",
    reservesLevees:     true,
    dateReception:      "",
    dateFinGPA:         "",
    dateEtat:           "",
    refOPR:             "",
    entreprise:         "",
    maitreDoeuvre:      "",
    desordresSignales:  "",
    desordresTraites:   true,
    observations:       "",
    visa:               "",
    operation:          "",
    batiment:           "",
    niveau:             "",
    numero:             "",
    locataireNom:       "",
    locataireTel:       "",
    descriptionDegats:  "",
    descriptionIntervention: "",
    signatures: [
      { id: "s1", label: "Entreprise", dataURL: null },
    ],
  };
}

function PhotosGrilleReception({ annotationId, annotation }) {
  const [photos, setPhotos] = useState([]);
  const [photoEnAttente, setPhotoEnAttente] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [erreur, setErreur] = useState("");
  const [webcamActif, setWebcamActif] = useState(false);
  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const stopWebcamStream = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  const fermerWebcam = () => {
    stopWebcamStream();
    setWebcamActif(false);
  };

  const ouvrirWebcam = async () => {
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ video: true });
      setWebcamActif(true);
    } catch (err) {
      setErreur(`Impossible d'accéder à la webcam : ${err.message}`);
    }
  };

  const choisirPhoto = (file) => {
    if (!file) return;
    if (photoEnAttente?.previewUrl) URL.revokeObjectURL(photoEnAttente.previewUrl);
    setPhotoEnAttente({ file, previewUrl: URL.createObjectURL(file) });
    setErreur("");
  };

  const prendrePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      if (blob) choisirPhoto(new File([blob], `photo_${Date.now()}.jpg`, { type: "image/jpeg" }));
      fermerWebcam();
    }, "image/jpeg", 0.92);
  };

  useEffect(() => {
    if (webcamActif && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [webcamActif]);

  useEffect(() => () => {
    stopWebcamStream();
    if (photoEnAttente?.previewUrl) URL.revokeObjectURL(photoEnAttente.previewUrl);
  }, [photoEnAttente?.previewUrl]);

  useEffect(() => {
    if (!annotationId) return;

    let ignore = false;
    api.get(`/annotations/${annotationId}/remarques`)
      .then((res) => {
        const remarques = res.data?.data || [];
        if (!ignore) setPhotos(remarques.flatMap((remarque) => remarque.photos || []));
      })
      .catch((err) => {
        console.error("Erreur chargement photos de réception:", err);
        if (!ignore) setErreur("Impossible de charger les photos.");
      });

    return () => { ignore = true; };
  }, [annotationId]);

  const ajouterPhoto = async () => {
    if (!photoEnAttente?.file || !annotationId) return;
    setUploading(true);
    setErreur("");
    try {
      const remarquesRes = await api.get(`/annotations/${annotationId}/remarques`);
      let remarque = remarquesRes.data?.data?.[0];
      if (!remarque) {
        const remarqueRes = await api.post(`/annotations/${annotationId}/remarques`, {
          texte: "",
          statut: annotation?.statut || "À corriger",
          lot: annotation?.lot || "",
        });
        remarque = remarqueRes.data?.data;
      }
      if (!remarque?.id) throw new Error("Impossible de préparer l’ajout de la photo.");

      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject(new Error("Lecture du fichier échouée."));
        reader.readAsDataURL(photoEnAttente.file);
      });
      const photoRes = await api.post(`/remarques/${remarque.id}/photos`, {
        nom_fichier: photoEnAttente.file.name,
        mime_type: photoEnAttente.file.type,
        donnees_base64: base64,
      });
      setPhotos((prev) => [...prev, photoRes.data.data]);
      URL.revokeObjectURL(photoEnAttente.previewUrl);
      setPhotoEnAttente(null);
    } catch (err) {
      console.error("Erreur ajout photo de réception:", err);
      setErreur(err.response?.data?.message || err.message || "Erreur lors de l’ajout de la photo.");
    } finally {
      setUploading(false);
    }
  };

  const supprimerPhoto = async (photoId) => {
    if (!window.confirm("Supprimer cette photo ?")) return;
    try {
      await api.delete(`/photos/${photoId}`);
      setPhotos((prev) => prev.filter((photo) => photo.id !== photoId));
    } catch (err) {
      setErreur(err.response?.data?.message || "Erreur lors de la suppression de la photo.");
    }
  };

  return (
    <section className="rp-section" style={{ marginBottom: 16, paddingBottom: 12, borderBottom: "1px solid #e2e8f0" }}>
      <div className="rp-header-actions" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <label className="rp-label">Photos <span style={{ fontWeight: 400, textTransform: "none" }}>(optionnel)</span></label>
        {photoEnAttente && (
          <button type="button" className="rp-btn-save" onClick={ajouterPhoto} disabled={uploading}>
            {uploading ? "Upload…" : "📸 Uploader la photo"}
          </button>
        )}
      </div>
      {photos.length > 0 && (
        <div className="rp-photos-grid">
          {photos.map((photo) => (
            <div key={photo.id} className="rp-photo-item">
              <img src={`${BASE_URL}/photos/${photo.id}`} alt="Photo de réception" className="rp-photo-thumb" />
              <button type="button" className="rp-photo-del" aria-label="Supprimer la photo" title="Supprimer la photo"
                onClick={() => supprimerPhoto(photo.id)}>
                ×
              </button>
            </div>
          ))}
        </div>
      )}
      {photoEnAttente && (
        <div className="rp-photo-preview">
          <img src={photoEnAttente.previewUrl} alt="Aperçu de la photo" className="rp-photo-thumb-preview" />
          <div className="rp-photo-preview-info">
            <span className="rp-photo-preview-nom">{photoEnAttente.file.name}</span>
            <button type="button" className="rp-photo-preview-annuler" onClick={() => {
              URL.revokeObjectURL(photoEnAttente.previewUrl);
              setPhotoEnAttente(null);
            }}>✕ Annuler</button>
          </div>
          <span className="rp-photo-pending-hint">Prête à être uploadée</span>
        </div>
      )}
      <div className="rp-photo-btns">
        <button type="button" className="rp-btn-photo" onClick={ouvrirWebcam} disabled={uploading || webcamActif}>
          📷 Appareil photo
        </button>
        <button type="button" className="rp-btn-photo" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
          🖼 Charger image
        </button>
        <input ref={fileInputRef} type="file" accept="image/*" style={{ display: "none" }}
          onChange={(event) => choisirPhoto(event.target.files?.[0])} />
      </div>
      {webcamActif && (
        <div className="rp-webcam">
          <video ref={videoRef} autoPlay playsInline muted className="rp-webcam-video" />
          <div className="rp-webcam-actions">
            <button type="button" className="rp-webcam-btn-capture" onClick={prendrePhoto}>📸 Capturer</button>
            <button type="button" className="rp-webcam-btn-annuler" onClick={fermerWebcam}>✕ Annuler</button>
          </div>
        </div>
      )}
      {uploading && <p className="rp-uploading">Upload en cours…</p>}
      {erreur && <p role="alert" className="rp-uploading" style={{ color: "#b91c1c" }}>{erreur}</p>}
    </section>
  );
}

export function ModaleReception({ titreConstat, onConfirm, onClose, loading, logoPV, onLogoChange, constat }) {
  const [data, setData] = useState(() => creerDataInitiale());

  const update = (key, val) => setData((prev) => ({ ...prev, [key]: val }));
  const addPersonne = () => setData((prev) => ({ ...prev, personnesPresentes: [...prev.personnesPresentes, { id: `p_${Date.now()}`, nom: "" }] }));
  const removePersonne = (id) => setData((prev) => ({ ...prev, personnesPresentes: prev.personnesPresentes.filter((p) => p.id !== id) }));
  const updatePersonne = (id, nom) => setData((prev) => ({ ...prev, personnesPresentes: prev.personnesPresentes.map((p) => p.id === id ? { ...p, nom } : p) }));

  return (
    <div className="mpv-overlay">
      <div className="mpv-modal">
        <div className="mpv-header">
          <h3 className="mpv-title">Réception — grille de réception</h3>
          <button className="mpv-close" onClick={onClose} type="button">✕</button>
        </div>

        <div className="mpv-logo-bar">
          <label className="mpv-logo-label">Logo de l'en-tête du PV</label>
          <div className="mpv-logo-row">
            {(logoPV || logoETC) && <img src={logoPV || logoETC} alt="logo" className="mpv-logo-preview" />}
            <label className="mpv-logo-btn">
              {logoPV ? "Changer" : "Changer le logo"}
              <input type="file" accept="image/*" style={{ display: "none" }}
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
              <button type="button" className="mpv-logo-remove" onClick={() => onLogoChange?.(null)}>✕</button>
            )}
          </div>
        </div>

        <div className="mpv-body">
          <p className="mpv-section">Personnes présentes</p>
          {data.personnesPresentes.map((p) => (
            <div key={p.id} className="mpv-person-row">
              <input
                type="text"
                className="mpv-input"
                placeholder="Nom / Prénom / Organisme"
                value={p.nom}
                onChange={(e) => updatePersonne(p.id, e.target.value)}
              />
              {data.personnesPresentes.length > 1 && (
                <button type="button" className="mpv-btn-remove" onClick={() => removePersonne(p.id)}>✕</button>
              )}
            </div>
          ))}
          <button type="button" className="mpv-btn-add" onClick={addPersonne}>+ Ajouter une personne</button>

          <p className="mpv-section">Décision de réception</p>
          <div className="mpv-choice-list">
            {[
              { val: "sans_reserves", label: "Réception sans réserves" },
              { val: "avec_reserves", label: "Réception avec réserves" },
              { val: "refus", label: "Refus de réception" },
            ].map(({ val, label }) => (
              <label key={val} className="mpv-radio-row">
                <input type="radio" name="decisionReception" value={val}
                  checked={data.decisionReception === val}
                  onChange={() => update("decisionReception", val)} />
                <span>{label}</span>
              </label>
            ))}
          </div>

          {data.decisionReception === "avec_reserves" && (
            <div className="mpv-field">
              <label className="mpv-label">Réserves émises</label>
              <textarea className="mpv-input mpv-textarea" value={data.reservesEmises} onChange={(e) => update("reservesEmises", e.target.value)} />
            </div>
          )}

          <div className="mpv-field">
            <label className="mpv-label">Observations</label>
            <textarea className="mpv-input mpv-textarea" value={data.observations} onChange={(e) => update("observations", e.target.value)} />
          </div>

          <div className="mpv-footer">
            <button type="button" className="mpv-btn-cancel" onClick={onClose}>Annuler</button>
            <button type="button" className="mpv-btn-confirm" onClick={() => onConfirm?.({ ...data, decision: data.decisionReception, decisionReception: data.decisionReception })} disabled={loading}>
              {loading ? "Génération…" : "Générer le PDF"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ModaleGrilleReception({ constatId, annotationId, annotation, zones = [], reception = false, onClose, onSave }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [descriptionAAjouter, setDescriptionAAjouter] = useState("");
  const [nouvelleDescription, setNouvelleDescription] = useState("");

  useEffect(() => {
    if (!constatId || !annotationId) {
      setRows([]);
      setLoading(false);
      return;
    }

    let ignore = false;
    const fetchRows = async () => {
      try {
        setLoading(true);
        const res = await api.get(`/constats/${constatId}/annotations/${annotationId}/descriptions`);
        const data = res.data?.data?.descriptions || [];
        if (!ignore) setRows(data);
      } catch (err) {
        console.error("Erreur chargement grille de réception:", err);
        if (!ignore) setRows([]);
      } finally {
        if (!ignore) setLoading(false);
      }
    };

    fetchRows();
    return () => { ignore = true; };
  }, [constatId, annotationId]);

  const mettreAJourStatut = (descriptionId, statut) => {
    setRows(prev => prev.map(row => row.description_id === descriptionId
      ? { ...row, statut, remarque: statut === "RAR" ? row.remarque : null }
      : row));
  };

  const mettreAJourRemarque = (descriptionId, remarque) => {
    setRows(prev => prev.map(row => row.description_id === descriptionId ? { ...row, remarque } : row));
  };

  const ajouterDescription = () => {
    const descriptionId = Number(descriptionAAjouter);
    if (!descriptionId) return;
    setRows(prev => prev.map(row => row.description_id === descriptionId
      ? { ...row, selectionnee: true }
      : row));
    setDescriptionAAjouter("");
  };

  const creerDescription = () => {
    const nom = nouvelleDescription.trim();
    if (!nom) return;
    const existeDeja = rows.some(row => row.nom.toLocaleLowerCase() === nom.toLocaleLowerCase());
    if (existeDeja) {
      alert("Ce contrôle existe déjà dans la grille.");
      return;
    }
    setRows(prev => [...prev, {
      description_id: `nouvelle_${Date.now()}`,
      nom,
      statut: "NR",
      remarque: null,
      selectionnee: true,
      nouvelle: true,
    }]);
    setNouvelleDescription("");
  };

  const retirerDescription = (descriptionId) => {
    setRows(prev => prev.map(row => row.description_id === descriptionId
      ? { ...row, selectionnee: false }
      : row));
  };

  const descriptionsSelectionnees = rows.filter(row => row.selectionnee);
  const descriptionsDisponibles = rows.filter(row => !row.selectionnee);
  const zoneConstat = zones.find((zone) => String(zone.id) === String(annotation?.zone_id));
  const zoneAffichee = annotation?.situationZoneNom
    || (zoneConstat
      ? `Zone ${zoneConstat.numero}${zoneConstat.typologie ? ` — ${zoneConstat.typologie}` : ""}`
      : annotation?.lot || "Non précisée");

  const handleSave = async () => {
    if (!constatId || !annotationId) return;
    setSaving(true);
    try {
      await api.put(`/constats/${constatId}/annotations/${annotationId}/descriptions`, {
        descriptions: descriptionsSelectionnees.filter(row => !row.nouvelle).map(row => ({
          description_id: row.description_id,
          statut: row.statut || "NR",
          remarque: row.remarque?.trim() || null,
        })),
        nouvellesDescriptions: descriptionsSelectionnees.filter(row => row.nouvelle).map(row => ({
          nom: row.nom,
          statut: row.statut || "NR",
          remarque: row.remarque?.trim() || null,
        })),
      });
      onSave?.();
    } catch (err) {
      console.error("Erreur sauvegarde grille de réception:", err);
      alert(err.response?.data?.message || "Erreur lors de la sauvegarde de la grille.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mpv-overlay">
      <div className="mpv-modal" style={{ maxWidth: 760 }}>
        <div className="mpv-header">
          <h3 className="mpv-title">Grille de réception</h3>
          <button className="mpv-close" onClick={onClose} type="button">✕</button>
        </div>

        <div className="mpv-body" style={{ maxHeight: '72vh', overflowY: 'auto' }}>
          {reception && (
            <>
              <div className="mpv-field">
                <label className="mpv-label">Zone</label>
                <div className="mpv-input" style={{ minHeight: 38, display: "flex", alignItems: "center", background: "#f8fafc" }}>
                  {zoneAffichee}
                </div>
              </div>
              <PhotosGrilleReception annotationId={annotationId} annotation={annotation} />
            </>
          )}
          {loading ? (
            <p className="panel-empty">Chargement de la grille…</p>
          ) : ( 
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 8, marginBottom: 12 }}>
                <select
                  className="mpv-input"
                  aria-label="Description à ajouter"
                  value={descriptionAAjouter}
                  onChange={(e) => setDescriptionAAjouter(e.target.value)}
                  disabled={descriptionsDisponibles.length === 0}
                >
                  <option value="">{descriptionsDisponibles.length ? "Choisir un contrôle" : "Tous les contrôles sont ajoutés"}</option>
                  {descriptionsDisponibles.map(row => (
                    <option key={row.description_id} value={row.description_id}>{row.nom}</option>
                  ))}
                </select>
                <button
                  type="button"
                  className="mpv-btn-add"
                  onClick={ajouterDescription}
                  disabled={!descriptionAAjouter}
                >
                  Ajouter
                </button>
                <input
                  className="mpv-input"
                  type="text"
                  aria-label="Nouvelle description à créer"
                  placeholder="Saisir un contrôle"
                  maxLength={255}
                  value={nouvelleDescription}
                  onChange={(e) => setNouvelleDescription(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      creerDescription();
                    }
                  }}
                />
                <button
                  type="button"
                  className="mpv-btn-add"
                  onClick={creerDescription}
                  disabled={!nouvelleDescription.trim()}
                  // style={{ gridColumn: '1 / -1' }}
                >
                  Créer
                </button>
              </div>
              {descriptionsSelectionnees.length === 0 ? (
                <p className="panel-empty">Aucun contrôle sélectionné pour cette zone.</p>
              ) : (
                <div style={{ display: 'grid', gap: 8 }}>
                  {descriptionsSelectionnees.map((row) => (
                <div key={row.description_id} style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0, 1fr) repeat(3, minmax(64px, 0.35fr)) auto',
                  gap: 8,
                  alignItems: 'center',
                  padding: '10px 12px',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  background: '#f8fafc',
                }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>{row.nom}</div>
                  {['NR', 'RAR', 'R'].map((statut) => (
                    <button
                      key={statut}
                      type="button"
                      onClick={() => mettreAJourStatut(row.description_id, statut)}
                      style={{
                        padding: '7px 8px',
                        borderRadius: 6,
                        border: row.statut === statut ? '1px solid #1d4ed8' : '1px solid #cbd5e1',
                        background: row.statut === statut ? '#dbeafe' : '#fff',
                        color: '#0f172a',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {statut}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="mpv-btn-remove"
                    aria-label={`Retirer ${row.nom}`}
                    title={`Retirer ${row.nom}`}
                    onClick={() => retirerDescription(row.description_id)}
                  >
                    X
                  </button>
                  {row.statut === "RAR" && (
                    <textarea
                      className="mpv-input mpv-textarea"
                      aria-label={`Remarque facultative pour ${row.nom}`}
                      placeholder="Remarque facultative"
                      rows={2}
                      value={row.remarque || ""}
                      onChange={(e) => mettreAJourRemarque(row.description_id, e.target.value)}
                      style={{ gridColumn: '1 / -1', resize: 'vertical' }}
                    />
                  )}
                </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <div className="mpv-footer">
          <button type="button" className="mpv-btn-cancel" onClick={onClose}>Fermer</button>
          <button type="button" className="mpv-btn-confirm" onClick={handleSave} disabled={saving || loading}>
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ModalePVGenerique({ titreConstat, onConfirm, onClose, loading, logoPV, onLogoChange, constat }) {
  const [data, setData] = useState(() => creerDataInitiale());
  const { entete, sauvegarder } = useEntete();
  const [formEntete, setFormEntete] = useState(null); // null = fermé

  const isQuitus = titreConstat === "Quitus Travaux";

  // Logo par défaut : logoETC.jpg
  const logoEffectif = logoPV || logoETC;

  const ouvrirEntete = () => setFormEntete({ ...entete });
  const fermerEntete = () => setFormEntete(null);
  const sauverEntete = () => { sauvegarder(formEntete); setFormEntete(null); };

  const config = CONFIG[titreConstat] || { champs: ["personnesPresentes", "observations"] };
  const has = (champ) => config.champs.includes(champ);

  const update = (key, val) => setData((prev) => ({ ...prev, [key]: val }));

  const addPersonne = () =>
    setData((prev) => ({
      ...prev,
      personnesPresentes: [...prev.personnesPresentes, { id: `p_${Date.now()}`, nom: "" }],
    }));

  const removePersonne = (id) =>
    setData((prev) => ({
      ...prev,
      personnesPresentes: prev.personnesPresentes.filter((p) => p.id !== id),
    }));

  const updatePersonne = (id, nom) =>
    setData((prev) => ({
      ...prev,
      personnesPresentes: prev.personnesPresentes.map((p) => p.id === id ? { ...p, nom } : p),
    }));

  return (
    <div className="mpv-overlay">
      <div className="mpv-modal">

        <div className="mpv-header">
          <h3 className="mpv-title">{titreConstat} — informations complémentaires</h3>
          <button className="mpv-close" onClick={onClose} type="button">✕</button>
        </div>

        {/* Logo */}
        <div className="mpv-logo-bar">
          <label className="mpv-logo-label">Logo de l'en-tête du PV</label>
          <div className="mpv-logo-row">
            {logoEffectif && <img src={logoEffectif} alt="logo" className="mpv-logo-preview" />}
            <label className="mpv-logo-btn">
              {logoPV ? "Changer" : "Changer le logo"}
              <input type="file" accept="image/*" style={{ display: "none" }}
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
              <button type="button" className="mpv-logo-remove" onClick={() => onLogoChange?.(null)}>✕</button>
            )}
            {isQuitus && (
              <button type="button" className="mpv-logo-btn" style={{ marginLeft: 'auto' }} onClick={ouvrirEntete}>
                ⚙️ En-tête
              </button>
            )}
          </div>
        </div>

        {/* Panneau paramètres en-tête (Quitus uniquement) */}
        {formEntete && (
          <div className="mpv-entete-panel">
            <div className="mpv-entete-title">Paramètres de l'en-tête</div>
            <div className="mpv-entete-grid">
              <div className="mpv-field">
                <label className="mpv-label">Logo</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {formEntete.logo
                    ? <img src={formEntete.logo} alt="logo" style={{ height: 40, maxWidth: 100, objectFit: 'contain', border: '1px solid #e2e8f0', borderRadius: 4, padding: '2px 6px' }} />
                    : <span style={{ fontSize: 11, color: '#94a3b8' }}>Aucun logo</span>
                  }
                  <label className="mpv-logo-btn" style={{ fontSize: 11 }}>
                    {formEntete.logo ? 'Changer' : '+ Logo'}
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
                    <button type="button" className="mpv-logo-remove" onClick={() => setFormEntete(p => ({ ...p, logo: null }))}>✕</button>
                  )}
                </div>
              </div>
              {[['nom','Nom de la société'],['adresse','Adresse'],['ville','Ville / Code postal'],['tel','Téléphone'],['email','Email']].map(([key, lbl]) => (
                <div className="mpv-field" key={key}>
                  <label className="mpv-label">{lbl}</label>
                  <input className="mpv-input" value={formEntete[key] || ''}
                    onChange={(e) => setFormEntete(p => ({ ...p, [key]: e.target.value }))} />
                </div>
              ))}
            </div>
            <div className="mpv-entete-actions">
              <button type="button" className="mpv-btn-cancel" onClick={fermerEntete}>Annuler</button>
              <button type="button" className="mpv-btn-confirm" onClick={sauverEntete}>Enregistrer</button>
            </div>
          </div>
        )}

        <div className="mpv-body">

          {/* Date d'état d'avancement */}
          {/* {has("dateEtat") && (
            <div className="mpv-field">
              <label className="mpv-label">Date de l'état d'avancement(Optionnelle)</label>
              <input type="date" className="mpv-input"
                value={data.dateEtat} onChange={(e) => update("dateEtat", e.target.value)} />
            </div>
          )} */}

          {/* Référence OPR */}
          {/* {has("refOPR") && (
            <div className="mpv-field">
              <label className="mpv-label">Référence OPR (optionnelle)</label>
              <input type="date" className="mpv-input" placeholder="Ex: 30/11/2023 ou référence du constat OPR"
                value={data.refOPR} onChange={(e) => update("refOPR", e.target.value)} />
            </div>
          )} */}

          {/* Entreprise */}
          {has("entreprise") && (
            <div className="mpv-field">
              <label className="mpv-label">Entreprise titulaire du lot</label>
              <input type="text" className="mpv-input" placeholder="Nom de l'entreprise"
                value={data.entreprise} onChange={(e) => update("entreprise", e.target.value)} />
            </div>
          )}

          {/* Maître d'ouvrage */}
          {has("maitreDoeuvre") && (
            <div className="mpv-field">
              <label className="mpv-label">Maître d'ouvrage</label>
              <input type="text" className="mpv-input" placeholder="Nom du maître d'ouvrage"
                value={data.maitreDoeuvre} onChange={(e) => update("maitreDoeuvre", e.target.value)} />
            </div>
          )}

          {/* Personnes présentes */}
          {has("personnesPresentes") && (
            <>
              <p className="mpv-section">Personnes présentes</p>
              {data.personnesPresentes.map((p) => (
                <div key={p.id} className="mpv-person-row">
                  <input
                    type="text"
                    className="mpv-input"
                    placeholder="Nom / Prénom / Organisme"
                    value={p.nom}
                    onChange={(e) => updatePersonne(p.id, e.target.value)}
                  />
                  {data.personnesPresentes.length > 1 && (
                    <button type="button" className="mpv-btn-remove" onClick={() => removePersonne(p.id)}>✕</button>
                  )}
                </div>
              ))}
              <button type="button" className="mpv-btn-add" onClick={addPersonne}>+ Ajouter une personne</button>
            </>
          )}

          {/* Personnes début / fin (fumigène) */}
          {has("personnesDebutFin") && (
            <>
              <p className="mpv-section">Personnes présentes lors de l'essai</p>
              {data.personnesPresentes.map((p) => (
                <div key={p.id} className="mpv-person-row">
                  <input type="text" className="mpv-input" placeholder="Nom / Prénom / Organisme"
                    value={p.nom} onChange={(e) => updatePersonne(p.id, e.target.value)} />
                  {data.personnesPresentes.length > 1 && (
                    <button type="button" className="mpv-btn-remove" onClick={() => removePersonne(p.id)}>✕</button>
                  )}
                </div>
              ))}
              <button type="button" className="mpv-btn-add" onClick={addPersonne}>+ Ajouter une personne</button>
              <p style={{fontSize:11,color:'#94a3b8',marginTop:4}}>La colonne "Fonction / Essai réalisé par" sera à remplir manuellement sur le PV imprimé.</p>
            </>
          )}

          {/* Type de toiture */}
          {has("typeToiture") && (
            <>
              <p className="mpv-section">Type de toiture terrasse</p>
              <label className="mpv-radio-row">
                <input type="radio" name="typeToiture" value="accessible"
                  checked={data.typeToiture === "accessible"}
                  onChange={() => update("typeToiture", "accessible")} />
                Toiture terrasse accessible
              </label>
              <label className="mpv-radio-row">
                <input type="radio" name="typeToiture" value="inaccessible"
                  checked={data.typeToiture === "inaccessible"}
                  onChange={() => update("typeToiture", "inaccessible")} />
                Toiture terrasse inaccessible
              </label>
            </>
          )}

          {/* Essai réalisé par */}
          {has("essaiPar") && (
            <div className="mpv-field">
              <label className="mpv-label">Essai réalisé par</label>
              <input type="text" className="mpv-input" placeholder="Nom / Prénom"
                value={data.essaiPar} onChange={(e) => update("essaiPar", e.target.value)} />
            </div>
          )}

          {/* Dates début / fin */}
          {has("dateHeureDebut") && (
            <div className="mpv-row2">
              <div className="mpv-field">
                <label className="mpv-label">Date et heure de début</label>
                <input type="datetime-local" className="mpv-input"
                  value={data.dateHeureDebut} onChange={(e) => update("dateHeureDebut", e.target.value)} />
              </div>
              <div className="mpv-field">
                <label className="mpv-label">Date et heure de fin</label>
                <input type="datetime-local" className="mpv-input"
                  value={data.dateHeureFin} onChange={(e) => update("dateHeureFin", e.target.value)} />
              </div>
            </div>
          )}

          {/* Résultat fumigène */}
          {has("resultatFumigene") && (
            <>
              <p className="mpv-section">Résultat de l'essai</p>
              <label className="mpv-radio-row">
                <input type="radio" name="resultatFumigene" value="conforme"
                  checked={data.resultatFumigene === "conforme"}
                  onChange={() => update("resultatFumigene", "conforme")} />
                Aucune sortie de fumée — étanchéité conforme
              </label>
              <label className="mpv-radio-row">
                <input type="radio" name="resultatFumigene" value="non_conforme"
                  checked={data.resultatFumigene === "non_conforme"}
                  onChange={() => update("resultatFumigene", "non_conforme")} />
                Sortie(s) de fumée détectée(s) — infiltration(s) repérée(s)
              </label>
              {data.resultatFumigene === "non_conforme" && (
                <textarea className="mpv-textarea" placeholder="Localisation des sorties de fumée…"
                  value={data.localisationFuites || ""}
                  onChange={(e) => update("localisationFuites", e.target.value)} />
              )}
            </>
          )}

          {/* Décision réception */}
          {has("decisionReception") && (
            <>
              <p className="mpv-section">Décision de réception</p>
              {[
                { val: "sans_reserves", label: "Sans réserves" },
                { val: "avec_reserves", label: "Avec réserves" },
                { val: "refus",         label: "Refus de réception" },
              ].map(({ val, label }) => (
                <label key={val} className="mpv-radio-row">
                  <input type="radio" name="decisionReception" value={val}
                    checked={data.decisionReception === val}
                    onChange={() => update("decisionReception", val)} />
                  {label}
                </label>
              ))}
            </>
          )}

          {/* Réserves émises (réception) */}
          {has("reservesEmises") && data.decisionReception === "avec_reserves" && (
            <div className="mpv-field">
              <label className="mpv-label">Réserves émises</label>
              <textarea className="mpv-textarea" placeholder="Liste des réserves…"
                value={data.reservesEmises} onChange={(e) => update("reservesEmises", e.target.value)} />
            </div>
          )}

          {/* Réserves levées (quitus travaux) */}
          {has("reservesLevees") && (
            <>
              <p className="mpv-section">Levée des réserves</p>
              <label className="mpv-radio-row">
                <input type="radio" name="reservesLevees" value="oui"
                  checked={data.reservesLevees === true}
                  onChange={() => update("reservesLevees", true)} />
                Toutes les réserves ont été levées
              </label>
              <label className="mpv-radio-row">
                <input type="radio" name="reservesLevees" value="non"
                  checked={data.reservesLevees === false}
                  onChange={() => update("reservesLevees", false)} />
                Des réserves restent en attente
              </label>
            </>
          )}

          {/* Date de réception */}
          {has("dateReception") && (
            <div className="mpv-field">
              <label className="mpv-label">Date de réception des travaux</label>
              <input type="date" className="mpv-input"
                value={data.dateReception} onChange={(e) => update("dateReception", e.target.value)} />
            </div>
          )}

          {/* Date fin GPA */}
          {has("dateFinGPA") && (
            <div className="mpv-field">
              <label className="mpv-label">Date de fin de la période GPA</label>
              <input type="date" className="mpv-input"
                value={data.dateFinGPA} onChange={(e) => update("dateFinGPA", e.target.value)} />
            </div>
          )}

          {/* Désordres signalés (GPA) */}
          {has("desordresSignales") && (
            <div className="mpv-field">
              <label className="mpv-label">Désordres signalés pendant la GPA</label>
              <textarea className="mpv-textarea" placeholder="Description des désordres signalés…"
                value={data.desordresSignales} onChange={(e) => update("desordresSignales", e.target.value)} />
            </div>
          )}

          {/* Désordres traités (GPA) */}
          {has("desordresTraites") && (
            <>
              <p className="mpv-section">Constat de fin de GPA</p>
              <label className="mpv-radio-row">
                <input type="radio" name="desordresTraites" value="oui"
                  checked={data.desordresTraites === true}
                  onChange={() => update("desordresTraites", true)} />
                Tous les désordres ont été traités et levés
              </label>
              <label className="mpv-radio-row">
                <input type="radio" name="desordresTraites" value="non"
                  checked={data.desordresTraites === false}
                  onChange={() => update("desordresTraites", false)} />
                Des désordres restent en attente de traitement
              </label>
            </>
          )}

          {/* Description dégâts */}
          {has("descriptionDegats") && (
            <div className="mpv-field">
              <label className="mpv-label">Description Dégâts</label>
              <textarea className="mpv-textarea" placeholder="Description des dégâts…"
                value={data.descriptionDegats} onChange={(e) => update("descriptionDegats", e.target.value)} />
            </div>
          )}

          {/* Description intervention */}
          {has("descriptionIntervention") && (
            <div className="mpv-field">
              <label className="mpv-label">Description Intervention</label>
              <textarea className="mpv-textarea" placeholder="Description de l'intervention…"
                value={data.descriptionIntervention} onChange={(e) => update("descriptionIntervention", e.target.value)} />
            </div>
          )}

          {/* Observations */}
          {has("observations") && (
            <div className="mpv-field" style={{ marginTop: 12 }}>
              <label className="mpv-label">Observations générales</label>
              <textarea className="mpv-textarea" placeholder="Observations…"
                value={data.observations} onChange={(e) => update("observations", e.target.value)} />
            </div>
          )}

          {/* Visa (autocontrôle) */}
          {has("visa") && (
            <div className="mpv-field">
              <label className="mpv-label">Visa / Contrôleur</label>
              <input type="text" className="mpv-input" placeholder="Nom / Prénom / Fonction"
                value={data.visa} onChange={(e) => update("visa", e.target.value)} />
            </div>
          )}

          {/* Signatures numériques */}
          <p className="mpv-section">Signatures</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 12 }}>
            {data.signatures.map((sig) => (
              <div key={sig.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {sig.id !== 's1' ? (
                  <input
                    className="mpv-input"
                    value={sig.label}
                    onChange={e => update('signatures', data.signatures.map(s => s.id === sig.id ? { ...s, label: e.target.value } : s))}
                    placeholder="Intitulé..."
                    style={{ fontSize: 11, padding: '3px 6px', marginBottom: 2 }}
                  />
                ) : null}
                <SignaturePad
                  label={sig.id === 's1' ? sig.label : undefined}
                  value={sig.dataURL}
                  onChange={(dataURL) => update("signatures", data.signatures.map(s => s.id === sig.id ? { ...s, dataURL } : s))}
                />
                {sig.id !== 's1' && (
                  <button type="button" onClick={() => update('signatures', data.signatures.filter(s => s.id !== sig.id))}
                    style={{ fontSize: 10, color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}>✕ Retirer</button>
                )}
              </div>
            ))}
          </div>
          <button type="button" className="mpv-btn-add" style={{ marginTop: 8 }}
            onClick={() => update('signatures', [...data.signatures, { id: `s_${Date.now()}`, label: 'Autres', dataURL: null }])}>
            + Autres
          </button>

        </div>

        <div className="mpv-footer">
          <button type="button" className="mpv-btn-cancel" onClick={onClose}>Annuler</button>
          <button type="button" className="mpv-btn-confirm" onClick={() => onConfirm(data, logoEffectif)} disabled={loading}>
            {loading ? "Génération…" : "Générer le PDF"}
          </button>
        </div>

      </div>
    </div>
  );
}