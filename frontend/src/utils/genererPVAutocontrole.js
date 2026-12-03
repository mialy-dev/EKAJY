import { fmt, wrapHTML, genererBlocSignatures } from "./pvHelpers.js";
import { lireEntete } from "../hooks/useEntete.js";
import { CSS_AUTOCONTROLE } from "./PVAutocontroleStyles.js";

// PV d'autocontrôle et de mise en eau
// ⚠️ Généré via html2canvas (voir export.js) : pas de display:grid, pas de
// gap en flexbox, pas de :has(). Toute image (logo, photos, signature) est
// enveloppée dans un conteneur à taille fixe + overflow:hidden pour garantir
// qu'elle ne déborde jamais — voir PVAutocontroleStyles.js.
export function genererPVAutocontrole(constat, plans, pvData = {}, logoPV = null, batimentActuel = null) {
  const {
    destination         = "",
    dureeObservation    = "48 heures",
    defautsConstates    = [
      "De défaut de mise en œuvre des produits,",
      "De défaut de traitement des points singuliers : évacuations, relevés, …",
    ],
    observationsComplementaires = "",
    photos              = [],          // tableau d'URL/base64 des photos jointes
    signataireNom       = "",
    signataireFonction  = "",
    signatures          = [],
  } = pvData;

  const entete       = lireEntete();
  const logoEffectif = logoPV || constat.logo_maitre_douvrage || entete.logo || null;
  const titre        = constat.titre_constat || "PV D'AUTOCONTRÔLE ET DE MISE EN EAU";

  // LOCALISATION : on suit le même pattern que genererPVOPR (toutesAnnotations),
  // où le niveau vient de plan.niveau, pas d'un champ constat.niveau qui
  // n'existe pas. On regroupe les niveaux distincts présents dans `plans`
  // (généralement un seul, puisque le PV d'autocontrôle porte sur un
  // ensemble d'ouvrages localisé).
  const niveaux = [...new Set(
    (plans || [])
      .map((p) => p.niveau)
      .filter((n) => n && n.trim())
  )];
  const localisation = niveaux.length > 0
    ? niveaux.join(", ")
    : (batimentActuel || "—");

  // ZONE / LOT : comme pour le PV de mise en eau, on déduit le nom de la
  // zone (lot) depuis les annotations des plans si l'utilisateur n'a pas
  // saisi manuellement le champ "destination".
  const lotsAnnotations = [...new Set(
    (plans || [])
      .flatMap((p) => p.annotations || [])
      .map((a) => a.lot?.trim())
      .filter(Boolean)
  )];
  const destinationAffichee = destination || lotsAnnotations.join(", ") || "—";

  const logoBlock = logoEffectif
    ? `<div class="ac-logo"><img src="${logoEffectif}" alt="logo" /></div>`
    : `<div class="ac-logo"><div class="ac-logo-placeholder">${entete.nom?.slice(0, 5) || "LOGO"}</div></div>`;

  const header = `
    <div class="ac-topbar">Plan de contrôle</div>
    <div class="ac-header">
      ${logoBlock}
      <div class="ac-coords">
        <strong>${constat.maitre_douvrage || entete.nom}</strong>
        ${entete.adresse}<br/>
        ${entete.ville}<br/>
        Tel : ${entete.tel}<br/>
        Mail : <a href="mailto:${entete.email}">${entete.email}</a>
      </div>
    </div>
  `;

  const listeDefauts = defautsConstates
    .map((d) => `<li>${d}</li>`)
    .join("");

  let photosHTML = "";
  if (photos.length > 0) {
    const rows = [];
    for (let i = 0; i < photos.length; i += 2) {
      rows.push(photos.slice(i, i + 2));
    }
    const rowsHTML = rows.map((row) => {
      const cells = row
        .map((src) => `<td><div class="photo-frame"><img src="${src}" alt="photo autocontrôle" /></div></td>`)
        .join("");
      const padding = row.length < 2 ? "<td></td>" : "";
      return `<tr>${cells}${padding}</tr>`;
    }).join("");
    photosHTML = `<table class="photos-table"><tbody>${rowsHTML}</tbody></table>`;
  }

  const page = `
    <div class="page">
      ${header}
      <div class="ac-body">
        <div class="ac-date">Le ${fmt(constat.date_constat)}</div>
        <div class="ac-title-box"><div class="ac-title">${titre}</div></div>

        <p class="ac-field"><span class="ac-label">OPERATION</span> : ${constat.projet_nom || "—"}</p>
        <p class="ac-field"><span class="ac-label">DESTINATION</span> : ${destinationAffichee}</p>
        <p class="ac-field"><span class="ac-label">LOCALISATION</span> : ${localisation}</p>

        <p class="paragraphe">
          Nous confirmons avoir réalisé l'autocontrôle de l'ensemble des ouvrages en objet.
          Cette opération n'a pas fait apparaître :
        </p>
        <ul class="liste-defauts">${listeDefauts}</ul>

        <p class="paragraphe">
          De plus, suite à la mise en eau de chacun des ouvrages aucune anomalie n'est apparue
          durant une période d'observation de ${dureeObservation}.
        </p>

        ${observationsComplementaires ? `<p class="paragraphe">${observationsComplementaires}</p>` : ""}

        ${photosHTML}

        <div class="signature-bloc">
          <p>POUR ${entete.nom || ""}</p>
          ${
            signatures.length
              ? genererBlocSignatures(signatures)
              : `<p>${signataireNom}</p>
                 ${signataireFonction ? `<p>${signataireFonction}</p>` : ""}`
          }
        </div>
      </div>
    </div>`;

  return wrapHTML(page, CSS_AUTOCONTROLE);
}