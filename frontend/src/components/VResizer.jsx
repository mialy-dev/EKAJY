import { useState, useRef, useCallback, useEffect } from "react";

export function VResizer({ onDrag }) {
  const [hover, setHover] = useState(false);

  // Ref toujours à jour — onMouseDown n'a aucune dépendance
  const onDragRef = useRef(onDrag);
  useEffect(() => { onDragRef.current = onDrag; }, [onDrag]);

  const onMouseDown = useCallback((e) => {
    e.preventDefault();
    let lastX = e.clientX;

    const onMove = (e) => {
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      onDragRef.current(dx);
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, []); // aucune dépendance — stable pour toujours

  return (
    <div
      onMouseDown={onMouseDown}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        width: "4px",
        background: hover ? "#5b8dd9" : "#9ca8b8",
        cursor: "ew-resize",
        flexShrink: 0,
        transition: "background 0.1s",
      }}
    />
  );
}