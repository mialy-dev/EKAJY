const pool = require('../config/database');
const puppeteer = require('puppeteer');

// ─────────────────────────────────────────────
// Génère le HTML du PV à partir des données
// ─────────────────────────────────────────────
function genererHTMLPV(data) {
  const {
    nomOperation,
    numeroLot,
    essais = [],
    personnesDebutEssai = [],
    personnesFinEssai = [],
    maitreDOuvrage = '',
    logoMaitreDOuvrage = null,
  } = data;

  const logoSVG = logoMaitreDOuvrage
    ? `<div class="logo-block"><img src="${logoMaitreDOuvrage}" alt="logo" /></div>`
    : `
    <div class="logo-block">
      <div class="logo-text">SHLMR<sup>®</sup></div>
      <div class="logo-sub">Groupe ActionLogement</div>
    </div>`;

  const headerHTML = `
    <div class="header">
      ${logoSVG}
      <div class="header-title">
        <div class="header-label">Plan de contrôle</div>
        <div class="header-main">PV d'essais de mise en eau des salles de bain</div>
      </div>
      <div class="header-version">
        <div>${maitreDOuvrage || "Maître d'ouvrage"}</div>
        <div>Octobre 2023</div>
      </div>
    </div>`;

  // Page 1 : Intervenants
  const tablePersonnes = (personnes) => personnes.map(p => `
    <tr>
      <td>${p.nom || ''}</td>
      <td class="visa-cell">${p.visa || ''}</td>
    </tr>`).join('') + `
    <tr><td></td><td class="visa-cell"></td></tr>
    <tr><td></td><td class="visa-cell"></td></tr>
    <tr><td></td><td class="visa-cell"></td></tr>`.slice(0, Math.max(0, (5 - personnes.length)) * 50);

  const page1 = `
    <div class="page">
      ${headerHTML}
      <div class="section">
        <p><strong>Nom de l'opération : ${nomOperation || '___________________'}</strong></p>
        <p><strong>Entreprise titulaire du lot : ${numeroLot || '___'}</strong></p>
      </div>
      <div class="section">
        <h3>Personnes présentes lors de la mise en eau :</h3>
        <table class="intervenants">
          <thead><tr><th>Nom / Prénom / Organisme</th><th>Visa</th></tr></thead>
          <tbody>
            ${personnesDebutEssai.map(p => `<tr><td>${p.nom || ''}</td><td class="visa-cell">${p.visa || ''}</td></tr>`).join('')}
            ${Array(Math.max(0, 5 - personnesDebutEssai.length)).fill('<tr><td>&nbsp;</td><td class="visa-cell"></td></tr>').join('')}
          </tbody>
        </table>
        <p class="note"><em>La MOE nommera un représentant pour assister aux essais</em></p>
        <p class="note"><em>La SHLMR est représenté par le Chargé de travaux</em></p>
      </div>
      <div class="section">
        <h3>Personnes présentes lors de la fin de la mise en eau :</h3>
        <table class="intervenants">
          <thead><tr><th>Nom / Prénom / Organisme</th><th>Visa</th></tr></thead>
          <tbody>
            ${personnesFinEssai.map(p => `<tr><td>${p.nom || ''}</td><td class="visa-cell">${p.visa || ''}</td></tr>`).join('')}
            ${Array(Math.max(0, 5 - personnesFinEssai.length)).fill('<tr><td>&nbsp;</td><td class="visa-cell"></td></tr>').join('')}
          </tbody>
        </table>
        <p class="note"><em>La MOE nommera un représentant pour assister aux essais</em></p>
        <p class="note"><em>La SHLMR est représenté par le Chargé de travaux</em></p>
      </div>
    </div>`;

  // Pages essais
  const pagesEssais = essais.map((essai, index) => {
    const numero = index + 1;
    const constat = essai.resultat === 'ok'
      ? `<div class="checkbox checked">✗ Pas d'infiltrations</div>
         <div class="checkbox">□ Infiltrations et/ou fuites par :</div>`
      : `<div class="checkbox">□ Pas d'infiltrations</div>
         <div class="checkbox checked">✗ Infiltrations et/ou fuites par :</div>
         <div class="detail-fuites">${essai.detailFuites || ''}</div>`;

    return `
      <div class="page">
        ${headerHTML}
        <div class="essai-banner">ESSAI ${numero}</div>
        <div class="section">
          <p><strong>Logement N° : ${essai.logementNumero || '___'}</strong></p>
          ${essai.logementsSansMiseEnEau ? `<p>LOGEMENTS AVEC BAIGNOIRE SANS MISE EN EAU : ${essai.logementsSansMiseEnEau}</p>` : ''}
          <p><strong>Essai réalisé : ${essai.realiseePar || '___________________'}</strong></p>
          <p>Mise en eau de la douche à l'italienne pendant 48h avec de l'eau colorée avec au moins 5 cm de profondeur au niveau de l'évacuation.</p>
        </div>
        <div class="section">
          <p><strong>Localisation :</strong></p>
          <p class="note"><em>Si plusieurs douches dans le logement, préciser la localisation :</em></p>
          <div class="ligne-saisie"></div>
          <div class="ligne-saisie"></div>
        </div>
        <div class="section grid-2">
          <div>
            <p><strong>Date et heure de mise en eau :</strong> ${essai.dateMiseEnEau || '__________'}</p>
            <p><strong>Date et heure de fin de l'essai :</strong> ${essai.dateFinEssai || '__________'}</p>
            <p><strong>Pente mesurée <em>(vers les évacuations)</em> :</strong> ${essai.penteMesuree || '__________'}</p>
          </div>
        </div>
        <div class="section">
          <p><strong>Constats :</strong></p>
          ${constat}
          <p class="note"><em>Détailler la localisation des infiltrations et/ou fuites</em></p>
          <div class="ligne-saisie"></div>
          <div class="ligne-saisie"></div>
          <div class="ligne-saisie"></div>
        </div>
        <p class="mention-photo">Intégrer au PV des photos de l'essai et du constat</p>
        <div class="section">
          <p><strong>Visa</strong></p>
          <p>Nom/Prénom/Fonction de la personne ayant réalisé l'essai : ${essai.realiseePar || '___________________'}</p>
        </div>
      </div>`;
  });

  const css = `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; font-size: 10pt; color: #222; background: white; }
    .page { padding: 20px 28px; page-break-after: always; min-height: 100vh; }
    .page:last-child { page-break-after: auto; }

    /* Header */
    .header {
      display: flex; align-items: stretch;
      border: 1px solid #ccc; margin-bottom: 18px;
    }
    .logo-block {
      background: white; border-right: 1px solid #ccc;
      padding: 8px 14px; min-width: 110px; text-align: center;
    }
    .logo-block img { max-width: 100px; max-height: 46px; object-fit: contain; }
    .logo-text {
      font-size: 20pt; font-weight: bold; color: #d32f2f;
      letter-spacing: -1px;
    }
    .logo-sub { font-size: 7pt; color: #555; }
    .header-title {
      flex: 1; padding: 6px 14px; display: flex;
      flex-direction: column; justify-content: center;
    }
    .header-label {
      font-size: 7pt; color: #555; text-align: center;
      background: #f0f0f0; padding: 2px 0; margin-bottom: 4px;
    }
    .header-main { font-size: 13pt; font-weight: bold; text-align: center; }
    .header-version {
      border-left: 1px solid #ccc; padding: 6px 12px;
      font-size: 9pt; text-align: center; display: flex;
      flex-direction: column; justify-content: center;
      min-width: 90px;
    }

    /* Sections */
    .section { margin: 14px 0; }
    .section p { margin: 6px 0; line-height: 1.5; }
    h3 { font-size: 11pt; font-weight: bold; margin-bottom: 8px; }

    /* Tableau intervenants */
    .intervenants { width: 100%; border-collapse: collapse; margin-bottom: 6px; }
    .intervenants th {
      background: #e8e8e8; border: 1px solid #999;
      padding: 6px 10px; text-align: center; font-size: 10pt;
    }
    .intervenants td { border: 1px solid #999; padding: 10px; height: 32px; }
    .visa-cell { width: 30%; text-align: center; }
    .note { font-size: 8pt; color: #555; margin-top: 4px !important; font-style: italic; }

    /* Essai banner */
    .essai-banner {
      background: #e0e0e0; text-align: center; font-weight: bold;
      font-size: 12pt; padding: 8px; margin-bottom: 14px;
      border: 1px solid #bbb;
    }

    /* Checkboxes */
    .checkbox { margin: 6px 0; font-size: 10pt; }
    .checkbox.checked { font-weight: normal; }
    .detail-fuites {
      margin-left: 20px; font-style: italic; color: #444;
      font-size: 9pt; margin-top: 4px;
    }

    /* Lignes de saisie */
    .ligne-saisie {
      border-bottom: 1px solid #888;
      height: 22px; margin: 8px 0;
    }

    /* Photo mention */
    .mention-photo {
      color: #c00; font-weight: bold; text-align: center;
      margin: 14px 0; font-size: 10pt;
    }

    .grid-2 { display: grid; grid-template-columns: 1fr; gap: 10px; }
  `;

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <style>${css}</style>
</head>
<body>
  ${page1}
  ${pagesEssais.join('')}
</body>
</html>`;
}

// ─────────────────────────────────────────────
// Endpoint : GET /api/constats/:id/pv-pdf
// ─────────────────────────────────────────────
exports.genererPVPDF = async (req, res) => {
  try {
    const { id } = req.params;

    // 1. Récupérer le constat depuis la base
    const constatResult = await pool.query(
            `SELECT c.*, p.nom as projet_nom, p.reference as projet_reference,
              p.maitre_douvrage, p.logo_maitre_douvrage
       FROM constats c
       JOIN projets p ON c.projet_id = p.id
      WHERE c.id = $1 AND p.statut <> 'archive'`,
      [id]
    );

    if (constatResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Constat non trouvé' });
    }

    const constat = constatResult.rows[0];

    // 2. Construire les données du PV
    //    Adapter selon la structure réelle de votre table "constats"
    const pvData = {
      nomOperation: constat.projet_nom || constat.titre_constat,
      maitreDOuvrage: constat.maitre_douvrage || '',
      logoMaitreDOuvrage: constat.logo_maitre_douvrage || null,
      numeroLot: constat.lot_par_defaut || '',
      personnesDebutEssai: constat.personnes_debut
        ? JSON.parse(constat.personnes_debut)
        : [],
      personnesFinEssai: constat.personnes_fin
        ? JSON.parse(constat.personnes_fin)
        : [],
      // Les essais peuvent être stockés en JSON dans le constat,
      // ou récupérés depuis une table liée. Adapter selon votre schéma.
      essais: constat.essais
        ? JSON.parse(constat.essais)
        : [
            // Exemple de structure d'un essai :
            // {
            //   logementNumero: '28',
            //   logementsSansMiseEnEau: '13-15-6-4-12-10',
            //   realiseePar: 'DUPONT Jean',
            //   dateMiseEnEau: '18-09-2024',
            //   dateFinEssai: '22-09-2024',
            //   penteMesuree: 'OK',
            //   resultat: 'ok',          // 'ok' | 'fuites'
            //   detailFuites: '',
            // }
          ],
    };

    // 3. Générer le HTML
    const html = genererHTMLPV(pvData);

    // 4. Convertir en PDF avec Puppeteer
    const browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });

    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '15mm', bottom: '15mm', left: '15mm', right: '15mm' },
    });

    await browser.close();

    // 5. Envoyer le PDF
    const filename = `PV_mise_en_eau_${constat.projet_nom || id}_${Date.now()}.pdf`;

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': pdfBuffer.length,
    });

    res.end(pdfBuffer);

  } catch (error) {
    console.error('Erreur génération PV PDF:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─────────────────────────────────────────────
// Endpoint : POST /api/pv-pdf/preview
// Permet de tester sans base de données
// ─────────────────────────────────────────────
exports.previewPVPDF = async (req, res) => {
  try {
    const pvData = req.body; // données envoyées directement dans le body

    const html = genererHTMLPV(pvData);

    const browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });

    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '15mm', bottom: '15mm', left: '15mm', right: '15mm' },
    });

    await browser.close();

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline; filename="PV_preview.pdf"',
      'Content-Length': pdfBuffer.length,
    });

    res.end(pdfBuffer);

  } catch (error) {
    console.error('Erreur preview PV PDF:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};