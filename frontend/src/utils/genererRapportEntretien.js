import { buildHeader, fmt, wrapHTML } from "./pvHelpers.js";

export function genererRapportEntretien(projet, data = {}, logoPV = null) {
  const {
    date           = "",
    heure          = "",
    objet          = "",
    participants   = [{ nom: "", role: "" }],
    avancement     = "",
    pointsPositifs = "",
    problemes      = "",
    decisions      = [{ action: "", responsable: "", delai: "" }],
    prochaineDate  = "",
    observations   = "",
  } = data;

  // Faux constat pour réutiliser buildHeader
  const fakeConstat = {
    projet_nom:    projet.nom,
    maitre_douvrage: projet.maitre_douvrage || "",
    date_constat:  date,
    reference_doc: "",
    titre_constat: "Rapport d'entretien",
  };

  const header = buildHeader(fakeConstat, "Rapport d'entretien de chantier", null, logoPV);

  const participantsRows = participants
    .filter(p => p.nom?.trim())
    .map(p => `<tr><td>${p.nom}</td><td>${p.role || "—"}</td><td></td></tr>`)
    .join("") || `<tr><td></td><td></td><td></td></tr>`.repeat(4);

  const decisionsRows = decisions
    .filter(d => d.action?.trim())
    .map(d => `<tr><td>${d.action}</td><td>${d.responsable || "—"}</td><td>${d.delai || "—"}</td></tr>`)
    .join("") || `<tr><td></td><td></td><td></td></tr>`.repeat(3);

  const infosProjet = [
    ["Opération",        projet.nom],
    ["Adresse",          projet.adresse || "—"],
    ["Maître d'ouvrage", projet.maitre_douvrage || "—"],
    ["Maître d'œuvre",   projet.maitre_doeuvre  || "—"],
    ["Entreprise",       projet.entreprise      || "—"],
    ["Phase",            projet.phase           || "—"],
  ].map(([l, v]) => `<p class="info-line"><strong>${l} :</strong> ${v}</p>`).join("");

  const body = `
    <div class="page">${header}
      <div class="page-body">

        <div class="section-titre">INFORMATIONS GÉNÉRALES</div>
        ${infosProjet}
        <p class="info-line"><strong>Date de la visite :</strong> ${fmt(date)}${heure ? " à " + heure : ""}</p>
        <p class="info-line"><strong>Objet :</strong> ${objet || "—"}</p>

        <div class="section-titre" style="margin-top:20px">PARTICIPANTS</div>
        <table class="presences-table">
          <thead><tr><th>Nom / Prénom</th><th>Rôle / Organisme</th><th>Visa</th></tr></thead>
          <tbody>${participantsRows}</tbody>
        </table>

        <div class="section-titre" style="margin-top:20px">ÉTAT D'AVANCEMENT</div>
        <p class="info-line">${avancement || "—"}</p>

        <div class="section-titre" style="margin-top:20px">POINTS OBSERVÉS</div>
        <table class="obs-table">
          <thead><tr><th style="width:50%">Points positifs</th><th>Problèmes / Points négatifs</th></tr></thead>
          <tbody>
            <tr>
              <td style="vertical-align:top;min-height:60px">${pointsPositifs || "—"}</td>
              <td style="vertical-align:top;min-height:60px">${problemes || "—"}</td>
            </tr>
          </tbody>
        </table>

        <div class="section-titre" style="margin-top:20px">DÉCISIONS ET ACTIONS</div>
        <table class="obs-table">
          <thead><tr><th>Action à mener</th><th style="width:140px">Responsable</th><th style="width:100px">Délai</th></tr></thead>
          <tbody>${decisionsRows}</tbody>
        </table>

        ${prochaineDate ? `
        <div class="section-titre" style="margin-top:20px">PROCHAINE RÉUNION</div>
        <p class="info-line"><strong>Date prévue :</strong> ${fmt(prochaineDate)}</p>` : ""}

        ${observations ? `
        <div class="section-titre" style="margin-top:20px">OBSERVATIONS DIVERSES</div>
        <p class="info-line">${observations}</p>` : ""}

        <div class="visa-bloc">
          <p class="info-line"><strong>Signatures :</strong></p>
          <div class="visa-grid">
            <div class="visa-cell"><div class="visa-cell-lbl">Entreprise</div></div>
            <div class="visa-cell"><div class="visa-cell-lbl">Maître d'œuvre</div></div>
            <div class="visa-cell"><div class="visa-cell-lbl">Maître d'ouvrage</div></div>
          </div>
        </div>

      </div>
    </div>`;

  return wrapHTML(body);
}
