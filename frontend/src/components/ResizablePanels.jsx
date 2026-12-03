import { useRef, useState, useCallback, useEffect, Fragment } from "react";
import { ChevronDown, ChevronRight, Pin } from "lucide-react";

// ─── Panneau normal ───────────────────────────────────────────────────────────
function CollapsiblePanel({ title, children, flex, open, onToggle, onPin, panelIdx, dark }) {
  return (
    <div
      className={`sidebar-panel${dark ? " sidebar-panel--dark" : ""}`}
      data-panel-idx={panelIdx}
      style={{
        flex: open
          ? (typeof flex === 'number' && flex > 1 ? `0 0 ${flex}px` : `${flex} 1 0px`)
          : "0 0 22px",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        minHeight: open ? 0 : "22px",
        maxHeight: open ? undefined : "22px",
      }}
    >
      <div
        className={`panel-header panel-header-clickable${dark ? " panel-header--dark" : ""}`}
        onClick={onToggle}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          cursor: "pointer",
          flexShrink: 0,
          height: "22px",
        }}
      >
        <div className="panel-header-left" style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          <span>{title}</span>
        </div>

        <button
          onClick={(e) => { e.stopPropagation(); onPin(); }}
          title="Épingler"
          style={{
            background: "transparent",
            border: "1px solid transparent",
            borderRadius: "3px",
            cursor: "pointer",
            padding: "1px 3px",
            display: "flex",
            alignItems: "center",
            color: dark ? "#475569" : "#5a6478",
            transition: "all 0.1s",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = dark ? "#334155" : "#c2c8d4";
            e.currentTarget.style.borderColor = dark ? "#475569" : "#8a95a3";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = "transparent";
            e.currentTarget.style.borderColor = "transparent";
          }}
        >
          <Pin size={11} />
        </button>
      </div>

      {open && (
        <div className={`panel-content${dark ? " panel-content--dark" : ""}`} style={{ flex: 1, overflow: "auto" }}>
          {children}
        </div>
      )}
    </div>
  );
}

// ─── Onglet vertical ──────────────────────────────────────────────────────────
function VerticalTab({ title, onClick, dark }) {
  const [hover, setHover] = useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      title={`Restaurer "${title}"`}
      style={{
        writingMode: "vertical-rl",
        textOrientation: "mixed",
        transform: "rotate(180deg)",
        cursor: "pointer",
        padding: "8px 3px",
        fontSize: "11px",
        fontWeight: 500,
        color: dark ? (hover ? "#93c5fd" : "#64748b") : (hover ? "#1a5fb4" : "#2a3040"),
        background: dark ? (hover ? "#1e3a5f" : "#1e293b") : (hover ? "#dce4f0" : "#e2e7ee"),
        border: dark ? "1px solid #334155" : "1px solid #9aa3b0",
        borderRadius: "3px",
        userSelect: "none",
        whiteSpace: "nowrap",
        flexShrink: 0,
        letterSpacing: "0.3px",
      }}
    >
      {title}
    </div>
  );
}

// ─── Séparateur horizontal ────────────────────────────────────────────────────
function HResizer({ onMouseDown, dark }) {
  const [hover, setHover] = useState(false);
  return (
    <div
      className="h-resizer"
      onMouseDown={onMouseDown}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        height: "4px",
        background: hover ? "#5b8dd9" : (dark ? "#334155" : "#9ca8b8"),
        cursor: "ns-resize",
        flexShrink: 0,
      }}
    />
  );
}

// ─── Sidebar principale ───────────────────────────────────────────────────────
// Ajout du prop `disabled` :
//   - true  → rien n'est rendu (pas de DOM, pas d'espace occupé).
//   - false → comportement normal (ouvrir / fermer / épingler / redimensionner).
export function ResizableSidebar({ panels, style, onAllPinned, disabled = false, dark = false }) {
  const [heights, setHeights] = useState(() => panels.map(() => null));
  const [openSet, setOpenSet] = useState(() => new Set(panels.map((p) => p.title)));
  const [pinnedSet, setPinnedSet] = useState(new Set());
  const containerRef = useRef(null);

  const toggle = useCallback((title) => {
    setOpenSet((prev) => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });
  }, []);

  const pin = useCallback((title) => {
    setPinnedSet((prev) => {
      const next = new Set([...prev, title]);
      onAllPinned?.(next.size === panels.length);
      return next;
    });
  }, [panels.length, onAllPinned]);

  const unpin = useCallback((title) => {
    setPinnedSet((prev) => {
      const next = new Set(prev);
      next.delete(title);
      onAllPinned?.(false);
      return next;
    });
  }, [onAllPinned]);

  const startDrag = useCallback((domPosA) => (e) => {
    e.preventDefault();
    const container = containerRef.current;
    if (!container) return;

    const panelEls = Array.from(container.querySelectorAll(":scope > .sidebar-panel"));
    const elA = panelEls[domPosA];
    const elB = panelEls[domPosA + 1];
    if (!elA || !elB) return;

    const startY = e.clientY;
    const startHA = elA.getBoundingClientRect().height;
    const startHB = elB.getBoundingClientRect().height;
    const totalH = startHA + startHB;
    const realIdxA = parseInt(elA.dataset.panelIdx, 10);
    const realIdxB = parseInt(elB.dataset.panelIdx, 10);

    const onMove = (ev) => {
      const dy = ev.clientY - startY;
      const newA = Math.max(22, Math.min(totalH - 22, startHA + dy));
      elA.style.flex = `0 0 ${newA}px`;
      elB.style.flex = `0 0 ${totalH - newA}px`;
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      setHeights((prev) => {
        const next = [...prev];
        next[realIdxA] = elA.getBoundingClientRect().height;
        next[realIdxB] = elB.getBoundingClientRect().height;
        return next;
      });
      elA.style.flex = "";
      elB.style.flex = "";
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, []);

  // Quand `disabled` change, on informe le parent que la colonne se comporte
  // comme "tout épinglé" (pour masquer le VResizer côté Home.jsx).
  useEffect(() => {
    if (disabled) {
      onAllPinned?.(true);
    } else {
      onAllPinned?.(pinnedSet.size === panels.length);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled]);

  // ── Rendu désactivé : rien n'est affiché ni ne prend de place ─────────────
  if (disabled) {
    return null;
  }

  const activePanels = panels
    .map((p, i) => ({ ...p, i }))
    .filter(({ title }) => !pinnedSet.has(title));

  const pinnedPanels = panels.filter(({ title }) => pinnedSet.has(title));
  const allPinned = activePanels.length === 0;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row",
        height: "calc(100vh - 16px)",
        overflow: "hidden",
        borderRadius: "4px",
        border: dark ? "1px solid #334155" : "1px solid #7b8696",
        background: dark ? "#1e293b" : "#d7dce4",
        ...style,
      }}
    >
      {pinnedPanels.length > 0 && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "4px",
            padding: "6px 3px",
            background: dark ? "#0f172a" : "#cdd3dc",
            borderRight: allPinned ? "none" : dark ? "1px solid #334155" : "1px solid #9aa3b0",
            flexShrink: 0,
          }}
        >
          {pinnedPanels.map(({ title }) => (
            <VerticalTab key={title} title={title} onClick={() => unpin(title)} dark={dark} />
          ))}
        </div>
      )}

      {!allPinned && (
        <div
          ref={containerRef}
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            overflow: "hidden",
            minWidth: 0,
          }}
        >
          {activePanels.map(({ title, content, i }, pos) => (
            <Fragment key={title}>
              <CollapsiblePanel
                title={title}
                flex={heights[i] ?? 1}
                open={openSet.has(title)}
                onToggle={() => toggle(title)}
                onPin={() => pin(title)}
                panelIdx={i}
                dark={dark}
              >
                {content}
              </CollapsiblePanel>
              {pos < activePanels.length - 1 && (
                <HResizer onMouseDown={startDrag(pos)} dark={dark} />
              )}
            </Fragment>
          ))}
        </div>
      )}
    </div>
  );
}