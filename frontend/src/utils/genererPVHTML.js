import { genererBlocSignatures, CSS_SIGNATURES } from "./pvHelpers.js";
import guillaumeDalleauSignature from "../assets/GuillaumeDalleau.png";

const STATUT_COLORS = {
  "À corriger": "#ef4444",
  "En cours":   "#f59e0b",
  "Levée":      "#22c55e",
};

function toImgSrc(cropped_image) {
  if (!cropped_image) return null;
  if (cropped_image.startsWith("data:")) return cropped_image;
  return `data:image/png;base64,${cropped_image}`;
}

function fmt(d) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("fr-FR");
}

function fmtDatetime(d) {
  if (!d) return "—";
  return new Date(d).toLocaleString("fr-FR", {
    day:    "2-digit",
    month:  "2-digit",
    year:   "numeric",
    hour:   "2-digit",
    minute: "2-digit",
  });
}

function emptyRows(n) {
  return Array.from({ length: n }, () => `<tr><td></td><td></td></tr>`).join("");
}

// ── Helpers d'affichage "Bâtiment X" / "Niveau Y" ──────────────────────────
// Renvoient une chaîne VIDE si la valeur est absente (ou "—"), pour que
// l'appelant puisse simplement filtrer les libellés vides.
//  - Bâtiment : normalise toujours en "Bâtiment X" (avec accent), y compris
//    pour "Batiment A", "Bât. A", "bat A". Les valeurs commençant par "Lot"
//    (PDF par logement) restent telles quelles.
//  - Niveau   : préfixe "Niveau " ajouté uniquement pour un nombre pur
//    ("2", "-1"). "RDC", "R+1", "Sous-sol 2", "Niveau 3" restent tels quels.
const VIDES = new Set(["", "—", "-"]);

function formatBatimentLabel(bat) {
  const b = String(bat ?? "").trim();
  if (VIDES.has(b)) return "";
  if (/^lot(\s|$)/i.test(b)) return b;
  const m = b.match(/^b[aâ]t(?:iment)?\.?\s+(.*)$/i);
  if (m) return `Bâtiment ${m[1]}`;
  return `Bâtiment ${b}`;
}

function formatNiveauLabel(niv) {
  const n = String(niv ?? "").trim();
  if (VIDES.has(n)) return "";
  return /^-?\d+$/.test(n) ? `Niveau ${n}` : n;
}

function normaliserTexte(s) {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // retire les accents
    .trim();
}

// Détecte TOUS les types de mise en eau présents à partir du champ "lot"
// des annotations (table remarques). Priorité : jardin > toiture > sdb,
// car "terrasse-jardin" contient aussi le mot "terrasse".
// Retourne { types, typesLibelle, typesUniques, type, libelle }.
export function detecterTypeMiseEnEau(plans) {
  const lots = (plans || [])
    .flatMap((p) => p.annotations || [])
    .map((a) => normaliserTexte(a.lot))
    .filter(Boolean);

  const types = new Set();
  const libelles = [];
  const ajouterLibelle = (l) => { if (!libelles.includes(l)) libelles.push(l); };

  lots.forEach((l) => {
    if (l.includes("jardin")) {
      types.add("jardin");
      ajouterLibelle("Terrasse-jardin");
      return;
    }
    if ((l.includes("toiture") || l.includes("terrasse")) && l.includes("inaccessible")) {
      types.add("toiture");
      ajouterLibelle("Toiture terrasse inaccessible");
      return;
    }
    if (l.includes("toiture") || l.includes("terrasse")) {
      types.add("toiture");
      ajouterLibelle("Toiture terrasse accessible");
      return;
    }
    if (l.includes("salle de bain")) {
      types.add("sdb");
      ajouterLibelle("Salle de bains");
      return;
    }
  });

  if (lots.length > 0 && types.size === 0) {
    console.warn("Type de PV mise en eau non reconnu, défaut Salle de bains. Valeurs de lot rencontrées :", lots);
  }

  if (types.size === 0) {
    types.add("sdb");
    libelles.push("Salle de bains");
  }

  return {
    types: Array.from(types),
    typesLibelle: libelles,
    typesUniques: types.size > 1,
    // Rétrocompatibilité
    type: Array.from(types)[0],
    libelle: libelles[0] || "Salle de bains",
  };
}

function normaliserBatiment(s) {
  return (s || "").trim().replace(/\.+$/, "").toLowerCase();
}

// Zones testées / non testées pour un bâtiment (type "sdb").
// Utilise les zones de situation (plan_situation) et les annotations
// (lot = nom de la zone). Repli sur les zones constat si aucune zone de
// situation n'est définie.
function calculerRepartitionBatiment(cfg, zones, plans) {
  const cfgBat = normaliserBatiment(cfg.batiment);
  const plansBat = plans.filter((p) => normaliserBatiment(p.batiment) === cfgBat);

  const zonesSituation = plansBat.flatMap((p) => {
    const raw = p.plan_situation;
    if (!raw) return [];
    try { return typeof raw === "string" ? JSON.parse(raw) : raw; }
    catch { return []; }
  });

  const allAnnos = plansBat.flatMap((p) => p.annotations || []);
  const lotsAvecPhoto = new Set(
    allAnnos
      .filter((a) => (a.photos || []).length > 0)
      .map((a) => (a.lot || "").trim())
      .filter(Boolean)
  );

  if (zonesSituation.length > 0) {
    const nomsSit = zonesSituation.map((z) => (z.nom || String(z.numero)).trim());
    return {
      numerosTestes:    nomsSit.filter((n) => lotsAvecPhoto.has(n)),
      numerosNonTestes: nomsSit.filter((n) => !lotsAvecPhoto.has(n)),
    };
  }

  const annoParZone = {};
  allAnnos.forEach((a) => { if (a.zone_id) annoParZone[a.zone_id] = a; });

  const zonesBat = zones.filter((z) => {
    const plan = plans.find((p) => p.id === z.plan_id);
    return normaliserBatiment(plan?.batiment) === cfgBat;
  });

  return {
    numerosTestes:    zonesBat.filter((z) => (annoParZone[z.id]?.photos || []).length > 0).map((z) => String(z.numero)),
    numerosNonTestes: zonesBat.filter((z) => (annoParZone[z.id]?.photos || []).length === 0).map((z) => String(z.numero)),
  };
}

// Types "toiture" et "jardin" : une ligne "Bâtiment X — Niveau Y" par
// combinaison bâtiment/niveau rencontrée.
function zonesBlocToiture(plans) {
  const combos = [];
  const seen = new Set();

  plans.forEach((p) => {
    const bat = p.batiment || "";
    const niv = p.niveau || "";
    const cle = `${bat}|${niv}`;
    if (!seen.has(cle)) {
      seen.add(cle);
      combos.push({ bat, niv });
    }
  });

  return combos.map(({ bat, niv }) => {
    const label = [formatBatimentLabel(bat), formatNiveauLabel(niv)].filter(Boolean).join(" — ");
    return label ? `<p class="essai-zones-line">${label}</p>` : "";
  }).join("");
}

const trierNumeriquement = (a, b) => (parseInt(a) || 0) - (parseInt(b) || 0);

// ── Pagination des annotations par "poids" ─────────────────────────────────
// Une annotation pèse autant que son nombre de photos (min 1), car les
// photos s'empilent verticalement dans la cellule. La première page (qui
// contient aussi l'image du plan) a un budget plus petit que les suivantes.
const BUDGET_PREMIERE_PAGE = 2;
const BUDGET_PAGES_SUIVANTES = 4;

function decouperAnnotations(annos) {
  const poids = (a) => Math.max(1, (a.photos || []).length);
  const chunks = [];
  let courant = [];
  let poidsCourant = 0;

  annos.forEach((a) => {
    const budget = chunks.length === 0 ? BUDGET_PREMIERE_PAGE : BUDGET_PAGES_SUIVANTES;
    const w = poids(a);
    if (courant.length > 0 && poidsCourant + w > budget) {
      chunks.push(courant);
      courant = [];
      poidsCourant = 0;
    }
    courant.push(a);
    poidsCourant += w;
  });

  if (courant.length > 0) chunks.push(courant);
  if (chunks.length === 0) chunks.push([]);
  return chunks;
}

// `batimentActuel` : bâtiment concerné par CE PDF (affiché dans l'en-tête).
// `typeFiltre`     : "sdb" | "toiture" | "jardin" pour filtrer par type.
// `niveauActuel`   : niveau concerné par CE PDF (sinon déduit des plans).
export function genererPVHTML(
  constat, plans, pvMiseEnEau = {}, zones = [], batimentsConfig = [],
  batimentActuel = null, logoPV = null, typeFiltre = null, niveauActuel = null,
  suffixeLocalisation = null
) {
  const {
    personnesDebut     = [],
    personnesFin       = [],
    dateHeureDebut     = "",
    dateHeureFin       = "",
    constat: constatPV = "ok",
    localisationFuites = "",
    signatures         = [],
    pente              = 2,
  } = pvMiseEnEau;

  const statutMiseEnEau = (annotation) => {
    if (annotation.statut === "Conforme" || annotation.statut === "Non conforme") {
      return annotation.statut;
    }
    return annotation.statut === "Levée" ? "Conforme" : "Non conforme";
  };

  // ── Type de PV ────────────────────────────────────────────────────────────
  const detection = detecterTypeMiseEnEau(plans);
  const typeMiseEnEau = typeFiltre || detection.type;
  const suffixeMiseEnEau = detection.typesLibelle.find((l) => {
    const lNorm = normaliserTexte(l);
    if (typeFiltre === "sdb")     return lNorm.includes("salle de bain");
    if (typeFiltre === "toiture") return lNorm.includes("toiture");
    if (typeFiltre === "jardin")  return lNorm.includes("jardin");
    return true;
  }) || detection.libelle;

  // ── Filtrage des annotations par type ─────────────────────────────────────
  // "jardin" est exclu du filtre toiture ("terrasse-jardin" contient "terrasse").
  let plansFiltrés = plans;
  if (typeFiltre) {
    plansFiltrés = plans.map((p) => ({
      ...p,
      annotations: (p.annotations || []).filter((a) => {
        const lot = normaliserTexte(a.lot);
        if (typeFiltre === "sdb")     return lot.includes("salle de bain");
        if (typeFiltre === "toiture") return (lot.includes("toiture") || lot.includes("terrasse")) && !lot.includes("jardin");
        if (typeFiltre === "jardin")  return lot.includes("jardin");
        return true;
      }),
    }));
  }

  const titreAffiche = suffixeMiseEnEau
    ? `${constat.titre_constat} ${suffixeMiseEnEau}`
    : constat.titre_constat;

  // ── Localisation de l'en-tête : "Bâtiment A (Sous-sol 2)" ─────────────────
  const planSource = plansFiltrés.length ? plansFiltrés : plans;

  const niveauxAffichage = niveauActuel
    ? [niveauActuel]
    : [...new Set(planSource.map((p) => p.niveau).filter(Boolean))]
        .sort((a, b) => String(a).localeCompare(String(b), "fr", { numeric: true }));

  const localisationLabel = (() => {
    const bat = batimentActuel
      ? formatBatimentLabel(batimentActuel)
      : [...new Set(planSource.map((p) => p.batiment).filter(Boolean))]
          .map(formatBatimentLabel)
          .filter(Boolean)
          .join(", ");
    const nivs = niveauxAffichage.map(formatNiveauLabel).filter(Boolean).join(", ");
    const niv = nivs ? `(${nivs})` : "";
    return [bat, niv, suffixeLocalisation].filter(Boolean).join(" ") || null;
  })();

  const header = `
    <div class="topbar">Plan de contrôle</div>
    <div class="header">
      <div class="logo">
        ${logoPV || constat.logo_maitre_douvrage
          ? `<img src="${logoPV || constat.logo_maitre_douvrage}" class="logo-img" alt="logo" />`
          : `<div class="logo-txt">SHLMR</div><div class="logo-sub">Groupe ActionLogement</div>`
        }
      </div>
      <div class="header-mid">
        <div class="header-main">${titreAffiche}</div>
        <div class="header-tag">
          ${constat.projet_nom}
          ${localisationLabel ? " — " + localisationLabel : ""}
        </div>
      </div>
      <div class="header-right">
        <div class="hr-version">${constat.maitre_douvrage || ""}</div>
        <div class="hr-date">${fmt(constat.date_constat)}</div>
      </div>
    </div>`;

  // ── Page de garde ─────────────────────────────────────────────────────────
  const genererLignePersonne = (p) => {
    if (!p.nom?.trim()) return "";
    const nom = p.nom.trim();
    const nomNormalise = nom.toLowerCase();
    const signature =
      nomNormalise.includes("guillaume dalleau") ||
      nomNormalise.includes("dalleau guillaume")
        ? `<img src="${guillaumeDalleauSignature}" class="signature-visa" alt="Signature Guillaume Dalleau" />`
        : "";
    return `
      <tr>
        <td>${nom}</td>
        <td class="visa-cell">${signature}</td>
      </tr>`;
  };

  const personnesDebutRows = personnesDebut
    .filter((p) => p.nom?.trim())
    .map(genererLignePersonne)
    .join("") || emptyRows(5);

  const personnesFinRows = personnesFin
    .filter((p) => p.nom?.trim())
    .map(genererLignePersonne)
    .join("") || emptyRows(5);

  const garde = `
    <div class="page">${header}
      <div class="page-body">
        <div class="garde-info">
          <p class="garde-line"><strong>Nom de l'opération :</strong> ${constat.projet_nom}</p>
          <p class="garde-line"><strong>Entreprise titulaire du lot : </strong> ÉTANCHÉITÉ</p>
        </div>
        <p class="presences-titre">Personnes présentes lors de la mise en eau :</p>
        <table class="presences-table">
          <thead><tr><th>Nom / Prénom / Organisme</th><th>Visa</th></tr></thead>
          <tbody>${personnesDebutRows}</tbody>
        </table>
        <p class="presences-note">La MOE nommera un représentant pour assister aux essais</p>
        <p class="presences-note">La SHLMR est représenté par le Chargé de travaux</p>
        <p class="presences-titre" style="margin-top:24px">Personnes présentes lors de la fin de la mise en eau :</p>
        <table class="presences-table">
          <thead><tr><th>Nom / Prénom / Organisme</th><th>Visa</th></tr></thead>
          <tbody>${personnesFinRows}</tbody>
        </table>
        <p class="presences-note">La MOE nommera un représentant pour assister aux essais</p>
        <p class="presences-note">La SHLMR est représenté par le Chargé de travaux</p>
      </div>
    </div>`;

  // ── Lots testés / non testés par bâtiment et niveau ───────────────────────
  // La ligne "Lots sans mise en eau" n'apparaît que s'il en existe.
  function genererZonesBlocAvecLots(plansSrc, zonesSrc) {
    const zonesTestees = new Set();
    plansSrc.forEach((p) => {
      (p.annotations || []).forEach((a) => {
        if ((a.photos || []).length > 0 && a.zone_id) zonesTestees.add(a.zone_id);
      });
    });

    const groupes = {};
    plansSrc.forEach((plan) => {
      const batKey = plan.batiment || "";
      const nivKey = plan.niveau || "";
      const key = `${batKey}|${nivKey}`;
      if (!groupes[key]) groupes[key] = { bat: batKey, niv: nivKey, testees: [], nonTestees: [] };

      zonesSrc.filter((z) => z.plan_id === plan.id).forEach((z) => {
        const lotNum = z.numero_lot || z.numero || "—";
        const cible = zonesTestees.has(z.id) ? groupes[key].testees : groupes[key].nonTestees;
        if (!cible.includes(lotNum)) cible.push(lotNum);
      });
    });

    return Object.values(groupes).map((g) => {
      const testees = g.testees.length > 0
        ? [...g.testees].sort(trierNumeriquement).join(" - ")
        : "Aucun";

      const nonTesteesLigne = g.nonTestees.length > 0
        ? `<p class="essai-zones-line">Lots sans mise en eau : ${[...g.nonTestees].sort(trierNumeriquement).join(" - ")}</p>`
        : "";

      const bat = formatBatimentLabel(g.bat);
      const niv = formatNiveauLabel(g.niv);

      return `
        <p class="essai-zones-line">${bat ? bat + " — " : ""}<strong>Logement N</strong> : ${testees}${niv ? ` (${niv})` : ""}</p>
        ${nonTesteesLigne}`;
    }).join("");
  }

  // ── Bloc zones par bâtiment (zones de situation) ──────────────────────────
  const batimentsPresents = [...new Set(plansFiltrés.map((p) => p.batiment).filter(Boolean))];
  const cfgsEffectives = batimentsPresents.length > 0
    ? batimentsPresents.map((bat) => {
        const existing = batimentsConfig.find((c) => normaliserBatiment(c.batiment) === normaliserBatiment(bat));
        return existing || { batiment: bat, nb_logements_total: 0 };
      })
    : batimentsConfig;

  const zonesBlocParBatiment = cfgsEffectives.map((cfg) => {
    const { numerosTestes, numerosNonTestes } = calculerRepartitionBatiment(cfg, zones, plansFiltrés);
    const nonTesteesLigne = numerosNonTestes.length > 0
      ? `<p class="essai-zones-line">
           Logements avec baignoire sans mise en eau :
           ${numerosNonTestes.join(" - ")}
         </p>`
      : "";
    const bat = formatBatimentLabel(cfg.batiment);
    return `
      <p class="essai-zones-line">
        ${bat ? bat + " — " : ""}logements :
        ${numerosTestes.join(" - ") || "—"}
      </p>
      ${nonTesteesLigne}`;
  }).join("");

  const zonesBloc = (typeMiseEnEau === "toiture" || typeMiseEnEau === "jardin")
    ? zonesBlocToiture(plansFiltrés)
    : (cfgsEffectives.length > 0 && zones.length === 0
        ? zonesBlocParBatiment
        : genererZonesBlocAvecLots(plansFiltrés, zones));

  // ── Texte du protocole d'essai ────────────────────────────────────────────
  const protocoleTexte = typeMiseEnEau === "toiture"
    ? `Mise en eau de la toiture-terrasse pendant 48h avec de l'eau colorée
       avec au moins 5&nbsp;cm de hauteur d'eau au-dessus du point le plus haut de l'évacuation.`
    : typeMiseEnEau === "jardin"
    ? `Mise en eau de la terrasse-jardin pendant 48h avec de l'eau colorée
       avec au moins 5&nbsp;cm de hauteur d'eau au-dessus du point le plus haut de l'évacuation,
       système de drainage et d'étanchéité sous végétalisation compris.`
    : `Mise en eau de la douche à l'italienne pendant 48h avec de l'eau colorée
       avec au moins 5&nbsp;cm de profondeur au niveau de l'évacuation.`;

  // ── Page ESSAI ────────────────────────────────────────────────────────────
  const constatOk    = constatPV === "ok";
  const constatFuite = constatPV === "fuite";

  const essai = `
    <div class="page">${header}
      <div class="page-body">
        <div class="essai-titre-bloc">ESSAI 1</div>
        ${zonesBloc}
        <p class="essai-line"><strong>Essai réalisé :</strong></p>
        <p class="essai-protocole">
          ${protocoleTexte}
        </p>
        <table class="essai-dates-table">
          <tbody>
            <tr>
              <td class="essai-dt-lbl"><strong>Date et heure de mise en eau :</strong></td>
              <td class="essai-dt-val">${fmtDatetime(dateHeureDebut)}</td>
            </tr>
            <tr>
              <td class="essai-dt-lbl"><strong>Date et heure de fin de l'essai :</strong></td>
              <td class="essai-dt-val">${fmtDatetime(dateHeureFin)}</td>
            </tr>
          </tbody>
        </table>
        <div class="pente-mesuree">
          <strong>Pente mesurée</strong>
          <em>(vers les évacuations)</em> :
          <span class="pente-value">${pente}</span> %
        </div>
        <p class="essai-label" style="margin-top:16px"><strong>Constats :</strong></p>
        <div class="essai-constats">
          <label class="essai-checkbox-row">
            <span class="essai-checkb ox ${constatOk ? "essai-checkbox-checked" : ""}">
              ${constatOk ? "✕" : "□"}
            </span>
            <span>Pas d'infiltrations</span>
          </label>
          <label class="essai-checkbox-row">
            <span class="essai-checkbox ${constatFuite ? "essai-checkbox-checked" : ""}">
              ${constatFuite ? "✕" : "□"}
            </span>
            <span><strong>Infiltrations et/ou fuites par :</strong></span>
          </label>
          ${constatFuite && localisationFuites
            ? `<p class="essai-label-light" style="margin-left:24px">${localisationFuites}</p>`
            : `<div class="essai-field-line" style="margin-left:24px"></div>
               <div class="essai-field-line" style="margin-left:24px"></div>`
          }
        </div>
        <p class="essai-photos-note">Photos et constats ci-dessous</p>
        ${genererBlocSignatures(signatures)}
      </div>
    </div>`;

  // ── Pages des plans (annotations paginées) ────────────────────────────────
  function genererPagesPlans(plansSrc) {
    const pagesResult = [];

    const zonesMap = {};
    zones.forEach((z) => { zonesMap[z.id] = z; });

    plansSrc.forEach((plan) => {
      let annos = plan.annotations || [];

      // Enrichir avec le lot (annotation en priorité, sinon zone)
      annos = annos.map((a) => {
        let lotAffiche = a.lot?.trim();
        if (!lotAffiche && a.zone_id && zonesMap[a.zone_id]) {
          const zone = zonesMap[a.zone_id];
          lotAffiche = zone.numero || zone.libelle || zone.designation;
        }
        return { ...a, lot: lotAffiche || "—" };
      });

      const imgSrc = toImgSrc(plan.cropped_image);
      const chunks = decouperAnnotations(annos);

      // En-tête du plan : "Bâtiment X - Niveau Y", puis la désignation
      // seulement si elle n'est pas redondante avec le bâtiment.
      const batimentNiveauLabel =
        [formatBatimentLabel(plan.batiment), formatNiveauLabel(plan.niveau)]
          .filter(Boolean).join(" - ") || "Plan";
      const designationNormalisee = normaliserTexte(plan.designation);
      const batimentNormalise = normaliserTexte(plan.batiment || "");
      const designationEstRedondante =
        !plan.designation ||
        (batimentNormalise && designationNormalisee.includes(batimentNormalise));
      const designationBlock = designationEstRedondante
        ? ""
        : `<span class="chev">›</span>${plan.designation}`;

      chunks.forEach((chunkAnnos, chunkIdx) => {
        // Pins uniquement sur la première page (avec l'image)
        const pins = chunkIdx === 0 ? annos.map((a) => {
          const color = a.couleur || STATUT_COLORS[a.statut] || "#ef4444";
          return `<div style="
            position:absolute;
            left:${a.x}%;
            top:${a.y}%;
            transform:translate(-50%,-50%);
            width:20px;
            height:20px;
            border-radius:50%;
            background:${color};
            border:2px solid #fff;
            box-shadow:0 1px 4px rgba(0,0,0,.4);
            display:flex;
            align-items:center;
            justify-content:center;
            font-size:9px;
            font-weight:700;
            color:#fff;
            font-family:Arial,sans-serif;
            z-index:10;
          ">${a.numero}</div>`;
        }).join("") : "";

        const imgBlock = chunkIdx === 0 && imgSrc
          ? `<div class="plan-img-inner">
               <img src="${imgSrc}" class="plan-img" alt="plan" />
               ${pins}
             </div>`
          : (chunkIdx === 0 ? `<div class="plan-no-img">Image non disponible</div>` : "");

        const tableau =
          chunkAnnos.length > 0
            ? `<table class="anno-table">
                 <thead>
                   <tr>
                     <th class="anno-td-num">N°</th>
                     <th class="anno-td-lot">Lot</th>
                     <th class="anno-td-rem">Remarque</th>
                     <th class="anno-td-statut">Statut</th>
                     <th class="anno-td-photo">Photo</th>
                   </tr>
                 </thead>
                 <tbody>
                   ${chunkAnnos.map((a) => {
                     const photosHtml =
                       (a.photos || []).length > 0
                         ? `<div class="photos-row">
                              ${a.photos.map((ph) =>
                                `<img src="data:${ph.mime_type};base64,${ph.donnees}" class="pdf-photo" alt="photo"/>`
                              ).join("")}
                            </div>`
                         : '<span class="no-photo">Aucune photo</span>';
                     const statut = statutMiseEnEau(a);
                     const statutClasse = statut === "Conforme" ? "statut-ok" : "statut-ko";
                     return `
                       <tr>
                         <td class="anno-td-num">
                           <span class="pin-sm" style="background:${a.couleur || STATUT_COLORS[a.statut] || "#ef4444"}">
                             ${a.numero}
                           </span>
                         </td>
                         <td class="anno-td-lot">${a.lot || "—"}</td>
                         <td class="anno-td-rem">${a.remarque || "—"}</td>
                         <td class="anno-td-statut ${statutClasse}">${statut}</td>
                         <td class="anno-td-photo">${photosHtml}</td>
                       </tr>`;
                   }).join("")}
                 </tbody>
               </table>`
            : (chunkIdx === 0 ? `<p class="no-anno">Aucune annotation sur ce plan.</p>` : "");

        const pageNum = chunks.length > 1 ? ` (suite ${chunkIdx + 1}/${chunks.length})` : "";

        pagesResult.push(`
          <div class="page">${header}
            <div class="page-body">
              <div class="plan-head">
                ${batimentNiveauLabel}
                ${designationBlock}
                <span class="badge-count">
                  ${annos.length} annotation${annos.length !== 1 ? "s" : ""}${pageNum}
                </span>
              </div>
              ${chunkIdx === 0 ? `<div class="plan-img-wrap">${imgBlock}</div>` : ""}
              <div class="anno-bloc">
                <div class="anno-titre">Détail des annotations</div>
                ${tableau}
              </div>
            </div>
          </div>`);
      });
    });

    return pagesResult;
  }

  // Les pages de détail utilisent les plans filtrés par type
  const pagesPlans = genererPagesPlans(plansFiltrés);

  // ── CSS ───────────────────────────────────────────────────────────────────
  const css = `
    *{box-sizing:border-box;margin:0;padding:0}
    html,body{max-width:100%;overflow-x:hidden}
    body{font-family:'Calibri','Helvetica Neue',Arial,sans-serif;font-size:9.5pt;color:#1e293b;background:#fff}
    @page{size:A4;margin:0}
    .page{page-break-after:always;page-break-inside:avoid;min-height:100vh;box-sizing:border-box;
          width:100%;max-width:100%;overflow-x:hidden}
    .page:last-child{page-break-after:auto}
    .page-body{padding:18px 22px 0 22px;width:100%;max-width:100%}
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
    .hr-version{font-size:8.5pt;color:#1e3a5f}
    .hr-date{font-size:8pt;color:#64748b}
    .garde-info{margin:18px 0 20px 0}
    .garde-line{font-size:10pt;margin-bottom:8px}
    .presences-titre{font-size:10pt;font-weight:700;margin:18px 0 8px 0}
    .presences-table{width:100%;border-collapse:collapse;margin-bottom:6px}
    .presences-table th{background:#dbe5f1;color:#1e3a5f;padding:7px 14px;text-align:center;
                        font-weight:700;font-size:9pt;border:1px solid #b6c6da}
    .presences-table td{padding:10px 14px;border:1px solid #b6c6da;height:28px}
    .signature-visa{max-width:110px;max-height:45px;object-fit:contain;display:block;margin:auto}
    .visa-cell{text-align:center;vertical-align:middle}
    .presences-table th:first-child,.presences-table td:first-child{width:70%}
    .presences-table th:last-child,.presences-table td:last-child{width:30%}
    .presences-note{font-size:7.5pt;font-style:italic;color:#475569;margin-top:2px}
    .essai-zones-line{font-size:10pt;margin-bottom:6px;line-height:1.5}
    .essai-titre-bloc{background:#e8edf2;border:1px solid #b6c6da;text-align:center;
                      font-size:10pt;font-weight:700;color:#1e3a5f;padding:8px 0;
                      margin-bottom:18px;letter-spacing:.06em}
    .essai-line{font-size:10pt;margin-bottom:6px}
    .essai-protocole{font-size:10pt;line-height:1.6;margin:14px 0 16px 0}
    .essai-label{font-size:10pt;margin-bottom:4px}
    .essai-label-light{font-size:8.5pt;font-style:italic;color:#475569;margin-bottom:6px}
    .essai-field-line{border-bottom:1px solid #94a3b8;margin:10px 0}
    .essai-dates-table{width:100%;border-collapse:collapse;margin:14px 0}
    .essai-dt-lbl{font-size:10pt;padding:4px 0;width:55%}
    .essai-dt-val{font-size:10pt;padding:4px 0;border-bottom:1px solid #94a3b8}
    .pente-mesuree{display:flex;align-items:baseline;gap:4px;font-size:10pt;margin-top:22px;white-space:nowrap}
    .pente-mesuree strong{font-weight:700}
    .pente-mesuree em{font-style:italic}
    .pente-value{display:inline-block;min-width:65px;border-bottom:1px solid #1e293b;text-align:center;margin-left:2px}
    .essai-constats{margin:10px 0 18px 0}
    .essai-checkbox-row{display:flex;align-items:flex-start;gap:8px;font-size:10pt;margin-bottom:8px}
    .essai-checkbox{font-size:13pt;line-height:1;min-width:18px;color:#1e293b}
    .essai-checkbox-checked{font-weight:700}
    .essai-photos-note{color:#dc2626;font-size:10pt;text-align:right;margin:18px 0 24px 0}
    .plan-head{display:flex;align-items:center;gap:6px;padding:9px 14px;background:#dbe5f1;
               border:1px solid #b6c6da;border-radius:4px;margin-bottom:14px;font-size:9pt;color:#1e3a5f}
    .chev{color:#7c93ab}
    .badge-count{margin-left:auto;font-size:7.5pt;color:#1e3a5f;background:#fff;
                 padding:3px 9px;border-radius:10px;border:1px solid #b6c6da}

    /* ── Plan : ne doit jamais dépasser la largeur de la page ── */
    .plan-img-wrap{display:block;text-align:center;margin-bottom:14px;width:100%;max-width:100%}
    .plan-img-inner{position:relative;display:inline-block;line-height:0;max-width:100%}
    .plan-img{display:block;max-width:100%;max-height:360px;width:auto;height:auto;
              border:1px solid #b6c6da;border-radius:3px}
    .plan-no-img{height:140px;display:flex;align-items:center;justify-content:center;
                 background:#f7fafc;border:1px dashed #b6c6da;border-radius:3px;
                 color:#94a3b8;font-size:9pt;margin-bottom:16px}
    .anno-bloc{margin-top:6px;width:100%;max-width:100%}
    .anno-titre{font-size:9pt;font-weight:700;color:#1e3a5f;text-transform:uppercase;
                letter-spacing:.06em;margin-bottom:10px;padding-bottom:6px;border-bottom:2px solid #1e3a5f}

    /* ── Tableau d'annotations de mise en eau (largeurs en %) ── */
    .anno-table{width:100%;border-collapse:collapse;table-layout:fixed}
    .anno-table th{background:#dbe5f1;color:#1e3a5f;font-size:9pt;font-weight:700;
                   text-transform:uppercase;letter-spacing:.04em;padding:8px 10px;
                   border:1px solid #b6c6da;text-align:left}
    .anno-table td{padding:10px;border:1px solid #b6c6da;vertical-align:top;font-size:10pt;
                   overflow:hidden;word-wrap:break-word}
    .anno-td-num{width:8%;text-align:center}
    .anno-td-lot{width:17%;color:#1e3a5f}
    .anno-td-rem{width:25%;color:#334155}
    .anno-td-statut{width:14%;font-weight:700;text-align:center}
    .anno-td-photo{width:36%;vertical-align:middle}
    .anno-table th.anno-td-statut{text-align:center}
    .anno-table th.anno-td-num{text-align:center}
    .statut-ok{color:#16a34a}
    .statut-ko{color:#b91c1c}
    .pin-sm{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;
            border-radius:50%;color:#fff;font-size:9pt;font-weight:700;flex-shrink:0}

    /* Photos : pleine largeur de la cellule, hauteur fixe */
    .photos-row{display:flex;flex-direction:column;gap:4px;width:100%}
    .pdf-photo{width:100%;height:190px;object-fit:cover;border-radius:3px;border:1px solid #b6c6da;display:block}
    .no-photo{color:#94a3b8;font-size:8pt;font-style:italic}
    .no-anno{color:#94a3b8;font-style:italic;font-size:8.5pt;padding:12px 0}
  `;

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <style>${css}${CSS_SIGNATURES}</style>
</head>
<body>
  ${garde}
  ${essai}
  ${pagesPlans.join("")}
</body>
</html>`;
}

/**
 * genererPVHTMLParLot — PDF de mise en eau filtré sur UN seul logement.
 * Garde les annotations liées à la zone (via zone_id) ou dont le lot
 * correspond au numéro de lot de la zone.
 */
export function genererPVHTMLParLot(
  constat, plans, pvMiseEnEau, zones, batimentsConfig, batimentActuel, logoPV, zone
) {
  const numeroLot = zone.numero_lot || zone.numero || String(zone.id);
  const zoneId    = zone.id;

  const annotationsDuLot = (p) => (p.annotations || []).filter((a) =>
    a.zone_id === zoneId ||
    String(a.zone_id) === String(zoneId) ||
    (a.lot && String(a.lot).trim() === String(numeroLot).trim())
  );

  // On ne garde que les plans réellement concernés par ce lot (annotations
  // du lot, ou plan de la zone), sinon tous les niveaux du constat
  // s'afficheraient dans l'en-tête. Repli : tous les plans si aucun ne matche.
  const plansDuLot = plans.filter(
    (p) => annotationsDuLot(p).length > 0 || p.id === zone.plan_id
  );
  const plansFiltrés = (plansDuLot.length > 0 ? plansDuLot : plans).map((p) => ({
    ...p,
    annotations: annotationsDuLot(p),
  }));

  const zonesFiltrees = zones.filter((z) => z.id === zoneId);

  return genererPVHTML(
    constat,
    plansFiltrés,
    pvMiseEnEau,
    zonesFiltrees,
    batimentsConfig,
    batimentActuel,     // le bâtiment est formaté par genererPVHTML
    logoPV,
    null,
    null,
    `Lot ${numeroLot}`  // affiché après le niveau : "Bâtiment (Niveau) Lot N"
  );
}

/**
 * genererPVHTMLParNiveau — PDF de mise en eau filtré sur UN seul niveau.
 * Retourne un tableau de { html, typeLibelle } — un PDF par type présent
 * dans ce niveau (sdb, toiture, jardin).
 */
export function genererPVHTMLParNiveau(
  constat, plans, pvMiseEnEau, zones, batimentsConfig, batimentActuel, logoPV, niveau
) {
  const plansFiltrés = plans.filter((p) => (p.niveau || "") === niveau);
  const planIds = new Set(plansFiltrés.map((p) => p.id));
  const zonesFiltrees = zones.filter((z) => planIds.has(z.plan_id));

  // Détecter tous les types présents dans ce niveau
  const detection = detecterTypeMiseEnEau(plansFiltrés);

  // Générer un PDF par type détecté
  return detection.types.map((type) => {
    const libelle = detection.typesLibelle[
      detection.types.indexOf(type)
    ] || type;
    const html = genererPVHTML(
      constat,
      plansFiltrés,
      pvMiseEnEau,
      zonesFiltrees,
      batimentsConfig,
      batimentActuel,
      logoPV,
      type,
      niveau
    );
    return { html, typeLibelle: libelle };
  });
}