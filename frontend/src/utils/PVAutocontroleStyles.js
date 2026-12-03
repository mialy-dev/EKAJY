// pvAutocontroleStyles.js
// Styles du PV D'AUTOCONTRÔLE ET DE MISE EN EAU.
//
// IMPORTANT : ce PDF est généré via html2canvas (voir htmlVersPdfBlob dans
// export.js), qui réinterprète le CSS lui-même plutôt que de s'appuyer sur
// le moteur de rendu réel du navigateur. Il gère mal / pas du tout :
//   - display:grid
//   - gap (en flexbox comme en grid)
//   - le sélecteur :has()
//   - object-fit (souvent ignoré ou appliqué de façon incohérente)
// → on évite grid/gap/:has() comme déjà fait, ET on ne compte plus sur
//   max-height seul pour contraindre le logo : sans overflow:hidden sur le
//   conteneur, une image qui dépasse déborde visuellement au lieu d'être
//   coupée. On fixe donc une largeur ET une hauteur en dur sur .ac-logo,
//   avec overflow:hidden, pour un clipping garanti quel que soit le
//   support d'object-fit par html2canvas.
//
// Palette alignée sur les autres PV (pvMiseEnEau.js) pour cohérence
// visuelle entre tous les documents générés : bleu marine #1e3a5f,
// bordures gris-bleu #b6c6da, bandeaux clairs #dbe5f1.

export const CSS_AUTOCONTROLE = `
  *{box-sizing:border-box}
  body{font-family:'Calibri','Helvetica Neue',Arial,sans-serif;font-size:9.5pt;color:#1e293b;background:#fff}
  .page{page-break-after:always;padding:0}
  .page:last-child{page-break-after:auto}

  /* ── Bandeau supérieur (identique au PV de mise en eau) ──────────── */
  .ac-topbar{background:#1e3a5f;color:#fff;text-align:center;font-size:8pt;font-weight:700;
             text-transform:uppercase;letter-spacing:.08em;padding:4px 0;margin-bottom:0}

  .ac-body{padding:18px 28px 24px 28px}

  /* ── Header : flex SANS gap (espacement via margin) ───────────────── */
  .ac-header{display:flex;align-items:center;border:1px solid #1e3a5f;margin-bottom:16px}

  /* Logo : largeur ET hauteur fixes + overflow:hidden = clipping garanti,
     même si object-fit n'est pas honoré par html2canvas. */
  .ac-logo{flex-shrink:0;width:110px;height:64px;margin:0;overflow:hidden;
           display:flex;align-items:center;justify-content:center;
           border-right:1px solid #1e3a5f;padding:8px}
  .ac-logo img{width:100%;height:100%;object-fit:contain;display:block}
  .ac-logo-placeholder{width:100%;height:100%;display:flex;align-items:center;justify-content:center;
    font-size:13pt;font-weight:700;color:#1e3a5f;letter-spacing:-.3px}
  .ac-coords{flex:1;font-size:8.5pt;line-height:1.6;color:#475569;padding:10px 16px}
  .ac-coords strong{font-size:11pt;font-weight:700;color:#1e293b;display:block;margin-bottom:3px}
  .ac-coords a{color:#1e3a5f;text-decoration:none}

  /* ── Date ─────────────────────────────────────────────────────────── */
  .ac-date{text-align:right;font-weight:600;font-size:8.5pt;color:#64748b;margin:10px 0 14px 0}

  /* ── Titre encadré ────────────────────────────────────────────────── */
  .ac-title-box{background:#dbe5f1;border:1px solid #1e3a5f;text-align:center;padding:9px 0;margin-bottom:20px}
  .ac-title{font-size:12.5pt;font-weight:700;letter-spacing:.05em;color:#1e3a5f}

  /* ── Champs OPERATION / DESTINATION / LOCALISATION ───────────────── */
  .ac-field{font-size:9.5pt;margin:7px 0;color:#1e293b}
  .ac-field .ac-label{font-weight:700;color:#1e3a5f;letter-spacing:.03em}

  /* ── Paragraphes de texte courant ────────────────────────────────── */
  .paragraphe{font-size:9.5pt;line-height:1.6;margin:16px 0 8px 0;font-weight:400;color:#334155}

  /* ── Liste des défauts non constatés ─────────────────────────────── */
  .liste-defauts{margin:6px 0 18px 0;padding-left:24px;font-size:9.5pt;line-height:1.6;
                 font-weight:400;color:#334155}
  .liste-defauts li{margin-bottom:3px}

  /* ── Photos justificatives : <table> à 2 colonnes (pas de grid), avec
     hauteur fixe + overflow:hidden pour éviter tout débordement ──────── */
  .photos-table{width:100%;border-collapse:collapse;margin:20px 0}
  .photos-table td{width:50%;padding:0 8px;vertical-align:top}
  .photos-table td:first-child{padding-left:0}
  .photos-table td:last-child{padding-right:0}
  .photo-frame{width:100%;height:220px;overflow:hidden;display:block;
               border:1px solid #b6c6da;border-radius:3px;background:#f7fafc}
  .photo-frame img{width:100%;height:100%;object-fit:cover;display:block}

  /* ── Bloc de signature "POUR <entreprise>" ───────────────────────── */
  .signature-bloc{margin-top:40px;text-align:center;font-size:9.5pt;font-weight:700;color:#1e3a5f}
  .signature-bloc p{margin:4px 0}
  .signature-bloc .sig-frame{width:180px;height:70px;overflow:hidden;margin:8px auto;display:block;
                              border:1px solid #b6c6da;border-radius:3px}
  .signature-bloc .sig-frame img{width:100%;height:100%;object-fit:contain;display:block}
`;