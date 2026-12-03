import { buildHeader, buildPagesPlans, fmt, fmtDatetime, emptyRows, wrapHTML, genererBlocSignatures } from "./pvHelpers.js";

export function genererPVFumigene(constat, plans, pvData = {}, logoPV = null, batimentActuel = null) {
  const {
    dateHeureDebut      = "",
    dateHeureFin        = "",
    typeToiture         = "accessible",
    resultatFumigene    = "conforme",
    localisationFuites  = "",
    observations        = "",
    signatures          = [],
  } = pvData;

  const titre  = constat.titre_constat || "PV fumigène";
  const header = buildHeader(constat, titre, batimentActuel, logoPV);

  // Zones toiture : bâtiment / niveau détectés sur les plans
  const combos = [];
  const seen = new Set();
  plans.forEach((p) => {
    const bat = p.batiment || "—";
    const niv = p.niveau   || "—";
    const cle = `${bat}|${niv}`;
    if (!seen.has(cle)) { seen.add(cle); combos.push({ bat, niv }); }
  });
  const zonesBloc = combos.map(({ bat, niv }) =>
    `<tr>
      <td style="font-size:10pt;font-weight:700;padding:4px 0;width:55%">Toiture — Bâtiment ${bat} / ${niv} :</td>
      <td style="font-size:10pt;padding:4px 0;border-bottom:1px solid #94a3b8">${typeToiture === "inaccessible" ? "Inaccessible" : "Accessible"}</td>
    </tr>`
  ).join("");

  const typeLabel   = typeToiture === "inaccessible" ? "Toiture terrasse inaccessible" : "Toiture terrasse accessible";
  const conforme    = resultatFumigene === "conforme";
  const nonConforme = resultatFumigene === "non_conforme";

  // ── Page de garde ──────────────────────────────────────────────────────────
  const garde = `
    <div class="page">${header}
      <div class="page-body">

        <div class="garde-banniere">PROCÈS-VERBAL D'ESSAI FUMIGÈNE</div>

        <table class="garde-table">
          <tbody>
            <tr><td class="garde-td-lbl">Nom de l'opération</td><td class="garde-td-val">${constat.projet_nom}</td></tr>
            <tr><td class="garde-td-lbl">Entreprise titulaire du lot</td><td class="garde-td-val">${constat.lot_par_defaut || "—"}</td></tr>
            <tr><td class="garde-td-lbl">Type de toiture</td><td class="garde-td-val">${typeLabel}</td></tr>
            <tr><td class="garde-td-lbl">Date du constat</td><td class="garde-td-val">${fmt(constat.date_constat)}</td></tr>
            <tr><td class="garde-td-lbl">Début de l'essai</td><td class="garde-td-val">${fmtDatetime(dateHeureDebut)}</td></tr>
            <tr><td class="garde-td-lbl">Fin de l'essai</td><td class="garde-td-val">${fmtDatetime(dateHeureFin)}</td></tr>
          </tbody>
        </table>

        <div class="garde-objet-bloc">
          <p class="garde-objet-titre">Objet de l'essai</p>
          <p class="garde-objet-texte">
            Vérification de l'étanchéité de la toiture terrasse par injection de fumée.
            L'essai a pour but de détecter toute sortie de fumée visible depuis l'extérieur
            ou les locaux sous-jacents, révélant la présence de défauts d'étanchéité.
            L'essai est réalisé conformément aux prescriptions du CCTP.
          </p>
        </div>

        ${combos.length ? `
        <div class="garde-zones-bloc">
          <p class="garde-objet-titre">Zones concernées</p>
          <table class="garde-zones-table">
            <thead><tr><th>Bâtiment</th><th>Niveau</th><th>Type</th></tr></thead>
            <tbody>
              ${combos.map(({ bat, niv }) => `<tr><td>${bat}</td><td>${niv}</td><td>${typeLabel}</td></tr>`).join("")}
            </tbody>
          </table>
        </div>` : ""}

        <div class="garde-resultat-bloc garde-resultat-${resultatFumigene}">
          <span class="garde-resultat-icone">${conforme ? "✔" : "✘"}</span>
          <span class="garde-resultat-texte">${conforme ? "Essai conforme — Aucune sortie de fumée détectée" : "Essai non conforme — Infiltration(s) repérée(s)"}</span>
        </div>

      </div>
    </div>`;

  // ── Page essai ─────────────────────────────────────────────────────────────
  const essai = `
    <div class="page">${header}
      <div class="page-body">
        <div class="essai-titre-bloc">ESSAI FUMIGÈNE — ${typeLabel.toUpperCase()}</div>

        <p class="essai-protocole">
          Injection de fumée sous la toiture afin de détecter toute infiltration.
          L'essai consiste à repérer les sorties de fumée visibles depuis l'extérieur
          ou les locaux sous-jacents, révélant la présence de défauts d'étanchéité.
          L'essai est réalisé conformément aux prescriptions du CCTP.
        </p>

        <table class="essai-dates-table">
          <tbody>
            ${zonesBloc}
            <tr>
              <td class="essai-dt-lbl"><strong>Date et heure de début de l'essai :</strong></td>
              <td class="essai-dt-val">${fmtDatetime(dateHeureDebut)}</td>
            </tr>
            <tr>
              <td class="essai-dt-lbl"><strong>Date et heure de fin de l'essai :</strong></td>
              <td class="essai-dt-val">${fmtDatetime(dateHeureFin)}</td>
            </tr>
          </tbody>
        </table>

        <p class="essai-label" style="margin-top:18px"><strong>Constats :</strong></p>
        <div class="essai-constats">
          <label class="essai-checkbox-row">
            <span class="essai-checkbox ${conforme ? "essai-checkbox-checked" : ""}">
              ${conforme ? "✕" : "□"}
            </span>
            <span>Aucune sortie de fumée détectée — étanchéité conforme</span>
          </label>
          <label class="essai-checkbox-row">
            <span class="essai-checkbox ${nonConforme ? "essai-checkbox-checked" : ""}">
              ${nonConforme ? "✕" : "□"}
            </span>
            <span>Sortie(s) de fumée détectée(s) — infiltration(s) repérée(s) :</span>
          </label>
          ${nonConforme && localisationFuites
            ? `<p class="essai-label-light" style="margin-left:24px">${localisationFuites}</p>`
            : `<div class="essai-field-line" style="margin-left:24px"></div>
               <div class="essai-field-line" style="margin-left:24px"></div>`
          }
        </div>

        ${observations ? `
        <p class="essai-label" style="margin-top:12px"><strong>Observations :</strong></p>
        <p class="essai-line">${observations}</p>` : ""}

        <p class="essai-photos-note">Intégrer au PV des photos de l'essai et du constat</p>

        <div class="essai-visa-bloc">
          <p class="essai-label"><strong>Visa</strong></p>
          <div class="visa-grid">
            <div class="visa-cell"><div class="visa-cell-lbl">Entreprise</div></div>
            <div class="visa-cell"><div class="visa-cell-lbl">Maître d'œuvre</div></div>
            <div class="visa-cell"><div class="visa-cell-lbl">Maître d'ouvrage</div></div>
          </div>
        </div>
        ${genererBlocSignatures(signatures)}
      </div>
    </div>`;

  const cssExtra = `
    .garde-banniere{background:#1e3a5f;color:#fff;text-align:center;font-size:13pt;
                    font-weight:700;letter-spacing:.08em;padding:14px 0;margin-bottom:24px;
                    border-radius:2px}
    .garde-table{width:100%;border-collapse:collapse;margin-bottom:24px}
    .garde-td-lbl{font-size:10pt;font-weight:700;color:#1e3a5f;padding:8px 12px;
                  background:#f1f5f9;border:1px solid #cbd5e1;width:42%}
    .garde-td-val{font-size:10pt;padding:8px 12px;border:1px solid #cbd5e1}
    .garde-objet-bloc{background:#f8fafc;border-left:4px solid #1e3a5f;
                      padding:12px 16px;margin-bottom:20px}
    .garde-objet-titre{font-size:10pt;font-weight:700;color:#1e3a5f;margin:0 0 6px 0}
    .garde-objet-texte{font-size:10pt;line-height:1.7;margin:0;color:#334155}
    .garde-zones-bloc{margin-bottom:20px}
    .garde-zones-table{width:100%;border-collapse:collapse}
    .garde-zones-table th{background:#e8edf2;font-size:9pt;font-weight:700;color:#1e3a5f;
                          padding:6px 10px;border:1px solid #cbd5e1;text-align:left}
    .garde-zones-table td{font-size:10pt;padding:6px 10px;border:1px solid #cbd5e1}
    .garde-resultat-bloc{display:flex;align-items:center;gap:12px;padding:14px 18px;
                         border-radius:4px;margin-top:8px;font-size:11pt;font-weight:700}
    .garde-resultat-conforme{background:#dcfce7;border:1px solid #86efac;color:#166534}
    .garde-resultat-non_conforme{background:#fee2e2;border:1px solid #fca5a5;color:#991b1b}
    .garde-resultat-icone{font-size:16pt;line-height:1}
    .essai-titre-bloc{background:#e8edf2;border:1px solid #b6c6da;text-align:center;
                      font-size:10pt;font-weight:700;color:#1e3a5f;padding:8px 0;
                      margin-bottom:18px;letter-spacing:.06em}
    .essai-protocole{font-size:10pt;line-height:1.6;margin:0 0 16px 0}
    .essai-label{font-size:10pt;font-weight:700;margin-bottom:4px}
    .essai-label-light{font-size:8.5pt;font-style:italic;color:#475569;margin-bottom:6px}
    .essai-field-line{border-bottom:1px solid #94a3b8;margin:10px 0}
    .essai-line{font-size:10pt;margin-bottom:6px}
    .essai-dates-table{width:100%;border-collapse:collapse;margin:14px 0}
    .essai-dt-lbl{font-size:10pt;font-weight:700;padding:6px 0;width:55%}
    .essai-dt-val{font-size:10pt;padding:6px 0;border-bottom:1px solid #94a3b8}
    .essai-constats{margin:10px 0 18px 0}
    .essai-checkbox-row{display:flex;align-items:flex-start;gap:8px;font-size:10pt;margin-bottom:8px}
    .essai-checkbox{font-size:13pt;line-height:1;min-width:18px;color:#1e293b}
    .essai-checkbox-checked{font-weight:700}
    .essai-photos-note{color:#dc2626;font-weight:700;font-size:10pt;text-align:right;margin:18px 0 24px 0}
    .essai-visa-bloc{margin-top:16px}
    .visa-grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px;margin-top:10px}
    .visa-cell{border:1px solid #b6c6da;padding:10px;min-height:70px}
    .visa-cell-lbl{font-size:8pt;font-weight:700;color:#1e3a5f;margin-bottom:6px}
  `;

  return wrapHTML(garde + essai + buildPagesPlans(plans, header), cssExtra);
}
