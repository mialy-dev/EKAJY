import { buildHeader, buildPagesPlans, fmt, emptyRows, wrapHTML, genererBlocSignatures } from "./pvHelpers.js";
import { lireEntete } from "../hooks/useEntete.js";

// ── PV de Réception ──────────────────────────────────────────────────────────
// export function genererPVReception(constat, plans, pvData = {}, logoPV = null, batimentActuel = null) {
//   const {
//     personnesPresentes = [{ nom: "" }],
//     reservesEmises     = "",
//     decision           = "avec_reserves",
//     observations       = "",
//     signatures         = [],
//   } = pvData;

//   const titre  = constat.titre_constat || "Réception";
//   const header = buildHeader(constat, titre, batimentActuel, logoPV);

//   const personnesRows = personnesPresentes
//     .filter((p) => p.nom?.trim())
//     .map((p) => `<tr><td>${p.nom}</td><td></td></tr>`)
//     .join("") || emptyRows(5);

//   const isSansRes = decision === "sans_reserves";
//   const isAvecRes = decision === "avec_reserves";
//   const isRefus   = decision === "refus";

//   const page = `
//     <div class="page">${header}
//       <div class="page-body">
//         <div class="section-titre">INFORMATIONS GÉNÉRALES</div>
//         <p class="info-line"><strong>Nom de l'opération :</strong> ${constat.projet_nom}</p>
//         <p class="info-line"><strong>Lot :</strong> ${constat.lot_par_defaut || "—"}</p>
//         <p class="info-line"><strong>Date de réception :</strong> ${fmt(constat.date_constat)}</p>
//         <p class="info-line"><strong>Phase :</strong> ${constat.phase_controle || "—"}</p>

//         <div class="section-titre" style="margin-top:20px">PERSONNES PRÉSENTES</div>
//         <table class="presences-table">
//           <thead><tr><th>Nom / Prénom / Organisme</th><th>Visa</th></tr></thead>
//           <tbody>${personnesRows}</tbody>
//         </table>

//         <div class="section-titre" style="margin-top:20px">DÉCISION DE RÉCEPTION</div>
//         <div style="margin:12px 0 18px 0">
//           <div class="checkbox-row">
//             <span class="cb ${isSansRes ? "cb-checked" : ""}">${isSansRes ? "✕" : "□"}</span>
//             <span>Réception <strong>sans réserves</strong></span>
//           </div>
//           <div class="checkbox-row">
//             <span class="cb ${isAvecRes ? "cb-checked" : ""}">${isAvecRes ? "✕" : "□"}</span>
//             <span>Réception <strong>avec réserves</strong> (voir liste ci-dessous)</span>
//           </div>
//           <div class="checkbox-row">
//             <span class="cb ${isRefus ? "cb-checked" : ""}">${isRefus ? "✕" : "□"}</span>
//             <span><strong>Refus de réception</strong></span>
//           </div>
//         </div>

//         ${reservesEmises ? `
//         <div class="section-titre">RÉSERVES ÉMISES</div>
//         <p class="info-line" style="white-space:pre-line">${reservesEmises}</p>` : ""}

//         ${observations ? `
//         <div class="section-titre">OBSERVATIONS</div>
//         <p class="info-line">${observations}</p>` : ""}

//         <div class="visa-bloc">
//           <div class="visa-grid">
//             <div class="visa-cell"><div class="visa-cell-lbl">Maître d'ouvrage</div></div>
//             <div class="visa-cell"><div class="visa-cell-lbl">Maître d'œuvre</div></div>
//             <div class="visa-cell"><div class="visa-cell-lbl">Entreprise</div></div>
//           </div>
//         </div>
//         ${genererBlocSignatures(signatures)}
//       </div>
//     </div>`;

//   const pagesPlans = buildPagesPlans(plans, header, true);
//   return wrapHTML(page + pagesPlans);
// }

// ── OPR (Opérations Préalables à la Réception) ───────────────────────────────
export function genererPVOPR(constat, plans, pvData = {}, logoPV = null, batimentActuel = null) {
  const {
    personnesPresentes = [{ nom: "" }],
    observations       = "",
    signatures         = [],
  } = pvData;

  const titre  = constat.titre_constat || "OPR";
  const header = buildHeader(constat, titre, batimentActuel, logoPV);

  const personnesRows = personnesPresentes
    .filter((p) => p.nom?.trim())
    .map((p) => `<tr><td>${p.nom}</td><td></td></tr>`)
    .join("") || emptyRows(5);

  const toutesAnnotations = plans.flatMap((plan) =>
    (plan.annotations || []).map((a) => ({
      ...a,
      plan_designation: plan.designation || "—",
      plan_batiment:    plan.batiment    || "—",
      plan_niveau:      plan.niveau      || "—",
    }))
  );

  const lignes = toutesAnnotations.length > 0
    ? toutesAnnotations.map((a) => `
        <tr>
          <td style="text-align:center;font-weight:700">${a.numero}</td>
          <td>${a.plan_batiment} / ${a.plan_niveau} / ${a.plan_designation}</td>
          <td>${a.lot || "—"}</td>
          <td>${a.remarque || "—"}</td>
          <td></td>
        </tr>`).join("")
    : `<tr><td colspan="5" style="text-align:center;color:#94a3b8;font-style:italic;padding:16px">Aucune réserve OPR</td></tr>`;

  const page = `
    <div class="page">${header}
      <div class="page-body">
        <div class="section-titre">INFORMATIONS GÉNÉRALES</div>
        <p class="info-line"><strong>Nom de l'opération :</strong> ${constat.projet_nom}</p>
        <p class="info-line"><strong>Lot :</strong> ${constat.lot_par_defaut || "—"}</p>
        <p class="info-line"><strong>Date OPR :</strong> ${fmt(constat.date_constat)}</p>

        <div class="section-titre" style="margin-top:20px">PERSONNES PRÉSENTES</div>
        <table class="presences-table">
          <thead><tr><th>Nom / Prénom / Organisme</th><th>Visa</th></tr></thead>
          <tbody>${personnesRows}</tbody>
        </table>

        <div class="section-titre" style="margin-top:20px">LISTE DES RÉSERVES OPR</div>
        <table class="obs-table">
          <thead>
            <tr>
              <th style="width:36px;text-align:center">#</th>
              <th>Localisation</th>
              <th style="width:80px">Lot</th>
              <th>Description</th>
              <th style="width:100px">Date levée prévue</th>
            </tr>
          </thead>
          <tbody>${lignes}</tbody>
        </table>

        ${observations ? `
        <div class="section-titre" style="margin-top:20px">OBSERVATIONS</div>
        <p class="info-line">${observations}</p>` : ""}

        <div class="visa-bloc">
          <div class="visa-grid">
            <div class="visa-cell"><div class="visa-cell-lbl">Maître d'ouvrage</div></div>
            <div class="visa-cell"><div class="visa-cell-lbl">Maître d'œuvre</div></div>
            <div class="visa-cell"><div class="visa-cell-lbl">Entreprise</div></div>
          </div>
        </div>
        ${genererBlocSignatures(signatures)}
      </div>
    </div>`;

  const pagesPlans = buildPagesPlans(plans, header);
  return wrapHTML(page + pagesPlans);
}

// ── Quitus Travaux (style ETC.Sarl) ──────────────────────────────────────────
export function genererQuitusT(constat, plans, pvData = {}, logoPV = null, batimentActuel = null) {
  const {
    operation               = "",
    batiment                = batimentActuel || "",
    niveau                  = "",
    numero                  = "",
    descriptionDegats       = "",
    descriptionIntervention = "",
    signatures              = [],
  } = pvData;

  const entete       = lireEntete();
  const logoEffectif = logoPV || constat.logo_maitre_douvrage || entete.logo || null;

  const CSS_QUITUS = `
    body{font-family:'Calibri','Helvetica Neue',Arial,sans-serif;font-size:10pt;color:#000;background:#fff}
    .page{page-break-after:always;padding:20px 28px}
    .page:last-child{page-break-after:auto}
    .q-header{display:flex;align-items:flex-start;gap:20px;margin-bottom:18px;border-bottom:2px solid #000;padding-bottom:12px}
    .q-logo{flex-shrink:0}
    .q-logo img{max-height:72px;max-width:110px;object-fit:contain;display:block}
    .q-logo-placeholder{width:90px;height:72px;border:2px solid #f0c000;border-radius:4px;
      display:flex;align-items:center;justify-content:center;
      font-size:14pt;font-weight:900;color:#f0c000;letter-spacing:-1px}
    .q-coords{flex:1;font-size:9pt;line-height:1.6;color:#1e3a5f}
    .q-coords strong{font-size:12pt;font-weight:900;color:#000;display:block;margin-bottom:2px}
    .q-title-box{border:2px solid #000;text-align:center;padding:10px 0;margin-bottom:18px}
    .q-title{font-size:14pt;font-weight:900;letter-spacing:.06em}
    .q-section{display:grid;grid-template-columns:140px 1fr;border:1px solid #000;margin-bottom:10px}
    .q-section-label{background:#fff;font-weight:700;font-size:9.5pt;padding:10px 12px;
      display:flex;align-items:center;border-right:1px solid #000;text-transform:uppercase}
    .q-section-body{display:flex;flex-direction:column}
    .q-row{display:grid;grid-template-columns:110px 1fr;border-bottom:1px solid #000}
    .q-row:last-child{border-bottom:none}
    .q-row-label{font-weight:700;font-size:9pt;padding:8px 10px;border-right:1px solid #000;
      display:flex;align-items:center}
    .q-row-value{padding:8px 10px;min-height:30px;font-size:9.5pt}
    .q-big-section{border:1px solid #000;margin-bottom:10px}
    .q-big-label{font-weight:700;font-size:9.5pt;padding:10px 12px;border-bottom:1px solid #000;
      text-transform:uppercase;text-align:center}
    .q-big-body{min-height:90px;padding:10px 12px;font-size:9.5pt;white-space:pre-wrap}
    .q-sign-grid{display:grid;grid-template-columns:1fr 1fr 1fr;border:1px solid #000;margin-top:10px}
    .q-sign-cell{border-right:1px solid #000;padding:0}
    .q-sign-cell:last-child{border-right:none}
    .q-sign-header{font-weight:700;font-size:9pt;text-align:center;padding:8px;
      border-bottom:1px solid #000;text-transform:uppercase}
    .q-sign-body{min-height:60px;display:flex;align-items:center;justify-content:center}
    .q-sign-body img{max-width:100%;max-height:55px;object-fit:contain;display:block}
  `;

  const logoBlock = logoEffectif
    ? `<div class="q-logo"><img src="${logoEffectif}" alt="logo" /></div>`
    : `<div class="q-logo"><div class="q-logo-placeholder">${entete.nom?.slice(0,5) || 'LOGO'}</div></div>`;

  const page = `
    <div class="page">
      <div class="q-header">
        ${logoBlock}
        <div class="q-coords">
          <strong>${entete.nom}</strong>
          ${entete.adresse}<br/>
          ${entete.ville}<br/>
          Tel: ${entete.tel}<br/>
          e-mail: ${entete.email}
        </div>
      </div>

      <div class="q-title-box">
        <div class="q-title">QUITUS D'INTERVENTION</div>
      </div>

      <div class="q-section">
        <div class="q-section-label">Opération</div>
        <div class="q-section-body">
          <div class="q-row-value" style="padding:10px 12px;min-height:36px">${operation}</div>
        </div>
      </div>

      <div class="q-section">
        <div class="q-section-label">Localisation</div>
        <div class="q-section-body">
          <div class="q-row"><div class="q-row-label">Bâtiment :</div><div class="q-row-value">${batiment}</div></div>
          <div class="q-row"><div class="q-row-label">Niveau :</div><div class="q-row-value">${niveau}</div></div>
          <div class="q-row"><div class="q-row-label">N° :</div><div class="q-row-value">${numero}</div></div>
        </div>
      </div>

      <div class="q-big-section">
        <div class="q-big-label">Description Dégats</div>
        <div class="q-big-body">${descriptionDegats}</div>
      </div>

      <div class="q-big-section">
        <div class="q-big-label">Description Intervention</div>
        <div class="q-big-body">${descriptionIntervention}</div>
      </div>

      <div class="q-sign-grid">
        <div class="q-sign-cell">
          <div class="q-sign-header">Pour l'Entreprise</div>
          <div class="q-sign-body">${signatures[0]?.dataURL ? `<img src="${signatures[0].dataURL}" alt="signature"/>` : ""}</div>
        </div>
        <div class="q-sign-cell">
          <div class="q-sign-header">Pour l'Occupant</div>
          <div class="q-sign-body">${signatures[1]?.dataURL ? `<img src="${signatures[1].dataURL}" alt="signature"/>` : ""}</div>
        </div>
        <div class="q-sign-cell">
          <div class="q-sign-header">Date</div>
          <div class="q-sign-body"></div>
        </div>
      </div>
    </div>`;

  return wrapHTML(page, CSS_QUITUS);
}

// ── Quitus GPA (Garantie de Parfait Achèvement) ───────────────────────────────
export function genererQuitusGPA(constat, plans, pvData = {}, logoPV = null, batimentActuel = null) {
  const {
    personnesPresentes = [{ nom: "" }],
    dateReception      = "",
    dateFinGPA         = "",
    desordresSignales  = "",
    desordresTraites   = true,
    observations       = "",
    signatures         = [],
  } = pvData;

  const titre  = constat.titre_constat || "Quitus GPA";
  const header = buildHeader(constat, titre, batimentActuel, logoPV);

  const personnesRows = personnesPresentes
    .filter((p) => p.nom?.trim())
    .map((p) => `<tr><td>${p.nom}</td><td></td></tr>`)
    .join("") || emptyRows(4);

  const page = `
    <div class="page">${header}
      <div class="page-body">
        <div class="section-titre">INFORMATIONS GÉNÉRALES</div>
        <p class="info-line"><strong>Nom de l'opération :</strong> ${constat.projet_nom}</p>
        <p class="info-line"><strong>Lot :</strong> ${constat.lot_par_defaut || "—"}</p>
        <p class="info-line"><strong>Date de réception :</strong> ${dateReception ? fmt(dateReception) : "—"}</p>
        <p class="info-line"><strong>Fin de la période GPA :</strong> ${dateFinGPA ? fmt(dateFinGPA) : "—"}</p>
        <p class="info-line"><strong>Date du quitus GPA :</strong> ${fmt(constat.date_constat)}</p>

        <div class="section-titre" style="margin-top:20px">PERSONNES PRÉSENTES</div>
        <table class="presences-table">
          <thead><tr><th>Nom / Prénom / Organisme</th><th>Visa</th></tr></thead>
          <tbody>${personnesRows}</tbody>
        </table>

        <div class="section-titre" style="margin-top:20px">DÉSORDRES SIGNALÉS PENDANT LA GPA</div>
        ${desordresSignales
          ? `<p class="info-line" style="white-space:pre-line">${desordresSignales}</p>`
          : `<p class="info-line" style="color:#94a3b8;font-style:italic">Aucun désordre signalé pendant la période de GPA.</p>`
        }

        <div class="section-titre" style="margin-top:20px">CONSTAT DE FIN DE GPA</div>
        <div style="margin:12px 0 18px 0">
          <div class="checkbox-row">
            <span class="cb ${desordresTraites ? "cb-checked" : ""}">${desordresTraites ? "✕" : "□"}</span>
            <span>Tous les désordres signalés ont été <strong>traités et levés</strong></span>
          </div>
          <div class="checkbox-row">
            <span class="cb ${!desordresTraites ? "cb-checked" : ""}">${!desordresTraites ? "✕" : "□"}</span>
            <span>Des désordres restent <strong>en attente de traitement</strong></span>
          </div>
        </div>
        <p class="info-line">
          Le présent quitus GPA atteste la fin de la période de garantie de parfait achèvement
          pour le lot <strong>${constat.lot_par_defaut || "—"}</strong>.
        </p>

        ${observations ? `
        <div class="section-titre" style="margin-top:20px">OBSERVATIONS</div>
        <p class="info-line">${observations}</p>` : ""}

        <div class="visa-bloc">
          <div class="visa-grid">
            <div class="visa-cell"><div class="visa-cell-lbl">Maître d'ouvrage</div></div>
            <div class="visa-cell"><div class="visa-cell-lbl">Maître d'œuvre</div></div>
            <div class="visa-cell"><div class="visa-cell-lbl">Entreprise</div></div>
          </div>
        </div>
        ${genererBlocSignatures(signatures)}
      </div>
    </div>`;

  const pagesPlans = buildPagesPlans(plans, header);
  return wrapHTML(page + pagesPlans);
}
