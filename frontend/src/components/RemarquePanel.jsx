import { useState, useRef, useEffect } from "react";
import "../styles/remarquePanel.css";
import api from "../services/api";
import { BASE_URL } from "../config";

const authFetch = async (url, options = {}) => {
  const hasBody = options.body !== undefined;
  const config  = {
    method: options.method || "GET",
    headers: options.headers || {},
  };
  if (hasBody) config.data = JSON.parse(options.body);
  const path = url.replace(`${BASE_URL}/api`, "").replace(BASE_URL, "");
  const res = await api.request({ url: path, ...config });
  return { ok: true, json: async () => res.data };
};

const STATUT_COLORS = {
  "À corriger": "#ef4444",
  "En cours":   "#f59e0b",
  "Non conforme": "#ef4444",
  "Conforme":     "#22c55e",
};

const STATUT_BG = {
  "À corriger": { bg: "#fef2f2", color: "#991b1b" },
  "En cours":   { bg: "#fffbeb", color: "#92400e" },
};

const estMiseEnEau = (titre) => titre?.toLowerCase().includes("mise en eau");
const statutAffiche = (statut, miseEnEau) => {
  if (!miseEnEau) return statut || "À corriger";
  return statut === "Levée" || statut === "Conforme" ? "Conforme" : "Non conforme";
};
const statutInterne = (statut, miseEnEau) => {
  if (!miseEnEau) return statut;
  return statut === "Conforme" ? "Levée" : "À corriger";
};

const ALL_TYPOLOGIES = [
  { value: "Toiture-terrasse accessible",          pv: ["PV de mise en eau"] },
  { value: "Toiture-terrasse inaccessible",         pv: ["PV de mise en eau"] },
  { value: "Salle de bains",                        pv: ["PV de mise en eau", "PV fumigène", "PV d'autocontrôle"] },
  { value: "Varangue",                              pv: ["PV fumigène"] },
  { value: "Coursive",                              pv: ["PV fumigène"] },
  { value: "Terrasse (accessible / inaccessible)",  pv: ["PV fumigène"] },
  { value: "Terrasse inaccessible",                 pv: ["PV d'autocontrôle"] },
  { value: "Terrasse accessible isolée",            pv: ["PV d'autocontrôle"] },
  { value: "Terrasse accessible non isolée",        pv: ["PV d'autocontrôle"] },
  { value: "SEL",                                   pv: ["PV d'autocontrôle"] },
  { value: "SEL coursive",                          pv: ["PV d'autocontrôle"] },
  { value: "SEL varangue",                          pv: ["PV d'autocontrôle"] },
  { value: "SEL balcon",                            pv: ["PV d'autocontrôle"] },
  { value: "SEL circulable",                        pv: ["PV d'autocontrôle"] },
  { value: "SEL non circulable (casquette)",        pv: ["PV d'autocontrôle"] },
  { value: "Terrasse-jardin",                       pv: ["PV d'autocontrôle"] },
  { value: "Étanchéité végétalisée",                pv: ["PV d'autocontrôle"] },
];

const getZones = (titre) => {
  const filtered = ALL_TYPOLOGIES.filter((t) => t.pv.includes(titre));
  return (filtered.length > 0 ? filtered : ALL_TYPOLOGIES).map((t) => t.value);
};

export function StatutBadge({ statut }) {
  const s = STATUT_BG[statut] || STATUT_BG["À corriger"];
  return (
    <span className="anno-list-badge" style={{ background: s.bg, color: s.color }}>
      <span className="anno-list-badge-dot" style={{ background: STATUT_COLORS[statut] }} />
      {statut}
    </span>
  );
}

export function RemarquePanel({ anno, onSave, onDelete, constatId, planId, constatTitre, zones = [], onEditZone }) {
  const miseEnEau = estMiseEnEau(constatTitre);
  const [form, setForm] = useState({ texte: "", statut: miseEnEau ? "Non conforme" : "À corriger", lot: "" });
  const [remarqueId,     setRemarqueId]     = useState(null);
  const [photos,         setPhotos]         = useState([]);
  const [photoEnAttente, setPhotoEnAttente] = useState(null);
  const [suggestions,    setSuggestions]    = useState([]);
  const [showSuggests,   setShowSuggests]   = useState(false);
  const [uploading,      setUploading]      = useState(false);
  const [saving,         setSaving]         = useState(false);
  const [savedOk,        setSavedOk]        = useState(false);
  const saveTimer    = useRef(null);
  const [webcamActif, setWebcamActif]       = useState(false);

  const fileInputRef = useRef(null);
  const videoRef     = useRef(null);
  const streamRef    = useRef(null);
  const suggestTimer = useRef(null);

  const stopWebcamStream = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
  };

  const fermerWebcam = () => { stopWebcamStream(); setWebcamActif(false); };

  const ouvrirWebcam = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      setWebcamActif(true);
    } catch (err) {
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        alert("Accès à la caméra refusé. Vérifiez les permissions de votre navigateur pour ce site.");
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        alert("Aucune caméra détectée sur cet appareil.");
      } else {
        alert("Impossible d'accéder à la caméra : " + err.message);
      }
    }
  };

  useEffect(() => {
    if (webcamActif && videoRef.current && streamRef.current)
      videoRef.current.srcObject = streamRef.current;
  }, [webcamActif]);

  useEffect(() => () => streamRef.current?.getTracks().forEach(t => t.stop()), []);

  const prendrePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width  = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      const file = new File([blob], `photo_${Date.now()}.jpg`, { type: "image/jpeg" });
      handlePhotoChoix(file);
      fermerWebcam();
    }, "image/jpeg", 0.92);
  };

  const annoId     = anno?.id;
  const annoIsTemp = anno?.isTemp;
  const [prevAnnoId, setPrevAnnoId] = useState(annoId);
  if (annoId !== prevAnnoId) {
    setPrevAnnoId(annoId);
    setPhotoEnAttente(null);
    setWebcamActif(false);
    if (!anno || annoIsTemp) {
      setForm({ texte: "", statut: miseEnEau ? "Non conforme" : "À corriger", lot: anno?.situationZoneNom || "" });
      setRemarqueId(null);
      setPhotos([]);
    }
  }

  useEffect(() => {
    stopWebcamStream();
    if (!annoId || annoIsTemp) return;
    let ignore = false;
    (async () => {
      try {
        const res  = await authFetch(`${BASE_URL}/annotations/${annoId}/remarques`);
        const data = await res.json();
        if (ignore) return;
        if (data.success && data.data.length > 0) {
          const r = data.data[0];
          setForm({ texte: r.texte || "", statut: statutAffiche(r.statut, miseEnEau), lot: r.lot || "" });
          setRemarqueId(r.id);
          setPhotos(r.photos || []);
        } else {
          setForm({ texte: "", statut: miseEnEau ? "Non conforme" : "À corriger", lot: "" });
          setRemarqueId(null);
          setPhotos([]);
        }
      } catch (err) {
        if (!ignore) console.error("Erreur chargement remarque:", err);
      }
    })();
    return () => { ignore = true; };
  }, [annoId, annoIsTemp, miseEnEau]);

  const handleTexteChange = (val) => {
    setForm(p => ({ ...p, texte: val }));
    clearTimeout(suggestTimer.current);
    if (!val.trim()) { setSuggestions([]); setShowSuggests(false); return; }
    suggestTimer.current = setTimeout(async () => {
      try {
        const res  = await authFetch(`${BASE_URL}/remarques/suggestions?q=${encodeURIComponent(val)}`);
        const data = await res.json();
        const list = data.success ? data.data : [];
        setSuggestions(list);
        setShowSuggests(list.length > 0);
      } catch {
        setSuggestions([]); setShowSuggests(false);
      }
    }, 300);
  };

  const choisirSuggestion = (texte) => {
    setForm(p => ({ ...p, texte }));
    setSuggestions([]);
    setShowSuggests(false);
  };

  const highlightMatch = (text, query) => {
    if (!query) return <span className="rp-si-text">{text}</span>;
    const idx = text.toLowerCase().indexOf(query.toLowerCase());
    if (idx === -1) return <span className="rp-si-text">{text}</span>;
    return (
      <span className="rp-si-text">
        {text.slice(0, idx)}
        <span className="rp-si-match">{text.slice(idx, idx + query.length)}</span>
        {text.slice(idx + query.length)}
      </span>
    );
  };

  const handlePhotoChoix = (file) => {
    if (!file) return;
    if (photoEnAttente?.previewUrl) URL.revokeObjectURL(photoEnAttente.previewUrl);
    setPhotoEnAttente({ file, previewUrl: URL.createObjectURL(file) });
  };

  const uploaderPhoto = async (remId, file) => {
    setUploading(true);
    const reader = new FileReader();
    return new Promise((resolve, reject) => {
      reader.onload = async (e) => {
        try {
          // Redimensionner l'image si trop grande (max 1600px) pour éviter
          // les rejets 500 liés à la taille du body JSON envoyé au backend.
          const comprimer = (dataUrl) => new Promise((res) => {
            const img = new Image();
            img.onload = () => {
              const MAX = 1600;
              let { width, height } = img;
              if (width > MAX || height > MAX) {
                const ratio = Math.min(MAX / width, MAX / height);
                width  = Math.round(width  * ratio);
                height = Math.round(height * ratio);
              }
              const canvas = document.createElement("canvas");
              canvas.width = width; canvas.height = height;
              canvas.getContext("2d").drawImage(img, 0, 0, width, height);
              res(canvas.toDataURL("image/jpeg", 0.82));
            };
            img.src = dataUrl;
          });

          const dataUrl  = e.target.result;
          const compressed = await comprimer(dataUrl);
          const base64   = compressed.split(",")[1];
          const res = await authFetch(`${BASE_URL}/remarques/${remId}/photos`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ nom_fichier: file.name, mime_type: "image/jpeg", donnees_base64: base64 }),
          });
          const data = await res.json();
          if (!data.success) throw new Error("Erreur upload photo");
          setPhotos(p => [...p, data.data]);
          setPhotoEnAttente(null);
          resolve();
        } catch (err) { reject(err); }
        finally { setUploading(false); }
      };
      reader.onerror = () => { setUploading(false); reject(new Error("Lecture fichier échouée")); };
      reader.readAsDataURL(file);
    });
  };

  const handleSave = async ({ silent = false, overrideStatut = null } = {}) => {
    try {
      setSaving(true);
      // overrideStatut permet de forcer un statut (ex: changement de statut
      // par clic bouton) sans dépendre du state React qui peut ne pas encore
      // être mis à jour au moment de l'appel (React batchise les setState).
      const statutEffectif  = overrideStatut ?? form.statut;
      const statutSauvegarde = statutInterne(statutEffectif, miseEnEau);
      const couleur     = STATUT_COLORS[statutEffectif] || "#ef4444";
      const payloadAnno = { statut: statutSauvegarde, lot: anno.situationZoneNom || form.lot, couleur, remarque: form.texte };

      let annoSauvee;
      if (anno.isTemp) {
        Object.assign(payloadAnno, { x: anno.x, y: anno.y, numero: anno.numero, zone_id: anno.zone_id || null, situation_zone_id: anno.situation_zone_id || null });
        const res  = await authFetch(
          `${BASE_URL}/constats/${constatId}/plans/${planId}/annotations`,
          { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payloadAnno) }
        );
        const data = await res.json();
        if (!data.success || !data.data?.id) throw new Error(data.message || "Création annotation échouée");
        annoSauvee = data.data;
      } else {
        const res  = await authFetch(
          `${BASE_URL}/constats/${constatId}/annotations/${anno.id}`,
          { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payloadAnno) }
        );
        const data = await res.json();
        if (!data.success || !data.data?.id) throw new Error(data.message || "Mise à jour annotation échouée");
        annoSauvee = data.data;
      }

      const payloadRem = { texte: form.texte, statut: statutSauvegarde, lot: form.lot };
      let remId = remarqueId;
      if (remId) {
        const res  = await authFetch(`${BASE_URL}/remarques/${remId}`, {
          method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payloadRem),
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.message || "Mise à jour remarque échouée");
      } else {
        const res  = await authFetch(
          `${BASE_URL}/annotations/${annoSauvee.id}/remarques`,
          { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payloadRem) }
        );
        const data = await res.json();
        if (!data.success || !data.data?.id) throw new Error(data.message || "Création remarque échouée");
        remId = data.data.id;
        setRemarqueId(remId);
      }

      if (!silent && photoEnAttente?.file) await uploaderPhoto(remId, photoEnAttente.file);
      onSave({ ...annoSauvee, zone_id: anno.zone_id }, anno.id);

      if (silent) {
        setSavedOk(true);
        clearTimeout(saveTimer.current);
        saveTimer.current = setTimeout(() => setSavedOk(false), 2000);
      }
    } catch (err) {
      if (!silent) { console.error("Erreur sauvegarde:", err); alert("Erreur lors de la sauvegarde : " + err.message); }
    } finally {
      setSaving(false);
    }
  };

  const autoSave = () => handleSave({ silent: true });

  const handleDelete = async () => {
    if (!window.confirm("Supprimer cette annotation ?")) return;
    try {
      if (!String(anno.id).startsWith("temp_"))
        await authFetch(`${BASE_URL}/constats/${constatId}/annotations/${anno.id}`, { method: "DELETE" });
      onDelete(anno.id);
    } catch { alert("Erreur lors de la suppression"); }
  };

  const supprimerPhoto = async (photoId) => {
    if (!window.confirm("Supprimer cette photo ?")) return;
    try {
      await authFetch(`${BASE_URL}/photos/${photoId}`, { method: "DELETE" });
      setPhotos(p => p.filter(ph => ph.id !== photoId));
    } catch { alert("Erreur suppression photo"); }
  };

  if (!anno) return <p className="panel-empty">Sélectionnez une annotation</p>;

  const isBusy = saving || uploading;

  // Zone constat liée
  const zoneConstat = zones.find(z => z.id === anno.zone_id);
  const typologieZone = zoneConstat?.typologie || form.lot || "";
  const nomZoneConstat = zoneConstat ? `Zone ${zoneConstat.numero}${zoneConstat.typologie ? ` — ${zoneConstat.typologie}` : ''}` : null;

  return (
    <div className="remarque-panel">

      {/* EN-TÊTE */}
      <div className="rp-header">
        <span className="rp-num">#{anno.numero}</span>
        <div className="rp-header-actions">
          {savedOk && <span className="rp-saved-indicator">✓ Sauvegardé</span>}
          <button className="rp-btn-del" onClick={handleDelete} disabled={isBusy} title="Supprimer" />
          {photoEnAttente && (
            <button className="rp-btn-save" onClick={() => handleSave({ silent: false })} disabled={isBusy}>
              {uploading ? "Upload…" : "📸 Uploader la photo"}
            </button>
          )}
        </div>
      </div>

      {/* CORPS scrollable */}
      <div className="rp-body">

        {/* Statut */}
        <div className="rp-section">
          <label className="rp-label">Statut</label>
          <div className="rp-statuts">
            {(miseEnEau ? ["Non conforme", "Conforme"] : ["À corriger", "En cours"]).map(s => (
              <button key={s}
                className={`rp-statut-btn${form.statut === s ? " active" : ""}`}
                style={{ "--c": STATUT_COLORS[s] }}
                onClick={() => {
                  setForm(p => ({ ...p, statut: s }));
                  if (!anno.isTemp) setTimeout(() => handleSave({ silent: true, overrideStatut: s }), 0);
                }}
              >
                <span className="rp-dot" style={{ background: STATUT_COLORS[s] }} />{s}
              </button>
            ))}
          </div>
        </div>

        {/* Zone — toujours éditable via select */}
        <div className="rp-section">
          <label className="rp-label">Zone</label>
          {anno.situationZoneNom ? (
            <div className="rp-input" style={{ background: 'rgba(254,243,199,0.6)', color: '#92400e', fontWeight: 600, cursor: 'default' }}>
              ⬡ {anno.situationZoneNom}
            </div>
          ) : nomZoneConstat ? (
            <div className="rp-input" style={{ background: 'rgba(219,234,254,0.6)', color: '#1d4ed8', fontWeight: 600, cursor: 'default' }}>
              🔲 {nomZoneConstat}
            </div>
          ) : (
            <select
              className="rp-input"
              value={typologieZone}
              onChange={e => {
                const val = e.target.value;
                setForm(p => ({ ...p, lot: val }));
                // Si zone constat liée → synchronise la typologie de la zone
                if (anno.zone_id) onEditZone?.(anno.zone_id, val);
                if (!anno.isTemp) setTimeout(autoSave, 0);
              }}
            >
              {getZones(constatTitre).map(z => <option key={z} value={z}>{z}</option>)}
            </select>
          )}
        </div>

        {/* Remarque + autocomplétion */}
        <div className="rp-section">
          <label className="rp-label">
            {miseEnEau && form.statut === "Non conforme" ? "Problème constaté" : "Remarque"}
          </label>
          <div className="rp-autocomplete-wrap">
            <textarea
              className="rp-textarea"
              rows={4}
              placeholder={miseEnEau && form.statut === "Non conforme" ? "Décrire le problème constaté…" : "Remarque (optionnel)…"}
              value={form.texte}
              onChange={e => handleTexteChange(e.target.value)}
              onBlur={() => { setTimeout(() => setShowSuggests(false), 150); autoSave(); }}
              onFocus={() => suggestions.length > 0 && setShowSuggests(true)}
            />
            {showSuggests && suggestions.length > 0 && (
              <ul className="rp-suggestions">
                <li className="rp-suggest-header">Suggestions</li>
                {suggestions.map((s, i) => (
                  <li key={i} className="rp-suggestion-item" onMouseDown={() => choisirSuggestion(s)}>
                    <span className="rp-si-icon">↩</span>
                    {highlightMatch(s, form.texte)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Photos */}
        <div className="rp-section">
          <label className="rp-label">Photos <span style={{ fontWeight: 400, color: '#94a3b8', textTransform: 'none', letterSpacing: 0 }}>(optionnel)</span></label>
          {photos.length > 0 && (
            <div className="rp-photos-grid">
              {photos.map(ph => (
                <div key={ph.id} className="rp-photo-item">
                  <img src={`${BASE_URL}/photos/${ph.id}`} alt={ph.nom_fichier} className="rp-photo-thumb" />
                  <button className="rp-photo-del" onClick={() => supprimerPhoto(ph.id)}>✕</button>
                </div>
              ))}
            </div>
          )}
          {photoEnAttente && (
            <div className="rp-photo-preview">
              <img src={photoEnAttente.previewUrl} alt="Aperçu" className="rp-photo-thumb-preview" />
              <div className="rp-photo-preview-info">
                <span className="rp-photo-preview-nom">{photoEnAttente.file.name}</span>
                <button className="rp-photo-preview-annuler" onClick={() => { URL.revokeObjectURL(photoEnAttente.previewUrl); setPhotoEnAttente(null); }}>
                  ✕ Annuler
                </button>
              </div>
              <span className="rp-photo-pending-hint">Sera uploadée à l'enregistrement</span>
            </div>
          )}
          <div className="rp-photo-btns">
            <button className="rp-btn-photo" onClick={ouvrirWebcam} disabled={uploading || webcamActif}>📷 Appareil photo</button>
            <button className="rp-btn-photo" onClick={() => fileInputRef.current?.click()} disabled={uploading}>🖼 Charger image</button>
            <input ref={fileInputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={e => handlePhotoChoix(e.target.files[0])} />
          </div>
        </div>

        {/* Webcam */}
        {webcamActif && (
          <div className="rp-webcam">
            <video ref={videoRef} autoPlay playsInline muted className="rp-webcam-video" />
            <div className="rp-webcam-actions">
              <button className="rp-webcam-btn-capture" onClick={prendrePhoto}>📸 Capturer</button>
              <button className="rp-webcam-btn-annuler" onClick={fermerWebcam}>✕ Annuler</button>
            </div>
          </div>
        )}

        {uploading && <p className="rp-uploading">Upload en cours…</p>}
      </div>
    </div>
  );
}
