import { useRef, useState, useCallback, useEffect } from "react";
import { ZoneLayer } from "./ZoneLayer";

function toImgSrc(cropped_image) {
  if (!cropped_image) return null;
  if (cropped_image.startsWith("data:")) return cropped_image;
  return `data:image/png;base64,${cropped_image}`;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.25;
const PAN_DRAG_THRESHOLD = 4; // px avant de considérer que c'est un drag et pas un clic

export function PlanViewer({
  planActif,
  annotations = [],
  zones = [],
  zonesSituation = [],
  constatTitre,
  onClickPlan,
  onClickAnno,
  onMoveAnno,
  onDeleteAnno,
  annoSelec,
  modeActif,
  onCreateZone,
  onDeleteZone,
  onCreateAnnotation,
  onClickSituationZone,
  onDeleteSituationZone,
  totalZonesCreees = 0,
  nbZonesMax,
  zonesExistantes = [],
  typologiesExistantes = [],
  echelleGlobale = '',
  onNewTypologie,
}) {
  const imgRef     = useRef(null);
  const wrapperRef = useRef(null);

  // ── Zoom + pan ──────────────────────────────────────────────
  // IMPORTANT : le transform (translate + scale) est appliqué sur
  // .plan-img-container, qui contient à la fois l'image ET les pins.
  // Comme c'est le MÊME bloc qui est transformé, image et pins
  // bougent et zooment ensemble, toujours parfaitement alignés.
  const [zoom, setZoom] = useState(1);
  const [pan, setPan]   = useState({ x: 0, y: 0 });

  const clampZoom = (z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

  // Zoom en gardant le point sous le curseur fixe à l'écran.
  // Basé sur la position RÉELLE à l'écran de l'image (getBoundingClientRect),
  // donc ça fonctionne peu importe comment le CSS positionne/centre l'image.
  const zoomAt = useCallback((newZoomRaw, clientX, clientY) => {
    const img = imgRef.current;
    if (!img) return;
    const newZoom = clampZoom(newZoomRaw);

    setZoom((oldZoom) => {
      if (newZoom === oldZoom) return oldZoom;
      const rect = img.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return newZoom;

      // Fraction du curseur dans l'image actuelle (0..1), invariant au zoom
      const fx = (clientX - rect.left) / rect.width;
      const fy = (clientY - rect.top)  / rect.height;

      const scaleRatio = newZoom / oldZoom;
      const newWidth  = rect.width  * scaleRatio;
      const newHeight = rect.height * scaleRatio;
      const newLeft = clientX - fx * newWidth;
      const newTop  = clientY - fy * newHeight;

      setPan((oldPan) => ({
        x: oldPan.x + (newLeft - rect.left),
        y: oldPan.y + (newTop  - rect.top),
      }));
      return newZoom;
    });
  }, []);

  // Molette = zoom (listener natif requis pour pouvoir bloquer le
  // scroll de la page avec preventDefault)
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    function handleWheel(e) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
      setZoom((z) => {
        const next = clampZoom(z + delta);
        if (next !== z) zoomAt(next, e.clientX, e.clientY);
        return z; // zoomAt gère déjà la mise à jour réelle de zoom + pan
      });
    }

    wrapper.addEventListener("wheel", handleWheel, { passive: false });
    return () => wrapper.removeEventListener("wheel", handleWheel);
  }, [zoomAt]);

  const zoomIn = () => {
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!rect) return;
    zoomAt(clampZoom(zoom + ZOOM_STEP), rect.left + rect.width / 2, rect.top + rect.height / 2);
  };
  const zoomOut = () => {
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!rect) return;
    zoomAt(clampZoom(zoom - ZOOM_STEP), rect.left + rect.width / 2, rect.top + rect.height / 2);
  };
  const zoomReset = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  // ── Pan (glisser le plan avec la souris) ───────────────────────
  // panRef contient les valeurs de calcul internes (positions de départ),
  // qui n'ont pas besoin de déclencher un rendu.
  // isPanning est l'état React correspondant, utilisé pour tout ce qui
  // doit être lu PENDANT le rendu (ex: le curseur) — un ref ne peut pas
  // servir à ça car sa mutation ne déclenche pas de re-render.
  const panRef = useRef({ active: false, startX: 0, startY: 0, startPanX: 0, startPanY: 0, moved: false });
  const [isPanning, setIsPanning] = useState(false);

  const handleWrapperMouseDown = (e) => {
    // On ne démarre jamais un pan si on clique sur un pin
    if (e.target.closest && e.target.closest(".plan-pin")) return;
    if (modeActif === "deplacer") return;
    if (modeActif === "zone") return;
    panRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
      moved: false,
    };
    setIsPanning(true);
  };

  // ── Drag pins (mode "deplacer") ────────────────────────────────
  const [dragging, setDragging] = useState(null);
  const [dragPos,  setDragPos]  = useState(null);
  const [hasMoved, setHasMoved] = useState(false);

  const cursorMap = {
    annoter:   "crosshair",
    zone:      "crosshair",
    deplacer:  dragging ? "grabbing" : "grab",
    supprimer: "pointer",
  };
  const cursor = cursorMap[modeActif] || (isPanning ? "grabbing" : "grab");

  // Coordonnées écran → % de l'image (fiable à tout zoom/pan car
  // basé sur la taille RÉELLEMENT rendue à l'écran, transform inclus)
  const toPercent = (clientX, clientY) => {
    if (!imgRef.current) return null;
    const rect = imgRef.current.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width)  * 100;
    const y = ((clientY - rect.top)  / rect.height) * 100;
    if (x < 0 || y < 0 || x > 100 || y > 100) return null;
    return { x, y };
  };

  // Réinitialise les refs de pan quand le mode change (ex: zone → annoter)
  // pour éviter qu'un drag précédent bloque le premier clic d'annotation.
  // C'est un useEffect classique car on ne fait QUE muter un ref ici,
  // aucun setState — donc pas de risque de cascade de rendu.
  useEffect(() => {
    panRef.current.moved  = false;
    panRef.current.active = false;
  }, [modeActif]);

  // Ajustement du state isPanning suite au changement de modeActif.
  // Pattern recommandé par React pour "ajuster un state suite au changement
  // d'une prop" : comparer avec la valeur précédente PENDANT le rendu plutôt
  // que dans un effet, ce qui évite l'appel de setState() dans un effet.
  // https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
  const [prevModeActif, setPrevModeActif] = useState(modeActif);
  if (modeActif !== prevModeActif) {
    setPrevModeActif(modeActif);
    setIsPanning(false);
  }

  const handleClickWrapper = (e) => {
    // Si on vient de faire un drag (pan), on ignore le clic qui suit
    if (panRef.current.moved) { panRef.current.moved = false; return; }
    if (modeActif !== "annoter") return;
    const pos = toPercent(e.clientX, e.clientY);
    if (pos) onClickPlan?.(pos.x, pos.y);
  };

  const handlePinClick = (e, anno) => {
    e.stopPropagation();
    if (modeActif === "supprimer") { onDeleteAnno?.(anno); return; }
    if (modeActif !== "deplacer")  { onClickAnno?.(anno); }
  };

  const handlePinMouseDown = (e, anno) => {
    if (modeActif !== "deplacer") return;
    e.preventDefault();
    e.stopPropagation();
    setDragging({ anno });
    setDragPos({ x: anno.x, y: anno.y });
    setHasMoved(false);
  };

  const handleMouseMove = useCallback((e) => {
    if (dragging) {
      const pos = toPercent(e.clientX, e.clientY);
      if (pos) { setDragPos(pos); setHasMoved(true); }
      return;
    }
    if (modeActif === "zone") return;
    if (panRef.current.active) {
      const dx = e.clientX - panRef.current.startX;
      const dy = e.clientY - panRef.current.startY;
      if (Math.abs(dx) > PAN_DRAG_THRESHOLD || Math.abs(dy) > PAN_DRAG_THRESHOLD) {
        panRef.current.moved = true;
      }
      setPan({ x: panRef.current.startPanX + dx, y: panRef.current.startPanY + dy });
    }
  }, [dragging, modeActif]);

  const handleMouseUp = useCallback(() => {
    if (dragging) {
      if (hasMoved && dragPos) onMoveAnno?.(dragging.anno.id, dragPos.x, dragPos.y);
      else onClickAnno?.(dragging.anno);
      setDragging(null); setDragPos(null); setHasMoved(false);
      return;
    }
    if (modeActif === "zone") return;
    if (panRef.current.active) {
      panRef.current.active = false;
      setIsPanning(false);
      // panRef.current.moved reste tel quel jusqu'au prochain "click"
      // (géré dans handleClickWrapper) pour éviter de poser une
      // annotation accidentellement après un drag.
    }
  }, [dragging, hasMoved, dragPos, onMoveAnno, onClickAnno, modeActif]);

  if (!planActif) return <div className="plan-empty">Aucun plan disponible</div>;

  const imgSrc = toImgSrc(planActif.croppedImage || planActif.cropped_image);
  const zoneMaxAtteint = nbZonesMax != null && totalZonesCreees >= nbZonesMax;

  return (
    <div className="plan-viewer-outer" style={{ position: "relative", flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
      {/* ── Badge bâtiment + compteur global de zones du chantier ── */}
      {(planActif.batiment || nbZonesMax != null) && (
        <div className="plan-zones-badge" style={{
          position: "absolute", top: 8, left: 8, zIndex: 10,
          background: "rgba(255,255,255,0.9)", borderRadius: 8,
          padding: "4px 10px", boxShadow: "0 1px 4px rgba(0,0,0,0.15)",
          fontSize: 12, fontWeight: 600,
        }}>
          {planActif.batiment && <span>{planActif.batiment}</span>}
          {nbZonesMax != null && (
            <span style={{ fontWeight: 400, color: zoneMaxAtteint ? "#dc2626" : "#64748b" }}>
              {planActif.batiment ? " — " : ""}
              {totalZonesCreees}/{nbZonesMax} zones (chantier)
            </span>
          )}
        </div>
      )}

      {/* ── Barre de zoom ── */}
      <div className="plan-zoom-controls" style={{
        position: "absolute", top: 8, right: 8, zIndex: 10,
        display: "flex", alignItems: "center", gap: 4,
        background: "rgba(255,255,255,0.9)", borderRadius: 8,
        padding: "4px 6px", boxShadow: "0 1px 4px rgba(0,0,0,0.15)",
      }}>
        <button type="button" onClick={zoomOut} disabled={zoom <= MIN_ZOOM}
          title="Dézoomer" style={{ cursor: "pointer" }}>−</button>
        <span style={{ fontSize: 12, minWidth: 36, textAlign: "center" }}>
          {Math.round(zoom * 100)}%
        </span>
        <button type="button" onClick={zoomIn} disabled={zoom >= MAX_ZOOM}
          title="Zoomer" style={{ cursor: "pointer" }}>+</button>
        <button type="button" onClick={zoomReset} disabled={zoom === 1 && pan.x === 0 && pan.y === 0}
          title="Réinitialiser" style={{ cursor: "pointer", marginLeft: 4 }}>⤢</button>
      </div>

      {/* ── Wrapper : fenêtre fixe, overflow masqué ── */}
      <div
        ref={wrapperRef}
        className="plan-viewer"
        style={{ cursor, userSelect: "none", overflow: "hidden", position: "relative" }}
        onClick={handleClickWrapper}
        onMouseDown={handleWrapperMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        {imgSrc ? (
          // ── Bloc transformé : image + pins ensemble, TOUJOURS synchronisés ──
          <div
            className="plan-img-container"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: "0 0",
            }}
          >
            <img
              ref={imgRef}
              src={imgSrc}
              alt={planActif.designation || "Plan"}
              className="plan-viewer-img"
              draggable={false}
              onError={(e) => {
                const raw = planActif.croppedImage || planActif.cropped_image;
                if (raw && !e.target.src.includes("jpeg"))
                  e.target.src = `data:image/jpeg;base64,${raw.replace(/^data:[^;]+;base64,/, '')}`;
              }}
            />

            {annotations.map((anno) => {
              const isDraggingThis = dragging?.anno?.id === anno.id;
              const pos = isDraggingThis && dragPos ? dragPos : { x: anno.x, y: anno.y };
              const isSelected = annoSelec?.id === anno.id;

              // Les annotations temporaires (pas encore sauvegardées) ne sont
              // pas rendues sur le plan — le pin n'apparaît qu'après sauvegarde.
              if (anno.isTemp) return null;

              return (
                <button
                  key={anno.id}
                  className={[
                    "plan-pin",
                    isSelected        ? "selected"  : "",
                    anno.isTemp       ? "temp"       : "",
                    modeActif === "supprimer" ? "deletable" : "",
                  ].filter(Boolean).join(" ")}
                  style={{
                    left:       `${pos.x}%`,
                    top:        `${pos.y}%`,
                    background: "#ef4444",
                    transition: isDraggingThis ? "none" : undefined,
                    zIndex:     isDraggingThis ? 1000  : undefined,
                    transform:  isDraggingThis
                      ? "translate(-50%, -50%) scale(1.15)"
                      : undefined,
                  }}
                  onMouseDown={(e) => handlePinMouseDown(e, anno)}
                  onClick={(e)     => handlePinClick(e, anno)}
                  title={anno.remarque || `Annotation ${anno.numero}`}
                >
                  {anno.numero}
                  {modeActif === "supprimer" && <span className="pin-mode-icon">✕</span>}
                  {modeActif === "deplacer"  && <span className="pin-mode-icon">⤢</span>}
                </button>
              );
            })}

            <ZoneLayer
              zones={zones}
              zonesSituation={zonesSituation}
              annotations={annotations}
              planActif={planActif}
              constatTitre={constatTitre}
              modeActif={modeActif}
              totalZonesCreees={totalZonesCreees}
              nbZonesMax={nbZonesMax}
              zonesExistantes={zonesExistantes}
              typologiesExistantes={typologiesExistantes}
              renderScale={planActif?.renderScale || planActif?.render_scale || 1}
              pdfWidthPt={planActif?.pdfWidthPt || planActif?.pdf_width_pt || null}
              pdfHeightPt={planActif?.pdfHeightPt || planActif?.pdf_height_pt || null}
              imgRef={imgRef}
              echelleGlobale={echelleGlobale}
              onCreateZone={onCreateZone}
              onDeleteZone={onDeleteZone}
              onCreateAnnotation={onCreateAnnotation}
              onClickSituationZone={onClickSituationZone}
              onDeleteSituationZone={onDeleteSituationZone}
              onNewTypologie={onNewTypologie}
            />
          </div>
        ) : (
          <div className="plan-empty">Image non disponible</div>
        )}

        {modeActif === "annoter" && (
          <div className="plan-mode-hint">
            Cliquez sur le plan pour placer une annotation
          </div>
        )}
        {modeActif === "zone" && (
          <div className="plan-mode-hint">
            {zoneMaxAtteint
              ? `Nombre maximum de zones atteint pour ce chantier (${nbZonesMax})`
              : "Cliquez pour poser des points, double-clic pour fermer"}
          </div>
        )}
      </div>
    </div>
  );
}