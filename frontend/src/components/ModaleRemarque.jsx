import { useEffect } from "react";
import { RemarquePanel } from "./RemarquePanel";
import "../styles/modaleRemarque.css";

/**
 * ModaleRemarque — affiche le RemarquePanel dans une popup modale.
 * Utilisé pour les constats de type "PV de mise en eau" à la place
 * du panneau sidebar fixe.
 *
 * Props identiques à RemarquePanel + onClose.
 */
export function ModaleRemarque({
  anno,
  onSave,
  onDelete,
  onClose,
  constatId,
  planId,
  projetId,
  constatTitre,
  zones,
  onEditZone,
}) {
  // Fermeture sur Escape
  useEffect(() => {
    const handler = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  // Empêche le scroll du body derrière la modale
  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  if (!anno) return null;

  return (
    <div
      className="mrq-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Annotation #${anno.numero}`}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="mrq-modal">
        {/* Bouton fermer en haut à droite */}
        <button
          className="mrq-close"
          onClick={onClose}
          aria-label="Fermer"
          type="button"
        >
          ✕
        </button>

        {/* Le panel remarque existant, inchangé */}
        <RemarquePanel
          anno={anno}
          onSave={(saved, oldId) => { onSave(saved, oldId); }}
          onDelete={(id) => { onDelete(id); onClose(); }}
          constatId={constatId}
          planId={planId}
          projetId={projetId}
          constatTitre={constatTitre}
          zones={zones}
          onEditZone={onEditZone}
        />
      </div>
    </div>
  );
}
