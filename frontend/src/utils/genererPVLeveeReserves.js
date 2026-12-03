import { fmt, toImgSrc } from "./pvHelpers.js";

const normalizeStatutReception = (raw) => {
  const value = String(raw ?? "").trim().toUpperCase();
  if (value === "NR" || value.includes("NON") || value.includes("RECEPTIONNABLE")) return "NR";
  if (value === "RAR" || value.includes("RESERVE")) return "RAR";
  if (value === "R" || value.includes("RECEPTIONNABLE")) return "R";
  return "NR";
};

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}[char]));

// Générateur HTML
export function genererPVLeveeReserves(constat, plans, pvData = {}, logoPV = null) {
  const logoSrc       = logoPV || null;
  //const dateEtat      = fmt(pvData.dateEtat || constat.date_constat);
  //const refOPR        = fmt(pvData.refOPR) || "";
  const maitreOuvrage = constat.maitre_douvrage || "";
  const projetNom     = constat.projet_nom || "";

  // Lot défini lors de la création du projet
  let lotProjet = "";
  const rawLots = constat?.projet_lots || constat?.lots;
  if (Array.isArray(rawLots) && rawLots.length > 0) {
    lotProjet = rawLots.join(", ");
  } else if (typeof rawLots === "string" && rawLots.trim()) {
    try {
      const parsed = JSON.parse(rawLots);
      if (Array.isArray(parsed) && parsed.length > 0) {
        lotProjet = parsed.join(", ");
      } else if (typeof parsed === "string") {
        lotProjet = parsed;
      }
    } catch {
      lotProjet = rawLots;
    }
  }
  const lotConcerne = lotProjet || constat?.lot_par_defaut || "—";

  const plansAvecAnnos = plans.filter(p => (p.annotations || []).length > 0);
  const plansAGenerer  = plansAvecAnnos.length > 0 ? plansAvecAnnos : plans;

  const CHUNK_SIZE = 3;

  const pages = plansAGenerer.flatMap(plan => {
    const annos     = plan.annotations || [];
    const imgSrc    = toImgSrc(plan.cropped_image);
    const localParts = [plan.batiment, plan.niveau, plan.designation].filter(Boolean);
    const localUniq  = localParts.filter((part, i) =>
      !localParts.slice(0, i).some(prev => prev.includes(part) || part.includes(prev))
    );
    //const localFull = localUniq.join(" - ");
    const local     = [plan.batiment, plan.niveau].filter(Boolean).join(" - ");

    // Découpage des remarques par tranche de 4 max
    const annosChunks = [];
    if (annos.length === 0) {
      annosChunks.push([]);
    } else {
      for (let i = 0; i < annos.length; i += CHUNK_SIZE) {
        annosChunks.push(annos.slice(i, i + CHUNK_SIZE));
      }
    }

    /* Plan de repérage complet avec les pins du plan */
    const pins = annos.map(a => {
      const c = a.statut_reception === "R" ? "#008000" : a.statut_reception === "RAR" ? "#000" : "#ff0000";
      return `<div style="position:absolute;left:${a.x}%;top:${a.y}%;transform:translate(-50%,-50%);
        width:20px;height:20px;border-radius:50%;background:${c};border:2px solid #fff;
        box-shadow:0 1px 4px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;
        font-size:9px;font-weight:700;color:#fff;z-index:10;">${a.numero}</div>`;
    }).join("");

    const planReperage = imgSrc
      ? `<div class="plan-wrapper">
           <img src="${imgSrc}" class="plan-img" alt="Plan de localisation"/>
           ${pins}
         </div>`
      : `<div class="plan-no-img">Plan non disponible</div>`;

    return annosChunks.map((annosChunk) => {
      /* 1. Tableau des réserves pour cette tranche (4 remarques max) */
      const lignes = annosChunk.map((a, index) => {
        const dateAnno = fmt(a.updated_at || a.created_at || constat.date_constat);
        const statutValue = normalizeStatutReception(a.statut_reception || a.statut || "NR");
        const remarquesDescriptions = (a.descriptions || [])
          .filter((description) => description.remarque?.trim())
          .map((description) => `<div><strong>${escapeHtml(description.nom)} :</strong> ${escapeHtml(description.remarque.trim())}</div>`)
          .join("") || "—";

        // Photos de l'annotation spécifique avec légende "référence n° n"
        const photos = a.photos || [];
        const photosHtml = photos.map(ph => {
          let src = "";
          if (typeof ph === "string") {
            src = ph.startsWith("data:") ? ph : `data:image/png;base64,${ph}`;
          } else if (ph?.donnees) {
            src = `data:${ph.mime_type || "image/jpeg"};base64,${ph.donnees}`;
          } else if (ph?.url) {
            src = ph.url;
          }
          if (!src) return "";
          return `
            <div class="photo-card-inline">
              <img src="${src}" class="photo-img" alt="remarque ${a.numero}"/>
              <!--<div class="photo-legende">Observation Réf° ${a.numero}</div> -->
            </div>`;
        }).filter(Boolean).join("");

        return `
        <tr>
          <td class="td-num">${a.numero}</td>
          <td class="td-rem">
            <div class="remarque-txt">${remarquesDescriptions}</div>
            ${photosHtml ? `<div class="remarque-photos">${photosHtml}</div>` : ""}
          </td>
          <td class="td-rem">${a.lot || "—"}</td>
          <td class="td-lot">${lotConcerne}</td>
          <td class="td-date">${dateAnno}</td>
          <td class="td-date"><span class="status-badge status-${statutValue.toLowerCase()}">${statutValue}</span></td>
        </tr>`;
      }).join("");

      return `
        <div class="page">
          ${buildHeader(logoSrc, projetNom, maitreOuvrage)}
          <div class="page-body">

            <!-- 1. Tableau des réserves (4 remarques max par page) -->
            <table class="reserve-table">
              <thead>
                <tr>
                  <th class="th-num">Réf.</th>
                  <th class="th-rem">Remarques à reprendre suivant localisation sur le plan</th>
                  <th class="th-num">Ouvrage</th>
                  <th class="th-num">Lot concerné</th>
                  <th class="th-num">Date</th>
                  <th class="th-num">statut</th>
                </tr>
              </thead>
              <tbody>${lignes}</tbody>
            </table>

            <!-- 2. Plan de repérage -->
            <div class="plan-reperage-bloc">
              <div class="plan-reperage-titre">Plan de localisation - ${local}</div>
              <div class="plan-reperage-img">${planReperage}</div>
            </div>

            <!-- indice -->
            <p style="font-size:9pt;color:#ff0000;background:#fff">
              non réceptionnable
              <span style="display:inline-block;width:18px;height:18px;line-height:18px;margin-top:10px;text-align:center;background:#ff0000;color:#fff;border-radius:10%;font-size:8pt;font-weight:bold;">NR</span>
            </p>
            <p style="font-size:9pt;color:#000;background:#fff">
              réceptionnable avec réserve
              <span style="display:inline-block;width:20px;height:18px;line-height:18px;text-align:center;background:#000;color:#fff;border-radius:10%;font-size:8pt;font-weight:bold;">RAR</span>
            </p>
            <p style="font-size:9pt;color:#008000;background:#fff">
              réceptionnable 
              <span style="display:inline-block;width:18px;height:18px;line-height:18px;text-align:center;background:#008000;color:#fff;border-radius:10%;font-size:8pt;font-weight:bold;">R</span>
            </p>

          </div>

          <div class="page-footer">
            SIRET : 789 745 593 00028
          </div>
        </div>`;
    });
  }).join("");

  const css = `
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:'Calibri','Helvetica Neue',Arial,sans-serif;font-size:9pt;color:#1e293b;background:#fff}
    .page{page-break-after:always;padding:10px 14px;min-height:1090px;display:flex;flex-direction:column;justify-content:space-between;box-sizing:border-box;}
    .page:last-child{page-break-after:auto}
    .page-body{flex:1;display:block;}

    /* Header */
    .header-wrap{border:1px solid #ffffffff;margin-bottom:12px;}
    .header-top{display:flex;align-items:center;justify-content:space-between;padding:6px 10px;gap:12px;}
    .header-logo{padding:4px 8px;display:flex;align-items:center;justify-content:flex-start;min-width:110px;}
    .header-logo img{max-height:64px;max-width:130px;object-fit:contain;display:block;}
    .header-logo-txt{font-size:14pt;font-weight:900;color:#dc2626;}

    .header-title-box{border:1.5px solid #1e3a5f;border-radius:8px;padding:6px 150px;background:#f8fafc;
                      display:inline-flex;align-items:center;justify-content:center;text-align:center;}
    .header-title-text{font-size:11pt;font-weight:700;color:#1e3a5f;text-transform:uppercase;letter-spacing:.05em;}

    .header-top-right{min-width:110px;text-align:right;font-size:8.5pt;color:#1e293b;
                      display:flex;flex-direction:column;align-items:flex-end;justify-content:center;}
    .header-mdo-label{font-size:7.5pt;font-weight:600;color:#64748b;text-transform:uppercase;letter-spacing:.04em;margin-bottom:2px;}
    .header-mdo-val{font-size:9.5pt;font-weight:700;color:#1e293b;}

    .header-sub{display:flex;align-items:stretch;justify-content:center;padding-top:4px;margin-top:4px;}
    .header-top-left{font-size:9pt;text-align:center;font-weight:700;color:#1e293b;min-width:80px;width:100%;}

    /* Tableau des réserves */
    .reserve-table{width:100%;border-collapse:collapse;font-size:8pt;margin-bottom:15px;}
    .reserve-table th{background:#fff;color:#1e293b;padding:6px 7px;font-weight:700;
                      border:1.5px solid #1e293b;text-align:center;font-size:7.5pt;}
    .reserve-table td{padding:5px 7px;border:1px solid #cbd5e1;vertical-align:middle;}
    .th-num{width:80px;}
    .th-rem{font-style:italic;font-weight:700;}
    .td-num{text-align:center;}
    .td-lot{text-align:center;font-size:8pt;font-weight:600;color:#1e293b;}
    .remarque-txt{font-size:8pt;margin-bottom:6px;}
    .remarque-photos{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px;}
    .photo-card-inline{display:flex;flex-direction:column;align-items:center;gap:3px;}
    .photo-img{width:140px;height:110px;object-fit:cover;border:1px solid #b6c6da;
               border-radius:3px;display:block;}
    .photo-legende{font-size:7.5pt;font-weight:600;color:#475569;text-align:center;}
    .status-badge{display:inline-block;padding:2px 8px;border-radius:10%;font-size:7.5pt;font-weight:700;letter-spacing:.04em;}
    .status-nr{background:#ff0000;color:#fff;}
    .status-rar{background:#000;color:#fff;}
    .status-r{background:#008000;color:#fff;}

    /* Plan de repérage (remplit son conteneur avec pins proportionnels) */
    .plan-reperage-bloc{border:1px solid #b6c6da;border-radius:4px;overflow:hidden;
                         page-break-inside:avoid;break-inside:avoid;page-break-before:auto;
                         margin-top:15px;}
    .plan-reperage-titre{background:#dbe5f1;color:#1e3a5f;font-size:8.5pt;font-weight:700;
                          padding:6px 10px;border-bottom:1px solid #b6c6da;letter-spacing:.04em;}
    .plan-reperage-img{padding:8px 10px;display:flex;justify-content:center;align-items:center;background:#f8fafc;}
    .plan-wrapper{position:relative;display:inline-block;line-height:0;width:98%;max-width:98%;text-align:center;}
    .plan-img{width:100%;height:auto;max-height:480px;object-fit:contain;display:block;margin:0 auto;border:1px solid #b6c6da;border-radius:3px;}
    .plan-no-img{height:100px;display:flex;align-items:center;justify-content:center;
                  color:#94a3b8;font-size:9pt;font-style:italic;}

    /* Footer */
    .page-footer{text-align:center;font-size:8pt;color:#475569;font-weight:500;
                 margin-top:10px;letter-spacing:.04em;}
  `;

  return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><style>${css}</style></head><body>${pages}</body></html>`;
}

function buildHeader(logoSrc, projetNom, maitreDoeuvre) {
  const mdoAffiche = (maitreDoeuvre || "").trim();
  const hasMdoPrefix = /^ma[îi]tre\s+d['’]?[œoe]uvre/i.test(mdoAffiche);

  return `
    <div class="header-wrap">
      <div class="header-top">
        <div class="header-logo">
          ${logoSrc ? `<img src="${logoSrc}" alt="logo"/>` : `<div class="header-logo-txt">LOGO</div>`}
        </div>
        
        <div class="header-title-box">
          <span class="header-title-text">réception de supports
          ${projetNom ? `
        <div class="header-sub">
          <div class="header-top-left">${projetNom}</div>
        </div>
      ` : ""}</span>
        </div>

        <div class="header-top-right">
          ${mdoAffiche ? `
            ${hasMdoPrefix ? "" : `<div class="header-mdo-label">Maître d'ouvrage</div>`}
            <div class="header-mdo-val">${mdoAffiche}</div>
          ` : ""}
        </div>
      </div>
      
    </div>`;
}
