import { useState, useEffect, useRef, useCallback } from 'react';
import { API_URL } from '../services/api';
import '../styles/EditeurPDF.css';

// ── Constantes ────────────────────────────────────────────────────
const OUTILS = [
  { id: 'texte',     label: 'Texte',      icon: 'T' },
  { id: 'signature', label: 'Signature',  icon: 'S' },
  { id: 'tampon',    label: 'Tampon',     icon: 'D' },
  { id: 'surligner', label: 'Surligner',  icon: 'H' },
  { id: 'couvrir',   label: 'Corriger',   icon: 'C' },
];

const TAMPONS = ['Approuvé', 'Visa', 'Lu et approuvé', 'Conforme', () => new Date().toLocaleDateString('fr-FR')];

// ── Composant principal ───────────────────────────────────────────
function EditeurPDF({ docId, nomFichier, onClose, onSave }) {
  const canvasRef      = useRef(null);
  const overlayRef     = useRef(null);
  const renderRef      = useRef(null);

  const [pdfDoc,       setPdfDoc]       = useState(null);
  const [page,         setPage]         = useState(1);
  const [total,        setTotal]        = useState(0);
  const [scale,        setScale]        = useState(1.5);
  const [loading,      setLoading]      = useState(true);
  const [saving,       setSaving]       = useState(false);
  const [outil,        setOutil]        = useState('texte');
  const [couleur,      setCouleur]      = useState('#000000');
  const [taille,       setTaille]       = useState(14);
  const [annotations,  setAnnotations]  = useState({}); // { [page]: [...] }

  // Dessin signature
  const [dessin,       setDessin]       = useState(false);
  const [cheminActuel, setCheminActuel] = useState([]);

  // Saisie texte inline
  const [inputPos,     setInputPos]     = useState(null); // { x, y }
  const [inputVal,     setInputVal]     = useState('');
  const inputRef = useRef(null);

  // ── Dessin d'une annotation sur un contexte canvas ──────────────
  const dessinerAnnotation = useCallback((ctx, a) => {
    ctx.save();
    switch (a.type) {
      case 'texte':
        ctx.font      = `${a.taille}px Arial`;
        ctx.fillStyle = a.couleur;
        ctx.fillText(a.texte, a.x, a.y);
        break;

      case 'signature':
        if (!a.chemin?.length) break;
        ctx.strokeStyle = a.couleur;
        ctx.lineWidth   = 2;
        ctx.lineCap     = 'round';
        ctx.lineJoin    = 'round';
        ctx.beginPath();
        a.chemin.forEach((pt, i) => i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y));
        ctx.stroke();
        break;

      case 'tampon': {
        ctx.font        = `bold ${a.taille}px Arial`;
        ctx.strokeStyle = a.couleur;
        ctx.fillStyle   = a.couleur;
        ctx.lineWidth   = 2;
        ctx.globalAlpha = 0.85;
        const pad = 8;
        const w   = ctx.measureText(a.texte).width + pad * 2;
        const h   = a.taille + pad * 2;
        ctx.strokeRect(a.x, a.y - a.taille, w, h);
        ctx.fillText(a.texte, a.x + pad, a.y + pad / 2);
        break;
      }

      case 'surligner':
        ctx.fillStyle   = a.couleur;
        ctx.globalAlpha = 0.35;
        ctx.fillRect(a.x, a.y, a.largeur, a.hauteur);
        break;

      case 'couvrir':
        // Rectangle blanc pour couvrir l'ancien texte
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(a.x, a.y, a.largeur, a.hauteur);
        // Nouveau texte par-dessus
        if (a.texte) {
          ctx.font      = `${a.taille}px Arial`;
          ctx.fillStyle = a.couleur;
          ctx.fillText(a.texte, a.x + 2, a.y + a.hauteur - 4);
        }
        break;

      default:
        break;
    }
    ctx.restore();
  }, []);

  // ── Redessiner toutes les annotations de la page courante ───────
  const redessinerOverlay = useCallback(() => {
    const canvas = overlayRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const annos = annotations[page] || [];
    annos.forEach(a => dessinerAnnotation(ctx, a));
  }, [annotations, page, dessinerAnnotation]);

  // ── Chargement PDF ──────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    const token = localStorage.getItem('token');

    fetch(`${API_URL}/documents/${docId}/fichier`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.arrayBuffer())
      .then(async buf => {
        if (cancelled) return;
        const pdfjsLib = await import('pdfjs-dist');
        const workerUrl = (await import('pdfjs-dist/build/pdf.worker.mjs?url')).default;
        pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
        const doc = await pdfjsLib.getDocument({ data: buf }).promise;
        if (cancelled) return;
        setPdfDoc(doc);
        setTotal(doc.numPages);
        setLoading(false);
      })
      .catch(() => setLoading(false));

    return () => { cancelled = true; };
  }, [docId]);

  // ── Rendu page PDF ──────────────────────────────────────────────
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    if (renderRef.current) renderRef.current.cancel?.();

    pdfDoc.getPage(page).then(p => {
      if (cancelled) return;
      const viewport = p.getViewport({ scale });
      const canvas   = canvasRef.current;
      canvas.width   = viewport.width;
      canvas.height  = viewport.height;
      // Synchroniser overlay
      if (overlayRef.current) {
        overlayRef.current.width  = viewport.width;
        overlayRef.current.height = viewport.height;
      }
      const task = p.render({ canvasContext: canvas.getContext('2d'), viewport });
      renderRef.current = task;
      task.promise.then(() => { if (!cancelled) redessinerOverlay(); }).catch(() => {});
    });

    return () => { cancelled = true; };
  }, [pdfDoc, page, scale, redessinerOverlay]);

  useEffect(() => { redessinerOverlay(); }, [redessinerOverlay]);

  // ── Coordonnées relatives au canvas ────────────────────────────
  const getCoordsOverlay = (e) => {
    const rect = overlayRef.current.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (overlayRef.current.width  / rect.width),
      y: (e.clientY - rect.top)  * (overlayRef.current.height / rect.height),
    };
  };

  // ── Ajout annotation ────────────────────────────────────────────
  const ajouterAnnotation = (anno) => {
    setAnnotations(prev => ({
      ...prev,
      [page]: [...(prev[page] || []), anno],
    }));
  };

  // ── Gestion clic sur overlay ────────────────────────────────────
  const handleOverlayClick = (e) => {
    if (outil === 'signature') return; // géré par mousedown/up
    const { x, y } = getCoordsOverlay(e);

    if (outil === 'texte' || outil === 'couvrir') {
      setInputPos({ x, y });
      setInputVal('');
      setTimeout(() => inputRef.current?.focus(), 50);
      return;
    }

    if (outil === 'tampon') {
      const label = TAMPONS[0]; // défaut : Approuvé
      ajouterAnnotation({ type: 'tampon', x, y, texte: typeof label === 'function' ? label() : label, couleur, taille });
    }
  };

  // ── Validation saisie texte ─────────────────────────────────────
  const validerTexte = () => {
    if (!inputPos || !inputVal.trim()) { setInputPos(null); return; }
    if (outil === 'couvrir') {
      // On estime la largeur du texte couvert
      const largeurEst = Math.max(inputVal.length * taille * 0.6, 60);
      ajouterAnnotation({ type: 'couvrir', x: inputPos.x, y: inputPos.y - taille, largeur: largeurEst, hauteur: taille + 8, texte: inputVal, couleur, taille });
    } else {
      ajouterAnnotation({ type: 'texte', x: inputPos.x, y: inputPos.y, texte: inputVal, couleur, taille });
    }
    setInputPos(null);
    setInputVal('');
  };

  // ── Signature : dessin libre ────────────────────────────────────
  const handleMouseDown = (e) => {
    if (outil !== 'signature') return;
    setDessin(true);
    const { x, y } = getCoordsOverlay(e);
    setCheminActuel([{ x, y }]);
  };

  const handleMouseMove = (e) => {
    if (!dessin || outil !== 'signature') return;
    const { x, y } = getCoordsOverlay(e);
    setCheminActuel(prev => {
      const next = [...prev, { x, y }];
      // Dessin temps réel
      const ctx = overlayRef.current?.getContext('2d');
      if (ctx && prev.length > 0) {
        ctx.strokeStyle = couleur;
        ctx.lineWidth   = 2;
        ctx.lineCap     = 'round';
        ctx.beginPath();
        ctx.moveTo(prev[prev.length - 1].x, prev[prev.length - 1].y);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
      return next;
    });
  };

  const handleMouseUp = () => {
    if (!dessin) return;
    setDessin(false);
    if (cheminActuel.length > 1) {
      ajouterAnnotation({ type: 'signature', chemin: cheminActuel, couleur });
    }
    setCheminActuel([]);
  };

  // ── Surlignage : drag ───────────────────────────────────────────
  const surlignerRef = useRef(null);

  const handleSurlignerDown = (e) => {
    if (outil !== 'surligner') return;
    const { x, y } = getCoordsOverlay(e);
    surlignerRef.current = { x, y };
  };

  const handleSurlignerUp = (e) => {
    if (outil !== 'surligner' || !surlignerRef.current) return;
    const { x, y } = getCoordsOverlay(e);
    const sx = surlignerRef.current;
    ajouterAnnotation({
      type: 'surligner',
      x: Math.min(sx.x, x), y: Math.min(sx.y, y),
      largeur:  Math.abs(x - sx.x),
      hauteur:  Math.abs(y - sx.y) || taille,
      couleur: '#facc15',
    });
    surlignerRef.current = null;
  };

  // ── Annuler dernière annotation ─────────────────────────────────
  const annuler = () => {
    setAnnotations(prev => {
      const annos = [...(prev[page] || [])];
      annos.pop();
      return { ...prev, [page]: annos };
    });
  };

  // ── Export PDF final avec pdf-lib ───────────────────────────────
  const handleSave = async () => {
    setSaving(true);
    try {
      const { PDFDocument, rgb, StandardFonts } = await import('pdf-lib');
      const token  = localStorage.getItem('token');

      const resp   = await fetch(`${API_URL}/documents/${docId}/fichier`, { headers: { Authorization: `Bearer ${token}` } });
      const buf    = await resp.arrayBuffer();
      const pdfLib = await PDFDocument.load(buf);
      const font   = await pdfLib.embedFont(StandardFonts.Helvetica);
      const pages  = pdfLib.getPages();

      for (const [pageNum, annos] of Object.entries(annotations)) {
        const pdfPage  = pages[Number(pageNum) - 1];
        if (!pdfPage) continue;
        const { width, height } = pdfPage.getSize();

        // Facteur de conversion canvas → PDF
        const pdfJsPage = await pdfDoc.getPage(Number(pageNum));
        const vp        = pdfJsPage.getViewport({ scale });
        const fx = width  / vp.width;
        const fy = height / vp.height;

        for (const a of annos) {
          const hexToRgb = (hex) => {
            const r = parseInt(hex.slice(1,3),16)/255;
            const g = parseInt(hex.slice(3,5),16)/255;
            const b = parseInt(hex.slice(5,7),16)/255;
            return rgb(r, g, b);
          };
          const col = hexToRgb(a.couleur || '#000000');

          switch (a.type) {
            case 'texte':
              pdfPage.drawText(a.texte, {
                x:    a.x * fx,
                y:    height - a.y * fy,
                size: a.taille * fx,
                font, color: col,
              });
              break;

            case 'tampon':
              pdfPage.drawRectangle({
                x:           a.x * fx,
                y:           height - (a.y + 4) * fy,
                width:       (a.texte.length * a.taille * 0.6 + 16) * fx,
                height:      (a.taille + 16) * fy,
                borderColor: col,
                borderWidth: 1.5,
                opacity:     0.85,
              });
              pdfPage.drawText(a.texte, {
                x:    (a.x + 8) * fx,
                y:    height - a.y * fy,
                size: a.taille * fx,
                font, color: col,
              });
              break;

            case 'couvrir':
              pdfPage.drawRectangle({
                x:      a.x * fx,
                y:      height - (a.y + a.hauteur) * fy,
                width:  a.largeur * fx,
                height: a.hauteur * fy,
                color:  rgb(1, 1, 1),
              });
              if (a.texte) {
                pdfPage.drawText(a.texte, {
                  x:    (a.x + 2) * fx,
                  y:    height - (a.y + a.hauteur - 4) * fy,
                  size: a.taille * fx,
                  font, color: col,
                });
              }
              break;

            case 'surligner':
              pdfPage.drawRectangle({
                x:      a.x * fx,
                y:      height - (a.y + a.hauteur) * fy,
                width:  a.largeur * fx,
                height: a.hauteur * fy,
                color:  rgb(0.98, 0.8, 0.08),
                opacity: 0.35,
              });
              break;

            case 'signature':
              if (!a.chemin?.length) break;
              for (let i = 1; i < a.chemin.length; i++) {
                const p1 = a.chemin[i - 1];
                const p2 = a.chemin[i];
                pdfPage.drawLine({
                  start: { x: p1.x * fx, y: height - p1.y * fy },
                  end:   { x: p2.x * fx, y: height - p2.y * fy },
                  thickness: 1.5,
                  color: col,
                });
              }
              break;

            default:
              break;
          }
        }
      }

      const pdfBytes = await pdfLib.save();
      const blob     = new Blob([pdfBytes], { type: 'application/pdf' });
      const fichier  = new File([blob], nomFichier, { type: 'application/pdf' });
      await onSave(fichier);
    } catch (err) {
      console.error('Erreur export PDF:', err);
      alert('Erreur lors de la sauvegarde du PDF');
    } finally {
      setSaving(false);
    }
  };

  // ── Curseur selon outil ─────────────────────────────────────────
  const curseurs = { texte: 'text', signature: 'crosshair', tampon: 'copy', surligner: 'crosshair', couvrir: 'text' };

  return (
    <div className="editeur-overlay">
      <div className="editeur-container">

        {/* Barre haute */}
        <div className="editeur-topbar">
          <span className="editeur-nom">{nomFichier}</span>
          <div className="editeur-nav">
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1}>‹</button>
            <span>Page {page} / {total}</span>
            <button onClick={() => setPage(p => Math.min(total, p + 1))} disabled={page >= total}>›</button>
          </div>
          <div className="editeur-zoom">
            <button onClick={() => setScale(s => Math.max(0.5, s - 0.25))}>−</button>
            <span>{Math.round(scale * 100)}%</span>
            <button onClick={() => setScale(s => Math.min(3, s + 0.25))}>+</button>
          </div>
          <button className="editeur-close" onClick={onClose}>×</button>
        </div>

        <div className="editeur-body">
          {/* Barre outils gauche */}
          <div className="editeur-toolbar">
            {OUTILS.map(o => (
              <button
                key={o.id}
                className={`editeur-tool${outil === o.id ? ' active' : ''}`}
                onClick={() => { setOutil(o.id); setInputPos(null); }}
                title={o.label}
              >
                <span className="editeur-tool-icon">{o.icon}</span>
                <span className="editeur-tool-label">{o.label}</span>
              </button>
            ))}

            <div className="editeur-sep" />

            {/* Tampon rapide */}
            {outil === 'tampon' && (
              <div className="editeur-tampons">
                {TAMPONS.map((t, i) => {
                  const label = typeof t === 'function' ? t() : t;
                  return (
                    <button key={i} className="editeur-tampon-btn"
                      onClick={() => {
                        // Placer au centre de la page visible
                        const canvas = overlayRef.current;
                        if (!canvas) return;
                        ajouterAnnotation({ type: 'tampon', x: 80, y: 80 + i * 50, texte: label, couleur, taille });
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="editeur-sep" />

            <label className="editeur-lbl">Couleur</label>
            <input type="color" value={couleur} onChange={e => setCouleur(e.target.value)} className="editeur-color" />

            <label className="editeur-lbl">Taille</label>
            <input type="range" min={8} max={48} value={taille} onChange={e => setTaille(Number(e.target.value))} className="editeur-range" />
            <span className="editeur-lbl">{taille}px</span>

            <div className="editeur-sep" />

            <button className="editeur-undo" onClick={annuler} title="Annuler dernière annotation">Annuler dernière</button>
          </div>

          {/* Zone PDF */}
          <div className="editeur-pdf-zone">
            {loading && <p className="editeur-loading">Chargement…</p>}
            <div className="editeur-canvas-wrap" style={{ position: 'relative', display: 'inline-block' }}>
              <canvas ref={canvasRef} className="editeur-canvas-pdf" />
              <canvas
                ref={overlayRef}
                className="editeur-canvas-overlay"
                style={{ cursor: curseurs[outil] || 'default' }}
                onClick={handleOverlayClick}
                onMouseDown={(e) => { handleMouseDown(e); handleSurlignerDown(e); }}
                onMouseMove={handleMouseMove}
                onMouseUp={(e) => { handleMouseUp(); handleSurlignerUp(e); }}
                onMouseLeave={handleMouseUp}
              />

              {/* Input texte inline */}
              {inputPos && (
                <input
                  ref={inputRef}
                  className="editeur-inline-input"
                  style={{
                    left:     inputPos.x,
                    top:      inputPos.y - taille,
                    fontSize: taille,
                    color:    couleur,
                  }}
                  value={inputVal}
                  onChange={e => setInputVal(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') validerTexte(); if (e.key === 'Escape') setInputPos(null); }}
                  onBlur={validerTexte}
                  placeholder={outil === 'couvrir' ? 'Nouveau texte…' : 'Texte…'}
                />
              )}
            </div>
          </div>
        </div>

        {/* Barre basse */}
        <div className="editeur-bottombar">
          <span className="editeur-hint">
            {outil === 'texte'     && 'Cliquez pour placer du texte · Entrée pour valider'}
            {outil === 'signature' && 'Maintenez le clic et dessinez votre signature'}
            {outil === 'tampon'    && 'Cliquez sur un tampon pour le placer · ou cliquez sur le PDF'}
            {outil === 'surligner' && 'Cliquez-glissez pour surligner une zone'}
            {outil === 'couvrir'   && 'Cliquez sur le texte à corriger · tapez le nouveau texte'}
          </span>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="editeur-btn-cancel" onClick={onClose}>Annuler</button>
            <button className="editeur-btn-save" onClick={handleSave} disabled={saving}>
              {saving ? 'Sauvegarde…' : 'Sauvegarder'}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}

export default EditeurPDF;