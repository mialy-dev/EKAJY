// Helpers partagés entre tous les générateurs de PV
import { lireEntete } from "../hooks/useEntete.js";

export const STATUT_COLORS = {
  "À corriger": "#ef4444",
  "En cours":   "#f59e0b",
  "Levée":      "#22c55e",
};

export function toImgSrc(cropped_image) {
  if (!cropped_image) return null;
  if (cropped_image.startsWith("data:")) return cropped_image;
  return `data:image/png;base64,${cropped_image}`;
}

export function fmt(d) {
  if (!d) return "—";
  // Si c'est déjà une string YYYY-MM-DD, on formate directement sans new Date()
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const [y, m, j] = d.split("-");
    return `${j}/${m}/${y}`;
  }
  return new Date(d).toLocaleDateString("fr-FR");
}

export function fmtDatetime(d) {
  if (!d) return "—";
  return new Date(d).toLocaleString("fr-FR", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

export function emptyRows(n) {
  return Array.from({ length: n }, () => `<tr><td></td><td></td></tr>`).join("");
}

// En-tête commun à tous les PV
export function buildHeader(constat, titre, batimentActuel, logoPV) {
  const entete = lireEntete();
  const logoSrc = logoPV || entete.logo || null;
  return `
    <div class="topbar">Plan de contrôle</div>
    <div class="header">
      <div class="logo">
        ${logoSrc
          ? `<img src="${logoSrc}" class="logo-img" alt="logo" />`
          : `<div class="logo-txt">${entete.nom?.slice(0,6) || 'LOGO'}</div><div class="logo-sub">${entete.adresse || ''}</div>`
        }
      </div>
      <div class="header-mid">
        <div class="header-main">${titre}</div>
        <div class="header-tag">
          ${constat.projet_nom}
          ${batimentActuel ? " — Bâtiment " + batimentActuel : ""}
          ${constat.lot_par_defaut ? " — Lot : " + constat.lot_par_defaut : ""}
          ${constat.reference_doc ? " — Réf. " + constat.reference_doc : ""}
        </div>
      </div>
      <div class="header-right">
        <div class="hr-version">${constat.maitre_douvrage || ""}</div>
        <div class="hr-date">${fmt(constat.date_constat)}</div>
      </div>
    </div>`;
}

// Pages plans avec annotations (communes à tous les PV)
export function buildPagesPlans(plans, header, remarquesParDescription = false) {
  return plans.map((plan) => {
    const annos  = plan.annotations || [];
    const imgSrc = toImgSrc(plan.cropped_image);

    const pins = annos.map((a) => {
      const color = a.couleur || STATUT_COLORS[a.statut] || "#ef4444";
      return `<div style="
        position:absolute;left:${a.x}%;top:${a.y}%;
        transform:translate(-50%,-50%);width:20px;height:20px;
        border-radius:50%;background:${color};border:2px solid #fff;
        box-shadow:0 1px 4px rgba(0,0,0,.4);display:flex;
        align-items:center;justify-content:center;
        font-size:9px;font-weight:700;color:#fff;font-family:Arial,sans-serif;z-index:10;
      ">${a.numero}</div>`;
    }).join("");

    const imgBlock = imgSrc
      ? `<div style="position:relative;display:inline-block;line-height:0;max-width:100%;">
           <img src="${imgSrc}" style="max-width:100%;max-height:300px;display:block;border:1px solid #b6c6da;border-radius:3px;" />
           ${pins}
         </div>`
      : `<div class="plan-no-img">Image non disponible</div>`;

    const tableau = annos.length > 0
      ? `<table class="anno-table">
           <thead><tr><th>#</th><th>Statut</th><th>Lot</th><th>${remarquesParDescription ? "Remarques par description" : "Remarque"}</th><th>Photos</th></tr></thead>
           <tbody>
             ${annos.map((a) => {
               const photosHtml = (a.photos || []).length > 0
                 ? `<div class="photos-row">${a.photos.map((ph) =>
                     `<img src="data:${ph.mime_type};base64,${ph.donnees}" class="pdf-photo" alt="photo"/>`
                   ).join("")}</div>`
                 : '<span class="no-photo">—</span>';
               const remarqueHtml = remarquesParDescription
                 ? (a.descriptions || [])
                     .filter((description) => description.remarque?.trim())
                     .map((description) => `<div><strong>${String(description.nom || "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]))} :</strong> ${String(description.remarque).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]))}</div>`)
                     .join("") || "—"
                 : a.remarque || "—";
               return `<tr>
                 <td class="td-num"><span class="pin-sm" style="background:${a.couleur || STATUT_COLORS[a.statut] || "#ef4444"}">${a.numero}</span></td>
                 <td><span class="badge" style="color:${STATUT_COLORS[a.statut]};border-color:${STATUT_COLORS[a.statut]}">${a.statut || "—"}</span></td>
                 <td class="td-lot">${a.lot || "—"}</td>
                 <td class="td-rem">${remarqueHtml}</td>
                 <td class="td-photos">${photosHtml}</td>
               </tr>`;
             }).join("")}
           </tbody>
         </table>`
      : `<p class="no-anno">Aucune annotation sur ce plan.</p>`;

    return `
      <div class="page">${header}
        <div class="page-body">
          <div class="plan-head">
            <b>${plan.batiment || "—"}</b>
            <span class="chev">›</span>${plan.niveau || "—"}
            <span class="chev">›</span>${plan.designation || "—"}
            <span class="badge-count">${annos.length} annotation${annos.length !== 1 ? "s" : ""}</span>
          </div>
          <div class="plan-img-wrap">${imgBlock}</div>
          <div class="anno-bloc">
            <div class="anno-titre">Détail des annotations</div>
            ${tableau}
          </div>
        </div>
      </div>`;
  }).join("");
}

// CSS commun à tous les PV
export const CSS_COMMUN = `
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:'Calibri','Helvetica Neue',Arial,sans-serif;font-size:9.5pt;color:#1e293b;background:#fff}
  .page{page-break-after:always;min-height:100vh}
  .page:last-child{page-break-after:auto}
  .page-body{padding:18px 22px 0 22px}
  .topbar{background:#1e3a5f;color:#fff;text-align:center;font-size:8pt;font-weight:700;
          text-transform:uppercase;letter-spacing:.08em;padding:4px 0}
  .header{display:flex;border:1px solid #1e3a5f;border-top:none}
  .logo{padding:10px 16px;border-right:1px solid #1e3a5f;min-width:120px;display:flex;
        flex-direction:column;justify-content:center;align-items:flex-start}
  .logo-img{max-height:48px;max-width:110px;object-fit:contain;display:block}
  .logo-txt{font-size:18pt;font-weight:900;color:#dc2626;letter-spacing:-0.5px}
  .logo-sub{font-size:6.5pt;color:#1e3a5f;font-weight:600;margin-top:1px}
  .header-mid{flex:1;padding:10px 18px;display:flex;flex-direction:column;justify-content:center;
              border-right:1px solid #e2e8f0}
  .header-main{font-size:13pt;font-weight:700;color:#1e293b}
  .header-tag{font-size:8pt;color:#64748b;margin-top:3px}
  .header-right{padding:10px 16px;min-width:100px;display:flex;flex-direction:column;
                justify-content:center;align-items:flex-end;gap:3px}
  .hr-version{font-size:8.5pt;font-weight:700;color:#1e3a5f}
  .hr-date{font-size:8pt;color:#64748b}
  .section-titre{background:#e8edf2;border:1px solid #b6c6da;font-size:10pt;font-weight:700;
                 color:#1e3a5f;padding:7px 14px;margin:18px 0 10px 0;letter-spacing:.04em}
  .info-line{font-size:10pt;margin-bottom:8px;line-height:1.5}
  .info-line strong{font-weight:700}
  .field-line{border-bottom:1px solid #94a3b8;margin:10px 0;min-height:22px}
  .presences-titre{font-size:10pt;font-weight:700;margin:18px 0 8px 0}
  .presences-table{width:100%;border-collapse:collapse;margin-bottom:6px}
  .presences-table th{background:#dbe5f1;color:#1e3a5f;padding:7px 14px;text-align:center;
                      font-weight:700;font-size:9pt;border:1px solid #b6c6da}
  .presences-table td{padding:10px 14px;border:1px solid #b6c6da;height:28px}
  .presences-table th:first-child,.presences-table td:first-child{width:70%}
  .presences-table th:last-child,.presences-table td:last-child{width:30%}
  .presences-note{font-size:7.5pt;font-style:italic;color:#475569;margin-top:2px}
  .obs-table{width:100%;border-collapse:collapse;margin:10px 0}
  .obs-table th{background:#dbe5f1;color:#1e3a5f;padding:6px 10px;font-size:8.5pt;
                font-weight:700;border:1px solid #b6c6da;text-align:left}
  .obs-table td{padding:8px 10px;border:1px solid #d8e1ea;font-size:9pt;vertical-align:top}
  .obs-table tr:nth-child(even) td{background:#f7fafc}
  .visa-bloc{margin-top:24px;border-top:2px solid #1e3a5f;padding-top:14px}
  .visa-grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px;margin-top:10px}
  .visa-cell{border:1px solid #b6c6da;padding:10px;min-height:60px}
  .visa-cell-lbl{font-size:8pt;font-weight:700;color:#1e3a5f;margin-bottom:6px}
  .checkbox-row{display:flex;align-items:center;gap:8px;font-size:10pt;margin-bottom:8px}
  .cb{font-size:13pt;min-width:18px}
  .cb-checked{font-weight:700}
  .plan-head{display:flex;align-items:center;gap:6px;padding:9px 14px;background:#dbe5f1;
             border:1px solid #b6c6da;border-radius:4px;margin-bottom:14px;font-size:9pt;color:#1e3a5f}
  .chev{color:#7c93ab}
  .badge-count{margin-left:auto;font-size:7.5pt;color:#1e3a5f;font-weight:700;background:#fff;
               padding:3px 9px;border-radius:10px;border:1px solid #b6c6da}
  .plan-img-wrap{display:flex;justify-content:center;margin-bottom:16px}
  .plan-no-img{height:140px;display:flex;align-items:center;justify-content:center;
               background:#f7fafc;border:1px dashed #b6c6da;border-radius:3px;
               color:#94a3b8;font-size:9pt;margin-bottom:16px}
  .anno-bloc{margin-top:6px}
  .anno-titre{font-size:9pt;font-weight:700;color:#1e3a5f;text-transform:uppercase;
              letter-spacing:.06em;margin-bottom:8px;padding-bottom:6px;border-bottom:2px solid #1e3a5f}
  .anno-table{width:100%;border-collapse:collapse;font-size:8pt}
  .anno-table th{background:#dbe5f1;color:#1e3a5f;padding:7px 10px;text-align:left;
                 font-weight:700;border:1px solid #b6c6da}
  .anno-table td{padding:7px 10px;border:1px solid #d8e1ea;vertical-align:top}
  .anno-table tr:nth-child(even) td{background:#f7fafc}
  .td-num{text-align:center;width:36px}
  .pin-sm{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;
          border-radius:50%;color:#fff;font-size:7.5pt;font-weight:700}
  .badge{display:inline-block;padding:2px 7px;border-radius:10px;font-size:7pt;
         font-weight:600;border:1px solid;background:transparent}
  .td-lot{color:#475569;font-weight:500;width:80px}
  .td-rem{vertical-align:top}
  .td-photos{width:120px;vertical-align:middle}
  .photos-row{display:flex;flex-wrap:wrap;gap:4px}
  .pdf-photo{width:300px;height:250px;object-fit:cover;border-radius:3px;border:1px solid #b6c6da}
  .no-photo{color:#94a3b8;font-size:7.5pt}
  .no-anno{color:#94a3b8;font-style:italic;font-size:8.5pt;padding:12px 0}
`;

/**
 * Génère le bloc HTML des signatures numériques pour les PV.
 * signatures : [{ label: string, dataURL: string|null }]
 */
export function genererBlocSignatures(signatures = []) {
  if (!signatures || signatures.length === 0) return "";
  const cols = signatures.map(({ label, dataURL }) => `
    <div class="sig-cell">
      <div class="sig-cell-lbl">${label || "Signature"}</div>
      <div class="sig-cell-box">
        ${dataURL ? `<img src="${dataURL}" class="sig-img" alt="signature" />` : ""}
      </div>
    </div>`).join("");
  return `
    <div class="sig-bloc">
      <div class="sig-titre">Signatures</div>
      <div class="sig-grid" style="grid-template-columns:repeat(${signatures.length},1fr)">
        ${cols}
      </div>
    </div>`;
}

export const CSS_SIGNATURES = `
  .sig-bloc{margin-top:28px;border-top:2px solid #1e3a5f;padding-top:14px;page-break-inside:avoid}
  .sig-titre{font-size:9pt;font-weight:700;color:#1e3a5f;text-transform:uppercase;
             letter-spacing:.06em;margin-bottom:10px}
  .sig-grid{display:grid;gap:16px}
  .sig-cell{border:1px solid #b6c6da;border-radius:4px;padding:8px 10px;min-height:90px}
  .sig-cell-lbl{font-size:8pt;font-weight:700;color:#1e3a5f;margin-bottom:6px}
  .sig-cell-box{display:flex;align-items:center;justify-content:center;min-height:60px}
  .sig-img{max-width:100%;max-height:60px;object-fit:contain}
  .sig-empty{color:#94a3b8;font-size:8pt;font-style:italic}
`;

export function wrapHTML(body, cssExtra = "") {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <style>${CSS_COMMUN}${CSS_SIGNATURES}${cssExtra}</style>
</head>
<body>${body}</body>
</html>`;
}
