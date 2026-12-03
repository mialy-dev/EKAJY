import { useRef, useEffect, useState, useCallback } from "react";

/**
 * SignaturePad — canvas de signature numérique.
 * Props :
 *   label      : string  — libellé affiché au-dessus du canvas
 *   value      : string  — dataURL base64 (null si vide)
 *   onChange   : (dataURL|null) => void
 *   width/height : dimensions du canvas (défaut 280×100)
 */
export function SignaturePad({ label, value, onChange, width = 280, height = 100 }) {
  const canvasRef = useRef(null);
  const drawing   = useRef(false);
  const [isEmpty, setIsEmpty] = useState(!value);

  // Restaure une signature existante au montage ou si value change depuis l'extérieur
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (value) {
      const img = new Image();
      img.onload = () => { ctx.clearRect(0, 0, width, height); ctx.drawImage(img, 0, 0); };
      img.src = value;
      setIsEmpty(false);
    } else {
      ctx.clearRect(0, 0, width, height);
      setIsEmpty(true);
    }
  }, [value, width, height]);

  const getPos = (e, canvas) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width  / rect.width;
    const scaleY = canvas.height / rect.height;
    const src = e.touches ? e.touches[0] : e;
    return {
      x: (src.clientX - rect.left) * scaleX,
      y: (src.clientY - rect.top)  * scaleY,
    };
  };

  const startDraw = useCallback((e) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const pos = getPos(e, canvas);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    drawing.current = true;
  }, []);

  const draw = useCallback((e) => {
    if (!drawing.current) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    ctx.lineWidth   = 2;
    ctx.lineCap     = "round";
    ctx.strokeStyle = "#1e293b";
    const pos = getPos(e, canvas);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    setIsEmpty(false);
  }, []);

  const endDraw = useCallback(() => {
    if (!drawing.current) return;
    drawing.current = false;
    const canvas = canvasRef.current;
    // Vérifie si le canvas est vraiment vide (pixel alpha > 0)
    const data = canvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height).data;
    const hasContent = data.some((v, i) => i % 4 === 3 && v > 0);
    if (hasContent) {
      onChange?.(canvas.toDataURL("image/png"));
      setIsEmpty(false);
    }
  }, [onChange]);

  const clear = (e) => {
    e.stopPropagation();
    const canvas = canvasRef.current;
    canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
    onChange?.(null);
    setIsEmpty(true);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: 11, fontWeight: 600, color: "#55677c" }}>{label}</span>
        {!isEmpty && (
          <button type="button" onClick={clear}
            style={{ fontSize: 10, color: "#b3462c", background: "none", border: "none", cursor: "pointer", padding: "0 2px" }}>
            Effacer
          </button>
        )}
      </div>
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        style={{
          border: "1px solid #d7e0ea",
          borderRadius: 6,
          background: "#fafbfc",
          cursor: "crosshair",
          touchAction: "none",
          width: "100%",
          height: height,
          display: "block",
        }}
        onMouseDown={startDraw}
        onMouseMove={draw}
        onMouseUp={endDraw}
        onMouseLeave={endDraw}
        onTouchStart={startDraw}
        onTouchMove={draw}
        onTouchEnd={endDraw}
      />
      {isEmpty && (
        <span style={{ fontSize: 10, color: "#9aabbd", fontStyle: "italic", textAlign: "center", marginTop: -2 }}>
          Signez ici
        </span>
      )}
    </div>
  );
}
