import { useState, useRef, useEffect, useCallback } from "react";
import { MIN_ZOOM, MAX_ZOOM } from "../hooks/usePdfCrop";
import {
  ZONE_SUGGESTIONS,
  mesuresPourTypologie,
  mesuresActivesAvecCouvertine,
  valeurMesurePrecalculee,
  construireMesuresFinales,
} from "../utils/mesuresTypologies";

const CLOSE_RADIUS = 2;
const MIN_SIZE = 2;

function ZoneNomCombo({ inputRef, value, onChange, placeholder }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  const filtered = ZONE_SUGGESTIONS.filter(s =>
    !value || s.toLowerCase().includes(value.toLowerCase())
  );

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  return (
    <div ref={wrapRef} style={{ position: 'relative', marginBottom: 8 }}>
      <input
        ref={inputRef}
        value={value}
        onChange={e => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }}
        placeholder={placeholder}
        style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #d1d5db', borderRadius: 5, padding: '6px 8px', fontSize: 12, outline: 'none' }}
      />
      {open && filtered.length > 0 && (
        <ul style={{
          position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 300,
          background: '#fff', border: '1px solid #d1d5db', borderRadius: 5,
          margin: 0, padding: 0, listStyle: 'none', maxHeight: 180, overflowY: 'auto',
          boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
        }}>
          {filtered.map(s => (
            <li
              key={s}
              onMouseDown={() => { onChange(s); setOpen(false); }}
              style={{ padding: '6px 10px', fontSize: 12, cursor: 'pointer' }}
              onMouseEnter={e => e.currentTarget.style.background = '#f1f5f9'}
              onMouseLeave={e => e.currentTarget.style.background = ''}
            >{s}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function toImgSrc(src) {
  if (!src) return null;
  if (src.startsWith('data:')) return src;
  return `data:image/png;base64,${src}`;
}

const PSE_MIN_ZOOM = 1;
const PSE_MAX_ZOOM = 4;
const PSE_ZOOM_STEP = 0.25;
// ⚡ FIX: zoom de départ pour le tracé des zones. À 100% (ancien défaut), un
// écart de quelques pixels de souris au clic représente une distance réelle
// trop grande (surtout sur les plans peu larges à l'écran), ce qui rend la
// surface calculée sensible à la précision manuelle du tracé (variations de
// plusieurs % observées entre deux tracés identiques à l'œil). Démarrer à un
// zoom plus élevé réduit mécaniquement cette imprécision : le même écart de
// quelques pixels représente alors une distance réelle bien plus petite.
const PSE_DEFAULT_ZOOM = 2;
// Seuil sous lequel on affiche un avertissement pendant le tracé (n'empêche
// pas de tracer, c'est juste un rappel — l'utilisateur reste libre).
const PSE_PRECISION_WARN_ZOOM = 2;

// FIX: nouveau prop `renderScale` — facteur d'échelle utilisé lors de la
// rasterisation du plan (voir usePdfCrop.js / plan.renderScale). Par défaut 1
// pour compatibilité avec d'anciens plans qui n'ont pas encore cette valeur
// (le calcul restera potentiellement faux pour ceux-là, cf. avertissement
// console émis côté usePdfCrop.js).
function PlanSituationEditor({ imageSrc, zones, onChange, renderScale = 1, pdfWidthPt = null, pdfHeightPt = null, echelleGlobale = '' }) {
  const containerRef = useRef(null);
  const wrapperRef   = useRef(null);
  const imgRef       = useRef(null);
  const [points,   setPoints]   = useState([]);
  const [mousePos, setMousePos] = useState(null);
  const [zoom, setZoom] = useState(PSE_DEFAULT_ZOOM);
  const [pan,  setPan]  = useState({ x: 0, y: 0 });
  const panRef = useRef({ active: false, startX: 0, startY: 0, startPanX: 0, startPanY: 0, moved: false });

  const clampPseZoom = (z) => Math.min(PSE_MAX_ZOOM, Math.max(PSE_MIN_ZOOM, z));

  const zoomAt = useCallback((newZoomRaw, clientX, clientY) => {
    const img = imgRef.current;
    if (!img) return;
    const newZoom = clampPseZoom(newZoomRaw);
    setZoom((oldZoom) => {
      if (newZoom === oldZoom) return oldZoom;
      const rect = img.getBoundingClientRect();
      if (!rect.width) return newZoom;
      const fx = (clientX - rect.left) / rect.width;
      const fy = (clientY - rect.top)  / rect.height;
      const ratio = newZoom / oldZoom;
      const newLeft = clientX - fx * rect.width  * ratio;
      const newTop  = clientY - fy * rect.height * ratio;
      setPan((p) => ({ x: p.x + (newLeft - rect.left), y: p.y + (newTop - rect.top) }));
      return newZoom;
    });
  }, []);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? PSE_ZOOM_STEP : -PSE_ZOOM_STEP;
      setZoom((z) => { const next = clampPseZoom(z + delta); if (next !== z) zoomAt(next, e.clientX, e.clientY); return z; });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const toPercent = (clientX, clientY) => {
    const rect = (imgRef.current || containerRef.current).getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width)  * 100)),
      y: Math.max(0, Math.min(100, ((clientY - rect.top)  / rect.height) * 100)),
    };
  };

  const polyBB = (pts) => {
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
  };

  const [pendingPts,  setPendingPts]  = useState(null);
  const [nomInput,    setNomInput]    = useState('');
  const [echelle,     setEchelle]     = useState('');
  const [geo,         setGeo]         = useState(null);
  const [mesures,     setMesures]     = useState({});
  const [mesuresRetirees, setMesuresRetirees] = useState([]);
  // Couvertine ajoutée manuellement via le menu déroulant, disponible pour
  // n'importe quelle typologie (voir COUVERTINE_ACCESSOIRE plus haut).
  const [couvertineActive, setCouvertineActive] = useState(false);
  // Zone actuellement survolée : ses détails (nom, surface, périmètre) et le
  // bouton de suppression ne s'affichent que pendant ce survol, plutôt
  // qu'en permanence sur le plan.
  const [hoveredZoneId, setHoveredZoneId] = useState(null);
  const nomRef = useRef(null);

  // 1 point PDF = 1/72 pouce = 2.54/72 cm = 0.02540/72 m
  const PDF_PT_TO_M = 0.0254 / 72;

  const calculerGeo = (pts, echelleVal) => {
    const num = parseFloat(echelleVal.replace(',', '.'));
    if (!pts || pts.length < 3 || isNaN(num) || num <= 0) return null;
    const el = imgRef.current;
    if (!el) return null;
    const imgNatW = el.naturalWidth;
    const imgNatH = el.naturalHeight;
    if (!imgNatW || !imgNatH) return null;
    // pdfWidthPt = dimensions réelles du PDF en points (scale=1), stockées à l'import.
    // Fallback : imgNatW / renderScale (renderScale = scale utilisé pour rasteriser l'image).
    // Les deux donnent la même valeur quand renderScale est correct.
    // Note : imgW (getBoundingClientRect) s'annule dans le calcul car toPercent
    // utilise le même référentiel — on travaille directement en pixels natifs.
    const pdfW = pdfWidthPt  || (renderScale > 0 ? imgNatW / renderScale : imgNatW);
    const pdfH = pdfHeightPt || (renderScale > 0 ? imgNatH / renderScale : imgNatH);
    // Conversion : % de l'image → mètres réels
    // (p.x/100) * pdfW * PDF_PT_TO_M * echelle
    const fx = pdfW * PDF_PT_TO_M * num / 100;
    const fy = pdfH * PDF_PT_TO_M * num / 100;
    const converted = pts.map(p => ({ x: p.x * fx, y: p.y * fy }));
    let aire = 0;
    for (let i = 0; i < converted.length; i++) {
      const j = (i + 1) % converted.length;
      aire += converted[i].x * converted[j].y - converted[j].x * converted[i].y;
    }
    let perimetre = 0;
    for (let i = 0; i < converted.length; i++) {
      const j = (i + 1) % converted.length;
      const dx = converted[j].x - converted[i].x, dy = converted[j].y - converted[i].y;
      perimetre += Math.sqrt(dx * dx + dy * dy);
    }
    return { surface: Math.round(Math.abs(aire) / 2 * 100) / 100, perimetre: Math.round(perimetre * 100) / 100 };
  };

  const handleEchelle = (val) => {
    setEchelle(val);
    if (pendingPts) setGeo(calculerGeo(pendingPts.pts, val));
  };

  const closePoly = (pts) => {
    const bb = polyBB(pts);
    if (bb.width > MIN_SIZE && bb.height > MIN_SIZE) {
      setPendingPts({ pts, bb });
      setNomInput('');
      const initEch = echelleGlobale || '';
      setEchelle(initEch);
      setGeo(initEch ? calculerGeo(pts, initEch) : null);
      setMesures({});
      setMesuresRetirees([]);
      setCouvertineActive(false);
      setTimeout(() => nomRef.current?.focus(), 50);
    }
    setPoints([]);
    setMousePos(null);
  };

  const confirmZone = useCallback(() => {
    if (!pendingPts) return;
    const { pts, bb } = pendingPts;
    const surface   = geo?.surface   ?? null;
    const perimetre = geo?.perimetre ?? null;

    const mesuresFinales = construireMesuresFinales(nomInput, geo, mesures, mesuresRetirees, couvertineActive);

    onChange([...zones, { id: Date.now(), numero: zones.length + 1, nom: nomInput.trim() || `Zone ${zones.length + 1}`, surface, perimetre, mesures: mesuresFinales, points: pts, ...bb }]);
    setPendingPts(null);
    setNomInput('');
    setEchelle('');
    setGeo(null);
    setMesures({});
    setMesuresRetirees([]);
    setCouvertineActive(false);
  }, [couvertineActive, geo, mesures, mesuresRetirees, nomInput, onChange, pendingPts, zones]);

  const handleWrapperMouseDown = (e) => {
    if (pendingPts) return;
    if (e.target.closest('.ps-delete-btn') || e.target.closest('.ps-zone-marker') || e.target.closest('.ps-zone-tooltip')) return;
    panRef.current = { active: true, startX: e.clientX, startY: e.clientY, startPanX: pan.x, startPanY: pan.y, moved: false };
  };

  const handleWrapperMouseMove = (e) => {
    if (panRef.current.active && zoom > 1) {
      const dx = e.clientX - panRef.current.startX;
      const dy = e.clientY - panRef.current.startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) panRef.current.moved = true;
      setPan({ x: panRef.current.startPanX + dx, y: panRef.current.startPanY + dy });
    }
    handleMouseMove(e);
  };

  const handleWrapperMouseUp = () => { panRef.current.active = false; };

  const handleClick = (e) => {
    if (pendingPts) return;
    if (e.target.closest('.ps-delete-btn') || e.target.closest('.ps-zone-marker') || e.target.closest('.ps-zone-tooltip')) return;
    if (panRef.current.moved) { panRef.current.moved = false; return; }
    e.stopPropagation();
    const pos = toPercent(e.clientX, e.clientY);
    if (points.length >= 3) {
      const dx = pos.x - points[0].x, dy = pos.y - points[0].y;
      if (Math.sqrt(dx*dx + dy*dy) < CLOSE_RADIUS) {
        closePoly(points);
        return;
      }
    }
    setPoints(prev => [...prev, pos]);
  };

  const handleDblClick = (e) => {
    if (pendingPts) return;
    if (points.length < 3) return;
    e.stopPropagation();
    closePoly(points);
  };

  const handleMouseMove = (e) => {
    if (points.length === 0) return;
    setMousePos(toPercent(e.clientX, e.clientY));
  };

  const deleteZone = (id) => {
    setHoveredZoneId((h) => (h === id ? null : h));
    onChange(zones.filter(z => z.id !== id).map((z, i) => ({ ...z, numero: i + 1 })));
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') { setPoints([]); setMousePos(null); setPendingPts(null); setEchelle(''); setGeo(null); setMesuresRetirees([]); setCouvertineActive(false); }
      if (e.key === 'Enter' && pendingPts) confirmZone();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmZone, pendingPts, nomInput]);

  const toSvgPts = (pts) => pts.map(p => `${p.x},${p.y}`).join(' ');

  // FIX: avertissement non bloquant si l'utilisateur trace à un zoom jugé
  // insuffisant pour une précision fiable.
  const precisionFaible = zoom < PSE_PRECISION_WARN_ZOOM;

  const hoveredZone = hoveredZoneId ? zones.find(z => z.id === hoveredZoneId) : null;

  return (
    <div ref={wrapperRef} style={{ position: 'relative', overflow: 'hidden', userSelect: 'none', cursor: zoom > 1 ? 'grab' : 'crosshair', flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      onClick={handleClick}
      onDoubleClick={handleDblClick}
      onMouseDown={handleWrapperMouseDown}
      onMouseMove={handleWrapperMouseMove}
      onMouseUp={handleWrapperMouseUp}
      onMouseLeave={handleWrapperMouseUp}
    >
      <div style={{ position: 'absolute', top: 8, right: 8, zIndex: 20, display: 'flex', alignItems: 'center', gap: 4, background: 'rgba(255,255,255,0.92)', borderRadius: 7, padding: '3px 6px', boxShadow: '0 1px 4px rgba(0,0,0,0.13)', fontSize: 12 }}>
        <button type="button" onClick={(e) => { e.stopPropagation(); const r = wrapperRef.current?.getBoundingClientRect(); if (r) zoomAt(clampPseZoom(zoom - PSE_ZOOM_STEP), r.left + r.width/2, r.top + r.height/2); }} disabled={zoom <= PSE_MIN_ZOOM} style={{ cursor: 'pointer', border: 'none', background: 'none', fontWeight: 700, fontSize: 14 }}>-</button>
        <span style={{ minWidth: 36, textAlign: 'center', color: precisionFaible ? '#b45309' : undefined, fontWeight: precisionFaible ? 700 : undefined }}>{Math.round(zoom * 100)}%</span>
        <button type="button" onClick={(e) => { e.stopPropagation(); const r = wrapperRef.current?.getBoundingClientRect(); if (r) zoomAt(clampPseZoom(zoom + PSE_ZOOM_STEP), r.left + r.width/2, r.top + r.height/2); }} disabled={zoom >= PSE_MAX_ZOOM} style={{ cursor: 'pointer', border: 'none', background: 'none', fontWeight: 700, fontSize: 14 }}>+</button>
        {(Math.round(zoom * 100) !== Math.round(PSE_DEFAULT_ZOOM * 100) || pan.x !== 0 || pan.y !== 0) && <button type="button" onClick={(e) => { e.stopPropagation(); setZoom(PSE_DEFAULT_ZOOM); setPan({ x: 0, y: 0 }); }} style={{ cursor: 'pointer', border: 'none', background: 'none', fontSize: 12 }}>Reset</button>}
      </div>
      {precisionFaible && (
        <div
          style={{
            position: 'absolute', top: 8, left: 8, zIndex: 20,
            background: 'rgba(255,251,235,0.95)', color: '#92400e',
            border: '1px solid #fbbf24', borderRadius: 6,
            padding: '4px 9px', fontSize: 11, fontWeight: 600,
            pointerEvents: 'none', maxWidth: 220,
          }}
        >
          Zoom faible : cliquez sur « + » pour un tracé plus précis
        </div>
      )}
      <div ref={containerRef} style={{ display: 'inline-block', position: 'relative', transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: '0 0' }}>
      <img ref={imgRef} src={toImgSrc(imageSrc)} alt="plan" style={{ display: 'block', maxWidth: '100%', maxHeight: '75vh' }} draggable={false} />
      <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none' }} viewBox="0 0 100 100" preserveAspectRatio="none">
        {zones.map(z => (
          <polygon key={z.id} points={toSvgPts(z.points)}
            fill="rgba(59,130,246,0.15)" stroke="#3b82f6" strokeWidth="0.15" style={{ pointerEvents: 'none' }} />
        ))}
        {points.length > 0 && (
          <>
            <polyline points={toSvgPts(mousePos ? [...points, mousePos] : points)}
              fill="none" stroke="#3b82f6" strokeWidth="0.15" strokeDasharray="1 0.5" />
            <circle cx={points[0].x} cy={points[0].y} r="0.4" fill="#3b82f6" />
          </>
        )}
      </svg>

      {/* Marqueurs de zones — un simple point ; le détail (nom, surface,
          périmètre) et le bouton supprimer n'apparaissent qu'au survol,
          dans la tooltip flottante ci-dessous, pour ne pas encombrer le
          plan pendant le tracé. */}
      {zones.map(z => {
        const cx = z.x + z.width / 2;
        const cy = z.y + z.height / 2;
        return (
          <span
            key={`mark-${z.id}`}
            className="ps-zone-marker"
            onMouseEnter={() => setHoveredZoneId(z.id)}
            onMouseLeave={() => setHoveredZoneId((h) => (h === z.id ? null : h))}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'absolute', left: `${cx}%`, top: `${cy}%`,
              transform: 'translate(-50%, -50%)',
              width: 10, height: 10, borderRadius: '50%',
              background: 'linear-gradient(135deg, #3b82f6, #1d4ed8)',
              boxShadow: hoveredZoneId === z.id
                ? '0 2px 7px rgba(15,23,42,0.32), 0 0 0 2px rgba(255,255,255,0.95)'
                : '0 1px 3px rgba(15,23,42,0.28), 0 0 0 2px rgba(255,255,255,0.9)',
              cursor: 'pointer',
              pointerEvents: 'all',
              zIndex: hoveredZoneId === z.id ? 61 : 40,
              transition: 'box-shadow 0.12s ease',
            }}
          />
        );
      })}

      {hoveredZone && (
        <div
          className="ps-zone-tooltip"
          onMouseEnter={() => setHoveredZoneId(hoveredZone.id)}
          onMouseLeave={() => setHoveredZoneId(null)}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            left: `${hoveredZone.x + hoveredZone.width / 2}%`,
            top: `${hoveredZone.y}%`,
            transform: 'translate(-50%, calc(-100% - 9px))',
            background: '#ffffff', borderRadius: 8, padding: '7px 10px',
            boxShadow: '0 4px 16px rgba(15,23,42,0.16), 0 1px 3px rgba(15,23,42,0.08)',
            fontSize: 11, zIndex: 200, minWidth: 120, whiteSpace: 'nowrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <strong style={{ color: '#1d4ed8', fontSize: 12 }}>
              {hoveredZone.numero}{hoveredZone.nom ? ` — ${hoveredZone.nom}` : ''}
            </strong>
            <button className="ps-delete-btn" type="button" onClick={(e) => { e.stopPropagation(); deleteZone(hoveredZone.id); }}
              style={{ background: '#ef4444', border: 'none', borderRadius: 3, color: '#fff', fontSize: 9, fontWeight: 700, cursor: 'pointer', padding: '1px 5px', lineHeight: '14px', flexShrink: 0 }}>
              ✕
            </button>
          </div>
          {(hoveredZone.surface != null || hoveredZone.perimetre != null) && (
            <div style={{ marginTop: 3, color: '#475569', fontSize: 10 }}>
              {hoveredZone.surface != null ? `${hoveredZone.surface} m²` : ''}{hoveredZone.surface != null && hoveredZone.perimetre != null ? ' · ' : ''}{hoveredZone.perimetre != null ? `${hoveredZone.perimetre} ml` : ''}
            </div>
          )}
        </div>
      )}

      {points.length > 0 && (
        <div style={{ position: 'absolute', bottom: 8, left: '50%', transform: 'translateX(-50%)', background: 'rgba(30,42,58,0.85)', color: '#fff', fontSize: 11, borderRadius: 6, padding: '4px 10px', pointerEvents: 'none' }}>
          {points.length} point{points.length > 1 ? 's' : ''} — double-clic ou clic sur le 1er point pour fermer
        </div>
      )}
      </div>
      {pendingPts && (
        <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', background: '#fff', border: '1px solid #d1d5db', borderRadius: 8, boxShadow: '0 6px 20px rgba(0,0,0,0.18)', padding: '14px 16px', zIndex: 200, minWidth: 240 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#1e2a3a', marginBottom: 8 }}>Renseigner la zone</div>
          <ZoneNomCombo
            inputRef={nomRef}
            value={nomInput}
            onChange={setNomInput}
            placeholder={`Zone ${zones.length + 1}`}
          />
          <div style={{ marginBottom: 10 }}>
            <input
              type="text"
              inputMode="decimal"
              value={echelle}
              onChange={e => handleEchelle(e.target.value)}
              placeholder="Échelle (ex: 100 pour 1:100)"
              style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #d1d5db', borderRadius: 5, padding: '6px 8px', fontSize: 12, outline: 'none' }}
            />
            {geo && (
              <div style={{ marginTop: 4, fontSize: 11, color: '#0369a1', background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 5, padding: '3px 8px', display: 'flex', gap: 10 }}>
                <span>Surface : <strong>{geo.surface} m²</strong></span>
                <span>Périmètre : <strong>{geo.perimetre} ml</strong></span>
              </div>
            )}
          </div>

          {/* Métrés et coefficients + ajout d'accessoire — la Couvertine est
              toujours proposable dans le menu déroulant, quelle que soit la
              typologie choisie (voir mesuresActivesAvecCouvertine). */}
          {(() => {
            const actives = mesuresActivesAvecCouvertine(nomInput, mesuresRetirees, couvertineActive);
            const optionsAjout = [
              ...mesuresPourTypologie(nomInput)
                .filter(([cle]) => mesuresRetirees.includes(cle) && cle !== 'surfaceCourante')
                .map(([cle, label]) => ({ cle, label })),
              ...(!actives.some(([cle]) => cle === 'mlCouvertine')
                ? [{ cle: 'mlCouvertine', label: 'Couvertine' }]
                : []),
            ];
            if (actives.length === 0 && optionsAjout.length === 0) return null;
            return (
              <div style={{ marginBottom: 10, padding: '8px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 6 }}>
                {actives.length > 0 && (
                  <>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 6 }}>Métrés et coefficients</div>
                    {actives.map(([cle, label, unite, coefficient, parent]) => (
                      <div key={cle} style={{ display: 'grid', gridTemplateColumns: '1fr 62px 74px 20px', gap: 5, alignItems: 'center', marginBottom: 4 }}>
                        <label style={{ fontSize: 11, color: '#334155', paddingLeft: parent ? 12 : 0 }}>{label}{cle === 'surfaceCourante' ? ' *' : ''}</label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={mesures[cle] ?? (unite === 'ml' || unite === 'm²' ? valeurMesurePrecalculee(unite, geo) : '')}
                          readOnly={unite === 'ml' || unite === 'm²'}
                          onChange={e => setMesures(prev => ({ ...prev, [cle]: e.target.value }))}
                          placeholder={parent || cle === 'hauteur' ? 'À saisir' : 'Valeur'}
                          title={unite === 'ml' || unite === 'm²' ? 'Valeur calculée automatiquement depuis la zone' : 'Valeur à saisir manuellement'}
                          style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #cbd5e1', borderRadius: 4, padding: '4px 5px', fontSize: 11 }}
                        />
                        <span style={{ fontSize: 10, color: '#64748b', textAlign: 'right' }}>{parent ? unite : `${unite} · coeff. ${coefficient}`}</span>
                        {cle === 'surfaceCourante' || parent ? <span /> : (
                          <button
                            type="button"
                            title="Retirer cet accessoire"
                            onClick={() => {
                              const estNatif = mesuresPourTypologie(nomInput).some(([c]) => c === cle);
                              if (cle === 'mlCouvertine' && !estNatif) setCouvertineActive(false);
                              else setMesuresRetirees(prev => [...prev, cle]);
                            }}
                            style={{ border: 'none', background: 'none', color: '#dc2626', cursor: 'pointer', fontSize: 14, padding: 0 }}
                          >×</button>
                        )}
                      </div>
                    ))}
                  </>
                )}
                {optionsAjout.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => {
                      if (!e.target.value) return;
                      const estNatif = mesuresPourTypologie(nomInput).some(([c]) => c === e.target.value);
                      if (e.target.value === 'mlCouvertine' && !estNatif) setCouvertineActive(true);
                      else setMesuresRetirees(prev => prev.filter(cle => cle !== e.target.value));
                    }}
                    style={{ marginTop: 4, border: '1px solid #cbd5e1', borderRadius: 4, padding: '4px 6px', fontSize: 11, background: '#fff' }}
                  >
                    <option value="">+ Ajouter un accessoire</option>
                    {optionsAjout.map(({ cle, label }) => <option key={cle} value={cle}>{label}</option>)}
                  </select>
                )}
              </div>
            );
          })()}

          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" onClick={confirmZone} style={{ flex: 1, background: '#1e2a3a', color: '#fff', border: 'none', borderRadius: 5, padding: '6px 0', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>OK</button>
            <button type="button" onClick={() => { setPendingPts(null); setEchelle(''); setGeo(null); setMesures({}); setMesuresRetirees([]); setCouvertineActive(false); }} style={{ flex: 1, background: '#f1f5f9', color: '#475569', border: '1px solid #d1d5db', borderRadius: 5, padding: '6px 0', fontSize: 12, cursor: 'pointer' }}>✕</button>
          </div>
        </div>
      )}
    </div>
  );
}

const BATIMENT_SUGGESTIONS = [
  'Ensemble',
  ...Array.from({ length: 26 }, (_, i) => `Batiment ${String.fromCharCode(65 + i)}`),
];

const NIVEAU_SUGGESTIONS = [
  'Sous-sol 3', 'Sous-sol 2', 'Sous-sol 1',
  'RDC',
  'R+1', 'R+2', 'R+3', 'R+4', 'R+5', 'R+6', 'R+7', 'R+8', 'R+9', 'R+10',
  'Combles', 'Casquette', 'Toiture',
];

const BASE_SUGGESTIONS = {
  batiment: BATIMENT_SUGGESTIONS,
  niveau:   NIVEAU_SUGGESTIONS,
};

// Suggestions = base prédéfinie + valeurs déjà saisies sur les autres plans,
// filtrées par ce que l'utilisateur a tapé.
function AutocompleteCell({ value, field, plans, planId, onChange }) {
  const [open,      setOpen]      = useState(false);
  const [input,     setInput]     = useState(value);
  const [prevValue, setPrevValue] = useState(value);
  const [listPos,   setListPos]   = useState({ top: 0, left: 0, width: 0 });
  const inputRef = useRef(null);
  const listRef  = useRef(null);

  // Resynchronise `input` si `value` change depuis l'extérieur (autre onglet,
  // undo, etc.) — ajusté pendant le rendu plutôt que via un effet, pour
  // éviter un setState synchrone en tête d'effet.
  if (value !== prevValue) {
    setPrevValue(value);
    setInput(value);
  }

  // Ferme si clic en dehors
  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (!inputRef.current?.contains(e.target) && !listRef.current?.contains(e.target))
        setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  // Recalcule la position fixed de la liste à chaque ouverture
  const openList = () => {
    if (inputRef.current) {
      const r = inputRef.current.getBoundingClientRect();
      setListPos({ top: r.bottom + 2, left: r.left, width: Math.max(r.width, 160) });
    }
    setOpen(true);
  };

  const suggestions = [
    ...new Set([
      ...BASE_SUGGESTIONS[field],
      ...plans.filter((p) => p.id !== planId && p[field]).map((p) => p[field]),
    ]),
  ].filter((s) => !input || s.toLowerCase().includes(input.toLowerCase()));

  const commit = (val) => {
    setInput(val);
    setOpen(false);
    onChange(val);
  };

  return (
    <>
      <input
        ref={inputRef}
        className="ac-input"
        value={input}
        placeholder="—"
        onChange={(e) => { setInput(e.target.value); openList(); onChange(e.target.value); }}
        onFocus={openList}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
          if (e.key === 'Enter')  { setOpen(false); onChange(input); }
        }}
      />
      {open && suggestions.length > 0 && (
        <ul
          ref={listRef}
          className="ac-list"
          style={{ position: 'fixed', top: listPos.top, left: listPos.left, width: listPos.width }}
        >
          {suggestions.map((s) => (
            <li key={s} className="ac-item" onMouseDown={() => commit(s)}>{s}</li>
          ))}
        </ul>
      )}
    </>
  );
}

function ProjetFormPlans({
  plans, selectedPlanId, isPreviewOpen, isImportingPlans, importProgress,
  onImport, onPlanChange, onOpenPreview, onClosePreview,
  onDuplicate, onDelete, onMerge,
  echelleGlobale = '', onEchelleGlobaleChange,
  crop: {
    isCropping, cropRect, zoom, pan, rotation,
    previewCanvasRef, cropWrapperRef, zoomWrapperRef,
    startCropping, saveCrop, cancelCrop, removeCrop,
    rotatePlan, rotatePreview, applyRotation,
    isCropValid, handleCropMouseDown, handleCropMouseMove, handleCropMouseUp,
    zoomBy, resetZoom, handlePanMouseDown,
  },
}) {
  const [mergeSelection, setMergeSelection] = useState([]);
  const [mergeMode,      setMergeMode]      = useState(false);
  const [modalTab,       setModalTab]       = useState('crop');

  const selectedPlan    = plans.find((p) => p.id === selectedPlanId);
  const previewImageSrc = selectedPlan?.croppedImage || selectedPlan?.fullPageImage || null;

  const parseSituationZones = (plan) => {
    const raw = plan?.planSituation || plan?.plan_situation;
    if (!raw) return [];
    try { return typeof raw === 'string' ? JSON.parse(raw) : raw; }
    catch { return []; }
  };

  const toggleMergeSelect = (planId) => {
    setMergeSelection((prev) =>
      prev.includes(planId) ? prev.filter((id) => id !== planId) : [...prev, planId]
    );
  };

  const handleMerge = () => {
    if (mergeSelection.length < 2) return;
    onMerge(mergeSelection);
    setMergeSelection([]);
    setMergeMode(false);
  };

  const handleDelete = (planId) => {
    if (!window.confirm("Supprimer cette page ?")) return;
    onDelete(planId);
  };

  return (
    <div className="plans-section">
      <div className="plans-toolbar">
        <label className="btn-import plans-import-btn">
          Importer plan(s)
          <input type="file" accept="application/pdf,.pdf" onChange={onImport} />
        </label>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <label style={{ fontSize: 12, color: '#475569', whiteSpace: 'nowrap' }}>Échelle :</label>
          <input
            type="text"
            inputMode="decimal"
            value={echelleGlobale}
            onChange={e => onEchelleGlobaleChange?.(e.target.value)}
            placeholder="ex: 100"
            title="Échelle commune à tous les plans (ex: 100 pour 1:100)"
            style={{ width: 72, border: '1px solid #d1d5db', borderRadius: 5, padding: '4px 7px', fontSize: 12, outline: 'none' }}
          />
        </div>

        <span className="plans-count">
          {isImportingPlans
            ? importProgress.total > 0
              ? `Génération des images… ${importProgress.current}/${importProgress.total}`
              : "Import en cours..."
            : `${plans.length} page(s)`}
        </span>

        {plans.length >= 2 && (
          <button
            type="button"
            className={`btn-merge-toggle${mergeMode ? " active" : ""}`}
            onClick={() => { setMergeMode((v) => !v); setMergeSelection([]); }}
          >
            {mergeMode ? "Annuler fusion" : "Fusionner pages"}
          </button>
        )}

        {mergeMode && mergeSelection.length >= 2 && (
          <button type="button" className="btn-merge-confirm" onClick={handleMerge}>
            Fusionner {mergeSelection.length} pages
          </button>
        )}
      </div>

      {mergeMode && (
        <p className="merge-hint">
          Cochez les pages à fusionner (dans l'ordre souhaité), puis cliquez sur « Fusionner ».
        </p>
      )}

      <div className="plans-table-wrap">
        <table className="plans-table">
          <thead>
            <tr>
              {mergeMode && <th style={{ width: 32 }}></th>}
              <th>Type</th>
              <th>Désignation</th>
              <th>Bâtiment</th>
              <th>Niveau</th>
              <th style={{ width: 110 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {plans.map((plan) => (
              <tr
                key={plan.id}
                className={[
                  selectedPlanId === plan.id ? "selected-plan-row" : "",
                  mergeMode && mergeSelection.includes(plan.id) ? "merge-selected-row" : "",
                ].join(" ")}
              >
                {mergeMode && (
                  <td style={{ textAlign: "center" }}>
                    <input
                      type="checkbox"
                      checked={mergeSelection.includes(plan.id)}
                      onChange={() => toggleMergeSelect(plan.id)}
                    />
                  </td>
                )}
                <td>
                  <input
                    className="ac-input"
                    value={plan.type || ''}
                    placeholder="—"
                    onChange={(e) => onPlanChange(plan.id, 'type', e.target.value)}
                  />
                </td>
                <td>
                  <button
                    className="designation-preview-btn"
                    type="button"
                    onClick={() => { onOpenPreview(plan.id); setModalTab('crop'); }}
                  >
                    {plan.designation || `Page ${plan.pageNumber}`}
                    {plan.croppedImage ? " ✂︎" : ""}
                    {!plan.croppedImage && plan.fullPageImage ? " 🖼" : ""}
                  </button>
                </td>
                <td>
                  <AutocompleteCell
                    value={plan.batiment}
                    field="batiment"
                    plans={plans}
                    planId={plan.id}
                    onChange={(v) => onPlanChange(plan.id, 'batiment', v)}
                  />
                </td>
                <td>
                  <AutocompleteCell
                    value={plan.niveau}
                    field="niveau"
                    plans={plans}
                    planId={plan.id}
                    onChange={(v) => onPlanChange(plan.id, 'niveau', v)}
                  />
                </td>
                <td>
                  <div className="plan-row-actions">
                    <button
                      type="button"
                      className="pra-btn pra-crop"
                      title="Rogner / Recadrer"
                      onClick={() => { onOpenPreview(plan.id); setModalTab('crop'); }}
                    >
                      ✂︎
                    </button>
                    <button
                      type="button"
                      className="pra-btn pra-rot"
                      title="Rotation 90° gauche"
                      onClick={() => rotatePlan(plan.id, -90)}
                    >
                      ↺
                    </button>
                    <button
                      type="button"
                      className="pra-btn pra-rot"
                      title="Rotation 90° droite"
                      onClick={() => rotatePlan(plan.id, 90)}
                    >
                      ↻
                    </button>
                    <button
                      type="button"
                      className="pra-btn pra-dup"
                      title="Dupliquer"
                      onClick={() => onDuplicate(plan.id)}
                    >
                      ⧉
                    </button>
                    <button
                      type="button"
                      className="pra-btn pra-del"
                      title="Supprimer"
                      onClick={() => handleDelete(plan.id)}
                    >
                      ✕
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modale unifiée : recadrage + zones de situation */}
      {isPreviewOpen && selectedPlan && (() => {
        const situationImageSrc = selectedPlan.croppedImage || selectedPlan.cropped_image || selectedPlan.fullPageImage;
        return (
          <div className="plan-modal" role="dialog" aria-modal="true">
            <div className="plan-modal-bar">
              <div style={{ display: 'flex', gap: 0, marginRight: 12 }}>
                <button
                  type="button"
                  onClick={() => setModalTab('crop')}
                  style={{
                    padding: '4px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer',
                    background: modalTab === 'crop' ? '#1e2a3a' : '#f1f5f9',
                    color: modalTab === 'crop' ? '#fff' : '#475569',
                    border: '1px solid #d1d5db',
                    borderRight: 'none', borderRadius: '6px 0 0 6px',
                  }}
                >✂︎ Recadrage</button>
                <button
                  type="button"
                  onClick={() => setModalTab('zones')}
                  style={{
                    padding: '4px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer',
                    background: modalTab === 'zones' ? '#1e2a3a' : '#f1f5f9',
                    color: modalTab === 'zones' ? '#fff' : '#475569',
                    border: '1px solid #d1d5db',
                    borderRadius: '0 6px 6px 0',
                  }}
                >⬡ Zones ({parseSituationZones(selectedPlan).length})</button>
              </div>
              <strong style={{ flex: 1 }}>{selectedPlan.designation || `Page ${selectedPlan.pageNumber}`}</strong>
              <div className="plan-modal-actions">
                {modalTab === 'crop' && (
                  <>
                    {!isCropping && (
                      <>
                        <button type="button" onClick={startCropping}>
                          {selectedPlan.croppedImage ? "Recadrer à nouveau" : "Recadrer"}
                        </button>
                        <div className="rotation-controls">
                          <button type="button" title="Rotation 90° gauche" onClick={() => rotatePreview(-1)}>↺</button>
                          <span className="rotation-label">{rotation}°</span>
                          <button type="button" title="Rotation 90° droite" onClick={() => rotatePreview(1)}>↻</button>
                          {rotation !== 0 && (
                            <button type="button" className="rotation-apply" onClick={() => applyRotation(selectedPlanId)}>Appliquer</button>
                          )}
                        </div>
                      </>
                    )}
                    {!isCropping && selectedPlan.croppedImage && (
                      <button type="button" onClick={() => removeCrop(selectedPlanId)}>Retirer le recadrage</button>
                    )}
                    {isCropping && (
                      <>
                        <button type="button" onClick={() => saveCrop(selectedPlanId)} disabled={!isCropValid(cropRect)}>Valider le recadrage</button>
                        <button type="button" onClick={cancelCrop}>Annuler</button>
                      </>
                    )}
                    {!isCropping && (
                      <div className="zoom-controls">
                        <button type="button" onClick={() => zoomBy(-1)} disabled={zoom <= MIN_ZOOM}>−</button>
                        <span className="zoom-level">{Math.round(zoom * 100)}%</span>
                        <button type="button" onClick={() => zoomBy(1)} disabled={zoom >= MAX_ZOOM}>+</button>
                        {zoom > 1 && <button type="button" onClick={resetZoom}>Réinitialiser</button>}
                      </div>
                    )}
                  </>
                )}
                {modalTab === 'zones' && (
                  <span style={{ fontSize: 11, color: '#94a3b8' }}>Clic = point · Double-clic ou 1er point = fermer · Échap = annuler · Zoomez pour plus de précision</span>
                )}
                <button type="button" onClick={onClosePreview}>Fermer</button>
              </div>
            </div>

            <div className="plan-modal-body">
              {modalTab === 'crop' && (
                <div className="plan-zoom-wrapper" ref={zoomWrapperRef}>
                  {!isCropping && previewImageSrc ? (
                    <div
                      className="plan-zoom-content"
                      onMouseDown={handlePanMouseDown}
                      style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, cursor: zoom > 1 ? 'grab' : 'default' }}
                    >
                      <img
                        src={previewImageSrc}
                        alt={`Page ${selectedPlan.pageNumber}`}
                        className="plan-cropped-image"
                        draggable={false}
                        style={{ transform: `rotate(${rotation}deg)`, transition: 'transform 0.2s' }}
                      />
                    </div>
                  ) : (
                    <div
                      ref={cropWrapperRef}
                      className="plan-crop-content"
                      onMouseDown={isCropping ? handleCropMouseDown : handlePanMouseDown}
                      onMouseMove={isCropping ? handleCropMouseMove : undefined}
                      onMouseUp={isCropping ? handleCropMouseUp : undefined}
                      style={{
                        transform: isCropping ? 'none' : `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                        cursor: isCropping ? 'crosshair' : zoom > 1 ? 'grab' : 'default',
                      }}
                    >
                      <canvas ref={previewCanvasRef} style={{ display: 'block' }} />
                      {isCropping && cropRect && (
                        <div
                          className="plan-crop-overlay drawing"
                          style={{
                            left: `${cropRect.x * 100}%`, top: `${cropRect.y * 100}%`,
                            width: `${cropRect.w * 100}%`, height: `${cropRect.h * 100}%`,
                          }}
                        />
                      )}
                    </div>
                  )}
                </div>
              )}
              {modalTab === 'zones' && (
                <PlanSituationEditor
                  imageSrc={situationImageSrc}
                  zones={parseSituationZones(selectedPlan)}
                  onChange={(zones) => onPlanChange(selectedPlan.id, 'planSituation', JSON.stringify(zones))}
                  renderScale={selectedPlan.renderScale || 1}
                  pdfWidthPt={selectedPlan.pdfWidthPt || null}
                  pdfHeightPt={selectedPlan.pdfHeightPt || null}
                  echelleGlobale={echelleGlobale}
                />
              )}
            </div>
          </div>
        );
      })()}
    </div>
  ); 
}

export default ProjetFormPlans;