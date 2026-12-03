const pool = require('../config/database');
const puppeteer = require('puppeteer');
const { envoyerEmailAvecPDF } = require('../helpers/emailService');

const STATUT_COLORS = {
  'À corriger': '#ef4444',
  'En cours':   '#f59e0b',
  'Levée':      '#22c55e',
};

function toImgSrc(cropped_image) {
  if (!cropped_image) return null;
  if (cropped_image.startsWith('data:')) return cropped_image;
  return `data:image/png;base64,${cropped_image}`;
}

// ═══════════════════════════════════════════════════════════════
// ANNOTATIONS
// ═══════════════════════════════════════════════════════════════

exports.obtenirAnnotations = async (req, res) => {
  try {
    const { id, planId } = req.params;
    const cpRes = await pool.query(
      'SELECT id FROM constat_plans WHERE constat_id = $1 AND plan_id = $2',
      [id, planId]
    );
    if (cpRes.rows.length === 0)
      return res.status(404).json({ success: false, message: 'Plan non trouvé dans ce constat' });
    const result = await pool.query(
      'SELECT * FROM annotations_constat WHERE constat_plan_id = $1 ORDER BY numero',
      [cpRes.rows[0].id]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.ajouterAnnotation = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id, planId } = req.params;
    const { x, y, numero, remarque, statut, lot, couleur, zone_id } = req.body;
    const cpRes = await pool.query(
      'SELECT id FROM constat_plans WHERE constat_id = $1 AND plan_id = $2',
      [id, planId]
    );
    if (cpRes.rows.length === 0)
      return res.status(404).json({ success: false, message: 'Plan non trouvé dans ce constat' });
    const result = await client.query(
      `INSERT INTO annotations_constat
         (constat_plan_id, x, y, numero, remarque, statut, lot, couleur, zone_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [cpRes.rows[0].id, x, y, numero, remarque, statut, lot, couleur || '#ef4444', zone_id || null]
    );
    await client.query('UPDATE constats SET updated_at = NOW() WHERE id = $1', [id]);
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  } finally {
    client.release();
  }
};

exports.modifierAnnotation = async (req, res) => {
  const client = await pool.connect();
  try {
    const { annoId } = req.params;
    const { remarque, statut, lot, couleur } = req.body;
    const result = await client.query(
      `UPDATE annotations_constat
       SET remarque=$1, statut=$2, lot=$3, couleur=$4, updated_at=NOW()
       WHERE id=$5 RETURNING *`,
      [remarque, statut, lot, couleur || '#ef4444', annoId]
    );
    if (result.rows.length === 0)
      return res.status(404).json({ success: false, message: 'Annotation non trouvée' });
    await client.query(
      `UPDATE constats SET updated_at = NOW()
       WHERE id = (SELECT cp.constat_id FROM constat_plans cp
                   JOIN annotations_constat ac ON ac.constat_plan_id = cp.id
                   WHERE ac.id = $1)`,
      [annoId]
    );
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  } finally {
    client.release();
  }
};

exports.supprimerAnnotation = async (req, res) => {
  const client = await pool.connect();
  try {
    // Récupérer le constat_id avant suppression
    const infoRes = await client.query(
      `SELECT cp.constat_id FROM constat_plans cp
       JOIN annotations_constat ac ON ac.constat_plan_id = cp.id
       WHERE ac.id = $1`,
      [req.params.annoId]
    );
    const result = await client.query(
      'DELETE FROM annotations_constat WHERE id=$1 RETURNING *',
      [req.params.annoId]
    );
    if (result.rows.length === 0)
      return res.status(404).json({ success: false, message: 'Annotation non trouvée' });
    if (infoRes.rows.length > 0)
      await client.query('UPDATE constats SET updated_at = NOW() WHERE id = $1', [infoRes.rows[0].constat_id]);
    res.json({ success: true, message: 'Annotation supprimée' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  } finally {
    client.release();
  }
};

// ═══════════════════════════════════════════════════════════════
// GÉNÉRATION PDF
// ═══════════════════════════════════════════════════════════════

exports.genererPVPDF = async (req, res) => {
  let browser;
  try {
    const { id } = req.params;
    const constatRes = await pool.query(
      `SELECT c.*, p.nom as projet_nom, p.reference as projet_reference
       FROM constats c JOIN projets p ON c.projet_id = p.id
       WHERE c.id = $1 AND p.statut <> 'archive'`,
      [id]
    );
    if (constatRes.rows.length === 0)
      return res.status(404).json({ success: false, message: 'Constat non trouvé' });
    const constat = constatRes.rows[0];

    const plansRes = await pool.query(
      `SELECT pl.id, pl.batiment, pl.niveau, pl.designation, pl.cropped_image, cp.id as cp_id
       FROM constat_plans cp
       JOIN plans pl ON cp.plan_id = pl.id
       WHERE cp.constat_id = $1
       ORDER BY pl.page_number`,
      [id]
    );

    const plans = await Promise.all(
      plansRes.rows.map(async (plan) => {
        const annoRes = await pool.query(
          `SELECT ac.*,
            COALESCE(
              json_agg(
                json_build_object(
                  'id',        ph.id,
                  'mime_type', ph.mime_type,
                  'donnees',   encode(ph.donnees, 'base64')
                )
              ) FILTER (WHERE ph.id IS NOT NULL),
              '[]'
            ) AS photos
           FROM annotations_constat ac
           LEFT JOIN remarques r  ON r.annotation_id = ac.id
           LEFT JOIN photos    ph ON ph.remarque_id  = r.id
           WHERE ac.constat_plan_id = $1
           GROUP BY ac.id
           ORDER BY ac.numero`,
          [plan.cp_id]
        );
        return { ...plan, annotations: annoRes.rows };
      })
    );

    const html = genererHTML(constat, plans);

    browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });
    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '0mm', bottom: '14mm', left: '0mm', right: '0mm' },
    });

    const filename = `PV_${constat.titre_constat}_${constat.projet_nom}.pdf`
      .replace(/[^a-zA-Z0-9_\-\.]/g, '_');

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': pdfBuffer.length,
    });
    res.end(pdfBuffer);
  } catch (err) {
    console.error('Erreur génération PDF:', err);
    res.status(500).json({ success: false, message: err.message });
  } finally {
    if (browser) await browser.close();
  }
};

function genererHTML(constat, plans) {
  const fmt = (d) => d ? new Date(d).toLocaleDateString('fr-FR') : '—';
  const toutesAnnos = plans.flatMap(p => p.annotations);
  const statsGlobal = Object.keys(STATUT_COLORS).reduce((acc, s) => {
    acc[s] = toutesAnnos.filter(a => a.statut === s).length;
    return acc;
  }, {});

  const dateButoir = constat.date_butoir
    ? new Date(constat.date_butoir)
    : constat.date_constat
      ? new Date(new Date(constat.date_constat).getTime() + 48 * 60 * 60 * 1000)
      : null;

  // ── En-tête commun à toutes les pages ──
  const header = `
    <div class="topbar">Plan de contrôle</div>
    <div class="header">
      <div class="logo">
        <div class="logo-txt">SHLMR</div>
        <div class="logo-sub">Groupe ActionLogement</div>
      </div>
      <div class="header-mid">
        <div class="header-main">${constat.titre_constat}</div>
        <div class="header-tag">${constat.projet_nom}${constat.reference_doc ? ' — Réf. ' + constat.reference_doc : ''}</div>
      </div>
      <div class="header-right">
        <div class="hr-version">Version 1</div>
        <div class="hr-date">${fmt(constat.date_constat)}</div>
      </div>
    </div>`;

  // ── Page de garde ──
  const garde = `
    <div class="page">${header}
      <div class="page-body">

        <div class="garde-info">
          <p class="garde-line"><strong>Nom de l'opération :</strong> ${constat.projet_nom}</p>
          <p class="garde-line"><strong>Entreprise titulaire du lot :</strong> ${constat.lot_par_defaut || '—'}</p>
          <p class="garde-line"><strong>Date du Constat :</strong> ${fmt(constat.date_constat)} &nbsp;—&nbsp; <strong>Date Butoir :</strong> ${fmt(dateButoir)}</p>
        </div>

        <p class="presences-titre">Personnes présentes lors de la mise en eau :</p>
        <table class="presences-table">
          <thead>
            <tr><th>Nom / Prénom / Organisme</th><th>Visa</th></tr>
          </thead>
          <tbody>
            <tr><td></td><td></td></tr>
            <tr><td></td><td></td></tr>
            <tr><td></td><td></td></tr>
            <tr><td></td><td></td></tr>
            <tr><td></td><td></td></tr>
          </tbody>
        </table>
        <p class="presences-note">La MOE nommera un représentant pour assister aux essais</p>
        <p class="presences-note">La SHLMR est représenté par le Chargé de travaux</p>

        <p class="presences-titre" style="margin-top:24px">Personnes présentes lors de la fin de la mise en eau :</p>
        <table class="presences-table">
          <thead>
            <tr><th>Nom / Prénom / Organisme</th><th>Visa</th></tr>
          </thead>
          <tbody>
            <tr><td></td><td></td></tr>
            <tr><td></td><td></td></tr>
            <tr><td></td><td></td></tr>
            <tr><td></td><td></td></tr>
            <tr><td></td><td></td></tr>
          </tbody>
        </table>
        <p class="presences-note">La MOE nommera un représentant pour assister aux essais</p>
        <p class="presences-note">La SHLMR est représenté par le Chargé de travaux</p>

      </div>
    </div>`;

  // ── Page ESSAI (fiche par logement / mise en eau) ──
  // Les valeurs statiques reprennent le modèle du PDF de référence.
  // Remplacez-les par des champs dynamiques si la DB les contient plus tard.
  const essai = `
    <div class="page">${header}
      <div class="page-body">

        <div class="essai-titre-bloc">ESSAI 1</div>

        <p class="essai-line">
          <strong>Logement N :</strong>
          &nbsp;BATIMENTS A LOGEMENTS : -11-3-2-1-9-8-7
        </p>
        <p class="essai-line essai-line-light">
          LOGEMENTS AVEC BAIGNOIRE SANS MISE EN EAU : 13-15-6-4-12-10
        </p>

        <p class="essai-line" style="margin-top:14px">
          <strong>Essai réalisé :</strong> ${constat.essai_realise_par || 'LAGOURDE JEAN SYLVANO'}
        </p>

        <p class="essai-protocole">
          Mise en eau de la douche à l'italienne pendant 48h avec de l'eau colorée avec au moins 5&nbsp;cm
          de profondeur au niveau de l'évacuation.
        </p>

        <p class="essai-label">Localisation :</p>
        <p class="essai-label-light">
          <em>Si plusieurs douches dans le logement, préciser la localisation :</em>
        </p>
        <div class="essai-field-line"></div>
        <div class="essai-field-line"></div>

        <table class="essai-dates-table">
          <tbody>
            <tr>
              <td class="essai-dt-lbl"><strong>Date et heure de mise en eau :</strong></td>
              <td class="essai-dt-val">${constat.date_mise_en_eau || '18-09-2024'}</td>
            </tr>
            <tr>
              <td class="essai-dt-lbl"><strong>Date et heure de fin de l'essai :</strong></td>
              <td class="essai-dt-val">${constat.date_fin_essai || '22-09-2024'}</td>
            </tr>
          </tbody>
        </table>

        <p class="essai-label" style="margin-top:12px">
          <strong>Pente mesurée</strong> <em>(vers les évacuations)</em> :&nbsp;
          <span class="essai-val-inline">${constat.pente_mesuree || 'OK'}</span>
        </p>

        <p class="essai-label" style="margin-top:16px"><strong>Constats :</strong></p>

        <div class="essai-constats">
          <label class="essai-checkbox-row essai-checked">
            <span class="essai-checkbox essai-checkbox-checked">✕</span>
            <span>Pas d'infiltrations</span>
          </label>
          <label class="essai-checkbox-row">
            <span class="essai-checkbox">□</span>
            <span>Infiltrations et/ou fuites par :</span>
          </label>
          <p class="essai-label-light" style="margin-left:24px">
            <em>Détailler la localisation des infiltrations et/ou fuites</em>
          </p>
          <div class="essai-field-line" style="margin-left:24px"></div>
          <div class="essai-field-line" style="margin-left:24px"></div>
          <div class="essai-field-line" style="margin-left:24px"></div>
        </div>

        <p class="essai-photos-note">Intégrer au PV des photos de l'essai et du constat</p>

        <div class="essai-visa-bloc">
          <p class="essai-label"><strong>Visa</strong></p>
          <p class="essai-line">
            Nom/Prénom/Fonction de la personne ayant réalisé l'essai.
            &nbsp;${constat.essai_visa || 'LAGOURDE Jean Sylvano'}
          </p>
          
        </div>

      </div>
    </div>`;

  // ── Pages plans ──
  const pagesPlans = plans.map(plan => {
    const annos  = plan.annotations;
    const imgSrc = toImgSrc(plan.cropped_image);

    const imgBlock = imgSrc ? `
      <div class="plan-img-inner">
        <img src="${imgSrc}" class="plan-img" />
        <svg class="plan-svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet">
          ${annos.map(a => `
            <g transform="translate(${a.x},${a.y})">
              <circle cx="0" cy="0" r="3.2"
                fill="${a.couleur || STATUT_COLORS[a.statut] || '#ef4444'}"
                stroke="white" stroke-width="0.7"/>
              <text x="0" y="1.1" text-anchor="middle" font-size="2.6"
                fill="white" font-weight="bold" font-family="Arial">${a.numero}</text>
            </g>`).join('')}
        </svg>
      </div>`
    : `<div class="plan-no-img">Image non disponible</div>`;

    const tableau = annos.length > 0 ? `
      <table class="anno-table">
        <thead><tr><th>#</th><th>Statut</th><th>Lot</th><th>Remarque</th><th>Photos</th></tr></thead>
        <tbody>
          ${annos.map(a => {
            const photosHtml = (a.photos || []).length > 0
              ? `<div class="photos-row">${a.photos.map(ph => `
                  <img src="data:${ph.mime_type};base64,${ph.donnees}"
                    class="pdf-photo" alt="photo"/>`).join('')}</div>`
              : '<span class="no-photo">—</span>';
            return `
            <tr>
              <td class="td-num">
                <span class="pin-sm" style="background:${a.couleur || STATUT_COLORS[a.statut] || '#ef4444'}">${a.numero}</span>
              </td>
              <td><span class="badge" style="color:${STATUT_COLORS[a.statut]};border-color:${STATUT_COLORS[a.statut]}">${a.statut || '—'}</span></td>
              <td class="td-lot">${a.lot || '—'}</td>
              <td class="td-rem">${a.remarque || '—'}</td>
              <td class="td-photos">${photosHtml}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>`
    : `<p class="no-anno">Aucune annotation sur ce plan.</p>`;

    return `
      <div class="page">${header}
        <div class="page-body">
          <div class="plan-head">
            <b>${plan.batiment || '—'}</b>
            <span class="chev">›</span>${plan.niveau || '—'}
            <span class="chev">›</span>${plan.designation || '—'}
            <span class="badge-count">${annos.length} annotation${annos.length !== 1 ? 's' : ''}</span>
          </div>
          <div class="plan-img-wrap">${imgBlock}</div>
          <div class="anno-bloc">
            <div class="anno-titre">Détail des annotations</div>
            ${tableau}
          </div>
        </div>
      </div>`;
  });

  return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><style>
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

    /* ── Page de garde ── */
    .garde-info{margin:18px 0 20px 0}
    .garde-line{font-size:10pt;font-weight:400;margin-bottom:8px}
    .garde-line strong{font-weight:700}

    .presences-titre{font-size:10pt;font-weight:700;margin:18px 0 8px 0}
    .presences-table{width:100%;border-collapse:collapse;margin-bottom:6px}
    .presences-table th{background:#dbe5f1;color:#1e3a5f;padding:7px 14px;text-align:center;
                        font-weight:700;font-size:9pt;border:1px solid #b6c6da}
    .presences-table td{padding:10px 14px;border:1px solid #b6c6da;height:28px}
    .presences-table th:first-child,.presences-table td:first-child{width:70%}
    .presences-table th:last-child,.presences-table td:last-child{width:30%}
    .presences-note{font-size:7.5pt;font-style:italic;color:#475569;margin-top:2px}

    /* ── Stats ── */
    .stats-wrap{margin-top:24px}
    .stats-title{font-size:9pt;font-weight:700;color:#1e3a5f;text-transform:uppercase;
                 letter-spacing:.06em;margin-bottom:10px;padding-bottom:6px;border-bottom:2px solid #1e3a5f}
    .stats-row{display:flex;gap:12px}
    .stat-card{flex:1;border:1px solid #b6c6da;border-radius:4px;padding:14px;text-align:center;background:#f7fafc}
    .stat-card-total{background:#eef2f7}
    .stat-n{font-size:26pt;font-weight:900;line-height:1}
    .stat-lbl{font-size:7.5pt;color:#475569;margin-top:5px;text-transform:uppercase;letter-spacing:.03em}

    /* ── Page ESSAI ── */
    .essai-titre-bloc{background:#e8edf2;border:1px solid #b6c6da;text-align:center;
                      font-size:10pt;font-weight:700;color:#1e3a5f;padding:8px 0;
                      margin-bottom:18px;letter-spacing:.06em}
    .essai-line{font-size:10pt;margin-bottom:6px}
    .essai-line-light{font-size:9.5pt;color:#1e293b;margin-bottom:10px}
    .essai-protocole{font-size:10pt;line-height:1.6;margin:14px 0 16px 0}
    .essai-label{font-size:10pt;font-weight:700;margin-bottom:4px}
    .essai-label-light{font-size:8.5pt;font-style:italic;color:#475569;margin-bottom:6px}
    .essai-field-line{border-bottom:1px solid #94a3b8;margin:10px 0}
    .essai-dates-table{width:100%;border-collapse:collapse;margin:14px 0}
    .essai-dt-lbl{font-size:10pt;font-weight:700;padding:4px 0;width:55%}
    .essai-dt-val{font-size:10pt;padding:4px 0;border-bottom:1px solid #94a3b8}
    .essai-val-inline{font-size:10pt;font-weight:400}
    .essai-constats{margin:10px 0 18px 0}
    .essai-checkbox-row{display:flex;align-items:flex-start;gap:8px;font-size:10pt;
                        margin-bottom:8px;cursor:default}
    .essai-checkbox{font-size:13pt;line-height:1;min-width:18px;color:#1e293b}
    .essai-checkbox-checked{color:#1e293b;font-weight:700}
    .essai-photos-note{color:#dc2626;font-weight:700;font-size:10pt;
                       text-align:right;margin:18px 0 24px 0}
    .essai-visa-bloc{margin-top:16px}
    .essai-visa-box{border:1px solid #b6c6da;height:60px;margin-top:8px;border-radius:3px}

    /* ── Plan pages ── */
    .plan-head{display:flex;align-items:center;gap:6px;padding:9px 14px;background:#dbe5f1;
               border:1px solid #b6c6da;border-radius:4px;margin-bottom:14px;font-size:9pt;color:#1e3a5f}
    .chev{color:#7c93ab}
    .badge-count{margin-left:auto;font-size:7.5pt;color:#1e3a5f;font-weight:700;background:#fff;
                 padding:3px 9px;border-radius:10px;border:1px solid #b6c6da}
    .plan-img-wrap{display:flex;justify-content:center;margin-bottom:16px}
    .plan-img-inner{position:relative;display:inline-block;max-width:100%;line-height:0}
    .plan-img{max-width:100%;max-height:300px;display:block;border:1px solid #b6c6da;border-radius:3px}
    .plan-svg{position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none}
    .plan-no-img{height:140px;display:flex;align-items:center;justify-content:center;background:#f7fafc;
                 border:1px dashed #b6c6da;border-radius:3px;color:#94a3b8;font-size:9pt;margin-bottom:16px}

    /* ── Tableau annotations ── */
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
    .badge{display:inline-block;padding:2px 7px;border-radius:10px;font-size:7pt;font-weight:600;
           border:1px solid;background:transparent}
    .td-lot{color:#475569;font-weight:500;width:80px}
    .td-rem{line-height:1.5}
    .td-photos{width:120px;vertical-align:middle}
    .photos-row{display:flex;flex-wrap:wrap;gap:4px}
    .pdf-photo{width:52px;height:52px;object-fit:cover;border-radius:3px;border:1px solid #b6c6da}
    .no-photo{color:#94a3b8;font-size:7.5pt}
    .no-anno{color:#94a3b8;font-style:italic;font-size:8.5pt;padding:12px 0}
  </style></head><body>${garde}${essai}${pagesPlans.join('')}</body></html>`;
}

// ═══════════════════════════════════════════════════════════════
// ENVOI PAR EMAIL
// ═══════════════════════════════════════════════════════════════

exports.envoyerPVParEmail = async (req, res) => {
  let browser;
  try {
    const { id } = req.params;
    const { destinataires } = req.body;

    if (!destinataires?.length)
      return res.status(400).json({ success: false, message: 'Fournir au moins un destinataire' });

    const constatRes = await pool.query(
      `SELECT c.*, p.nom as projet_nom FROM constats c JOIN projets p ON c.projet_id = p.id WHERE c.id = $1`,
      [id]
    );
    if (constatRes.rows.length === 0)
      return res.status(404).json({ success: false, message: 'Constat non trouvé' });
    const constat = constatRes.rows[0];

    const plansRes = await pool.query(
      `SELECT pl.id, pl.batiment, pl.niveau, pl.designation, pl.cropped_image, cp.id as cp_id
       FROM constat_plans cp JOIN plans pl ON cp.plan_id = pl.id
       WHERE cp.constat_id = $1 ORDER BY pl.page_number`,
      [id]
    );
    const plans = await Promise.all(plansRes.rows.map(async (plan) => {
      const annoRes = await pool.query(
        `SELECT ac.*,
          COALESCE(json_agg(json_build_object('id',ph.id,'mime_type',ph.mime_type,'donnees',encode(ph.donnees,'base64'))) FILTER (WHERE ph.id IS NOT NULL),'[]') AS photos
         FROM annotations_constat ac
         LEFT JOIN remarques r ON r.annotation_id = ac.id
         LEFT JOIN photos ph ON ph.remarque_id = r.id
         WHERE ac.constat_plan_id = $1 GROUP BY ac.id ORDER BY ac.numero`,
        [plan.cp_id]
      );
      return { ...plan, annotations: annoRes.rows };
    }));

    const html = genererHTML(constat, plans);

    browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-setuid-sandbox'] });
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });
    const pdfBuffer = await page.pdf({
      format: 'A4', printBackground: true,
      margin: { top: '0mm', bottom: '14mm', left: '0mm', right: '0mm' },
    });
    await browser.close();
    browser = null;

    const pdfNom = `PV_${constat.titre_constat}_${constat.projet_nom}.pdf`.replace(/[^a-zA-Z0-9_\-\.]/g, '_');

    // Sauvegarder le PDF en base pour générer un lien de téléchargement
    const docRes = await pool.query(
      `INSERT INTO documents_constat (constat_id, nom, mime_type, taille, donnees)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [id, pdfNom, 'application/pdf', pdfBuffer.length, Buffer.from(pdfBuffer)]
    );
    const docId = docRes.rows[0].id;
    const baseUrl = process.env.APP_URL || `http://localhost:${process.env.PORT || 5000}`;
    const lienPDF = `${baseUrl}/api/documents/${docId}/fichier`;

    await envoyerEmailAvecPDF(destinataires, {
      projet_nom:    constat.projet_nom,
      titre_constat: constat.titre_constat,
      auteur:        req.user?.nom || req.user?.email || 'EKAJY',
      lienPDF,
      pdfNom,
    });

    res.json({ success: true, message: `PV envoyé à ${destinataires.length} destinataire(s)` });
  } catch (err) {
    console.error('Erreur envoi PV par email:', err);
    res.status(500).json({ success: false, message: err.message });
  } finally {
    if (browser) await browser.close();
  } 
};