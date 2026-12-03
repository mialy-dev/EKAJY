import { useEffect, useRef, useState } from "react";

const MIN_CROP_SIZE          = 0.02;
export const MIN_ZOOM        = 1;
export const MAX_ZOOM        = 4;
const ZOOM_STEP              = 0.25;
const WHEEL_ZOOM_SENSITIVITY = 0.0015;

const clamp01 = (v)         => Math.min(Math.max(v, 0), 1);
const clamp   = (v, mn, mx) => Math.min(Math.max(v, mn), mx);

export function usePdfCrop({ selectedPlanId, isPreviewOpen, pdfDocument, selectedPlan, setPlans }) {
  const [isCropping, setIsCropping] = useState(false);
  const [cropRect,   setCropRect]   = useState(null);
  const [cropStart,  setCropStart]  = useState(null);
  const [zoom, setZoom] = useState(1);
  const [pan,  setPan]  = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0); // 0 | 90 | 180 | 270

  const isPanningRef   = useRef(false);
  const panOriginRef   = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const previewCanvasRef = useRef(null);
  const cropWrapperRef   = useRef(null);

  // Mémorise le facteur d'échelle "px natif du canvas → point PDF à scale=1"
  // du rendu actuellement affiché dans previewCanvasRef. Alimenté par renderFromPdf
  // (cas direct) et renderFromImage (cas fallback, cumulé avec le renderScale déjà
  // connu du plan si disponible). Utilisé par saveCrop pour taguer le crop produit.
  const renderScaleRef = useRef(1);
  const pdfSizeRef     = useRef(null); // { w, h } en points PDF à scale=1

  useEffect(() => {
    setIsCropping(false);
    setCropRect(null);
    setCropStart(null);
    setRotation(0);
  }, [selectedPlanId, isPreviewOpen]);

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [selectedPlanId, isPreviewOpen, isCropping]);

  // Rendu sur canvas : depuis le PDF source si disponible (import en cours de
  // session), sinon fallback sur l'image déjà sauvegardée (fullPageImage en
  // priorité, sinon croppedImage) — cas d'un plan déjà en base, sans PDF en
  // mémoire côté client.
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    const shouldRender = isCropping || !selectedPlan?.croppedImage;
    if (!isPreviewOpen || !canvas || !shouldRender || !selectedPlan) return;

    let isCancelled = false;
    let renderTask;

    const renderFromPdf = async () => {
      const page         = await pdfDocument.getPage(selectedPlan.pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale        = Math.min(
        (window.innerWidth  * 0.92) / baseViewport.width,
        (window.innerHeight * 0.82) / baseViewport.height,
        3
      );
      const viewport = page.getViewport({ scale });
      const context  = canvas.getContext("2d");
      canvas.width   = viewport.width;
      canvas.height  = viewport.height;
      renderTask     = page.render({ canvasContext: context, viewport });
      await renderTask.promise;
      if (isCancelled) context.clearRect(0, 0, canvas.width, canvas.height);
      renderScaleRef.current = scale;
      // Stocker les dimensions PDF en points (scale=1) pour le calcul de surface
      pdfSizeRef.current = { w: baseViewport.width, h: baseViewport.height };
    };

    const renderFromImage = (src) => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        if (isCancelled) { resolve(); return; }
        const maxW  = window.innerWidth  * 0.92;
        const maxH  = window.innerHeight * 0.82;
        const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight, 1);
        canvas.width  = img.naturalWidth  * scale;
        canvas.height = img.naturalHeight * scale;
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        // On part d'une image déjà rasterisée (pas du PDF live), donc le
        // renderScale "absolu" (relatif à un rendu PDF à scale=1) est le
        // renderScale déjà connu du plan, multiplié par le facteur d'affichage
        // appliqué ici. Idem pour pdfWidthPt/pdfHeightPt : ils ne dépendent QUE
        // du PDF source (scale=1), donc on les reprend tels quels depuis le plan
        // s'ils sont connus — ils restent valables quel que soit le zoom d'écran
        // ou la taille de la fenêtre.
        if (selectedPlan.renderScale) {
          renderScaleRef.current = selectedPlan.renderScale * scale;
        } else {
          renderScaleRef.current = 1;
          console.warn(
            `[usePdfCrop] Plan "${selectedPlan.designation || selectedPlan.id}" sans renderScale connu ` +
            `(importé avant le fix). Les surfaces calculées sur un recadrage fait depuis cette image ` +
            `resteront potentiellement fausses tant que le plan n'est pas ré-importé depuis le PDF source.`
          );
        }
        pdfSizeRef.current = (selectedPlan.pdfWidthPt && selectedPlan.pdfHeightPt)
          ? { w: selectedPlan.pdfWidthPt, h: selectedPlan.pdfHeightPt }
          : null;
        resolve();
      };
      img.onerror = reject;
      img.src = src;
    });

    const run = async () => {
      try {
        if (pdfDocument && selectedPlan.pageNumber) {
          await renderFromPdf();
        } else {
          const fallbackSrc = selectedPlan.fullPageImage || selectedPlan.croppedImage;
          if (fallbackSrc) await renderFromImage(fallbackSrc);
        }
      } catch (err) {
        if (err?.name !== "RenderingCancelledException") console.error(err);
      }
    };

    run();

    return () => { isCancelled = true; renderTask?.cancel(); };
  }, [isPreviewOpen, pdfDocument, selectedPlan, isCropping]);

  // Recadrage
  const getRelativePos = (event) => {
    const wrapper = cropWrapperRef.current;
    if (!wrapper) return null;
    const rect = wrapper.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: clamp01((event.clientX - rect.left) / rect.width),
      y: clamp01((event.clientY - rect.top)  / rect.height),
    };
  };

  const handleCropMouseDown = (event) => {
    if (!isCropping) return;
    event.preventDefault();
    const pos = getRelativePos(event);
    if (!pos) return;
    setCropStart(pos);
    setCropRect({ x: pos.x, y: pos.y, w: 0, h: 0 });
  };

  const handleCropMouseMove = (event) => {
    if (!isCropping || !cropStart) return;
    const pos = getRelativePos(event);
    if (!pos) return;
    setCropRect({
      x: Math.min(cropStart.x, pos.x),
      y: Math.min(cropStart.y, pos.y),
      w: Math.abs(pos.x - cropStart.x),
      h: Math.abs(pos.y - cropStart.y),
    });
  };

  const handleCropMouseUp = () => setCropStart(null);

  useEffect(() => {
    if (!isCropping) return;
    const onMove = (e) => handleCropMouseMove(e);
    const onUp   = ()  => handleCropMouseUp();
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup",   onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup",   onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCropping, cropStart]);

  const startCropping = () => { setIsCropping(true); setCropRect(null); setCropStart(null); };
  const isCropValid   = (rect) => Boolean(rect) && rect.w > MIN_CROP_SIZE && rect.h > MIN_CROP_SIZE;

  const extractCroppedImage = (crop) => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !crop) return null;
    const c   = document.createElement("canvas");
    c.width   = crop.w * canvas.width;
    c.height  = crop.h * canvas.height;
    c.getContext("2d").drawImage(
      canvas,
      crop.x * canvas.width, crop.y * canvas.height,
      crop.w * canvas.width, crop.h * canvas.height,
      0, 0, c.width, c.height
    );
    return c.toDataURL("image/png");
  };

  const saveCrop = (selectedPlanId) => {
    if (!isCropValid(cropRect)) return;
    const croppedImage = extractCroppedImage(cropRect);
    // Le crop est un découpage 1:1 en pixels du canvas de preview, donc il
    // hérite exactement du même renderScale et des mêmes dimensions PDF
    // (points à scale=1, indépendantes de tout recadrage) que ce canvas.
    const renderScale = renderScaleRef.current || 1;
    const pdfSize     = pdfSizeRef.current;
    setPlans((prev) =>
      prev.map((p) => p.id === selectedPlanId
        ? { ...p, crop: { ...cropRect }, croppedImage, renderScale,
            pdfWidthPt:  pdfSize ? pdfSize.w : (p.pdfWidthPt  || null),
            pdfHeightPt: pdfSize ? pdfSize.h : (p.pdfHeightPt || null),
            _imageModifiee: true }
        : p)
    );
    setIsCropping(false); setCropRect(null); setCropStart(null);
  };

  const cancelCrop = () => { setIsCropping(false); setCropRect(null); setCropStart(null); };

  const removeCrop = (selectedPlanId) => {
    setPlans((prev) =>
      prev.map((p) => p.id === selectedPlanId ? { ...p, crop: null, croppedImage: null, _imageModifiee: true } : p)
    );
    setCropRect(null);
  };

  // Rotation : applique deg degrés (multiple de 90) sur l'image source du plan
  // et sauvegarde le résultat comme nouvelle fullPageImage (efface le recadrage).
  //
  // ⚠️ FIX (bug corrigé) : une rotation à 90°/270° échange la largeur et la
  // hauteur RÉELLES de l'image (w = ancienne hauteur, h = ancienne largeur).
  // pdfWidthPt/pdfHeightPt étant les dimensions du PDF source associées à ces
  // axes, ils doivent être échangés en même temps, sinon PlanSituationEditor
  // utilise le facteur d'échelle X là où il faudrait le facteur Y (et
  // inversement), faussant systématiquement la surface calculée pour tout
  // polygone non parfaitement carré — c'était la cause du décalage observé.
  const rotatePlan = (planId, deg) => {
    setPlans((prev) => {
      const plan = prev.find((p) => p.id === planId);
      if (!plan) return prev;
      const src = plan.croppedImage || plan.fullPageImage;
      if (!src) return prev;

      const img = new Image();
      img.onload = () => {
        const rad = (deg * Math.PI) / 180;
        const sin = Math.abs(Math.sin(rad));
        const cos = Math.abs(Math.cos(rad));
        const w   = Math.round(img.width * cos + img.height * sin);
        const h   = Math.round(img.width * sin + img.height * cos);
        const c   = document.createElement('canvas');
        c.width   = w;
        c.height  = h;
        const ctx = c.getContext('2d');
        ctx.translate(w / 2, h / 2);
        ctx.rotate(rad);
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
        const rotated = c.toDataURL('image/png');

        // Rotation "diagonale" (90° ou 270°, modulo 360) => largeur/hauteur
        // échangées => pdfWidthPt/pdfHeightPt doivent l'être aussi.
        const normDeg   = ((deg % 360) + 360) % 360;
        const swapDims  = normDeg === 90 || normDeg === 270;

        setPlans((current) =>
          current.map((p) => {
            if (p.id !== planId) return p;
            const next = { ...p, fullPageImage: rotated, croppedImage: null, crop: null, _imageModifiee: true };
            if (swapDims && p.pdfWidthPt != null && p.pdfHeightPt != null) {
              next.pdfWidthPt  = p.pdfHeightPt;
              next.pdfHeightPt = p.pdfWidthPt;
            }
            return next;
          })
        );
      };
      img.src = src;
      return prev; // mise à jour réelle dans img.onload
    });
  };

  // Rotation visuelle dans la modal (preview uniquement, sans sauvegarder)
  const rotatePreview = (dir) => {
    setRotation((prev) => (prev + dir * 90 + 360) % 360);
  };

  // Applique la rotation de preview comme rotation permanente sur le plan
  const applyRotation = (planId) => {
    if (rotation === 0) return;
    rotatePlan(planId, rotation);
    setRotation(0);
  };

  // Zoom / Pan
  const handleWheelZoom = (event) => {
    event.preventDefault();
    const delta = -event.deltaY * WHEEL_ZOOM_SENSITIVITY;
    setZoom((prev) => {
      const next = clamp(prev + prev * delta, MIN_ZOOM, MAX_ZOOM);
      if (next === MIN_ZOOM) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  // Attache la molette en natif (passive: false) pour pouvoir appeler preventDefault
  const zoomWrapperRef = useRef(null);
  useEffect(() => {
    const el = zoomWrapperRef.current;
    if (!el) return;
    const handler = (e) => handleWheelZoom(e);
    el.addEventListener('wheel', handler, { passive: false });
    return () => el.removeEventListener('wheel', handler);
  }, [zoom]);

  const zoomBy = (dir) => {
    setZoom((prev) => {
      const next = clamp(prev + dir * ZOOM_STEP, MIN_ZOOM, MAX_ZOOM);
      if (next === MIN_ZOOM) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const resetZoom = () => { setZoom(1); setPan({ x: 0, y: 0 }); };

  const handlePanMouseDown = (event) => {
    if (zoom <= 1 || isCropping) return;
    event.preventDefault();
    isPanningRef.current = true;
    panOriginRef.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
  };

  const handlePanMouseMove = (event) => {
    if (!isPanningRef.current) return;
    setPan({
      x: panOriginRef.current.panX + event.clientX - panOriginRef.current.x,
      y: panOriginRef.current.panY + event.clientY - panOriginRef.current.y,
    });
  };

  const handlePanMouseUp = () => { isPanningRef.current = false; };

  useEffect(() => {
    const onMove = (e) => handlePanMouseMove(e);
    const onUp   = ()  => handlePanMouseUp();
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup",   onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup",   onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    isCropping, cropRect, zoom, pan, rotation,
    previewCanvasRef, cropWrapperRef, zoomWrapperRef,
    startCropping, saveCrop, cancelCrop, removeCrop,
    rotatePlan, rotatePreview, applyRotation,
    isCropValid, handleCropMouseDown, handleCropMouseMove, handleCropMouseUp,
    handleWheelZoom, zoomBy, resetZoom,
    handlePanMouseDown,
  };
}