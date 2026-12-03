const STORAGE_KEY   = 'ekajy_projet_courant';
const RECENTS_KEY   = 'ekajy_projets_recents';
const MAX_RECENTS   = 7;

// Sauvegarde le projet courant (brouillon local)
export function sauvegarderLocal(formData) {
  try {
    const payload = {
      ...formData,
      _savedAt: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    // Ajoute dans les récents
    ajouterRecent({ nom: formData.nom, _savedAt: payload._savedAt, _local: true });
    return true;
  } catch (e) {
    console.error('Erreur sauvegarde locale:', e);
    return false;
  }
}

// Charge le brouillon local
export function chargerLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// Supprime le brouillon local
export function supprimerLocal() {
  localStorage.removeItem(STORAGE_KEY);
}

// ─── Sauvegarde fichier sur le disque ───────────────────────
export async function sauvegarderFichier(formData) {
  const payload = JSON.stringify({ ...formData, _savedAt: new Date().toISOString() }, null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const nom = (formData.nom || 'projet').replace(/[^a-z0-9_-]/gi, '_');

  if (window.showSaveFilePicker) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: `${nom}.ekajy.json`,
        types: [{ description: 'Projet EKAJY', accept: { 'application/json': ['.json'] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return { ok: true };
    } catch (e) {
      if (e.name === 'AbortError') return { ok: false, aborted: true };
      return { ok: false };
    }
  }

  // Fallback téléchargement
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${nom}.ekajy.json`;
  a.click();
  URL.revokeObjectURL(url);
  return { ok: true };
}

// ─── Attend que le rendu du document soit réellement stable ────────
// Contrairement à un setTimeout fixe, on attend les vrais signaux de fin
// de chargement : polices (@font-face) puis toutes les images (<img>).
// Un setTimeout fixe est trop court sur les pages avec beaucoup d'images
// (elles ne sont pas encore chargées → boîtes à hauteur ~0 → mise en page
// "tassée" au moment de la capture), et inutilement long sur les pages
// avec peu de contenu. Un timeout de sécurité évite un blocage infini si
// une image reste bloquée en chargement (ex. souci réseau).
async function attendreRenduComplet(doc, { timeoutMs = 4000 } = {}) {
  const attente = (async () => {
    // 1. Attendre les polices
    if (doc.fonts && doc.fonts.ready) {
      try {
        await doc.fonts.ready;
      } catch {
        // on ignore, on continue quand même
      }
    }

    // 2. Attendre toutes les images
    const images = Array.from(doc.images || []);
    await Promise.all(images.map(img => {
      if (img.complete && img.naturalWidth !== 0) return Promise.resolve();
      return new Promise(resolve => {
        img.addEventListener('load', resolve, { once: true });
        img.addEventListener('error', resolve, { once: true }); // ne pas bloquer sur une image cassée
      });
    }));

    // 3. Un double rAF pour laisser le navigateur finir un cycle de layout/paint
    await new Promise(resolve => {
      (doc.defaultView || window).requestAnimationFrame(() => {
        (doc.defaultView || window).requestAnimationFrame(resolve);
      });
    });
  })();

  // Filet de sécurité : si jamais une image/police bloque indéfiniment
  const securite = new Promise(resolve => setTimeout(resolve, timeoutMs));

  await Promise.race([attente, securite]);
}

// ─── Génère un PDF (Blob) depuis du HTML via html2canvas + jsPDF ───────
// Pagination automatique : si le contenu d'une ".page" dépasse la hauteur
// d'une page A4, elle est découpée en plusieurs pages PDF réelles, en
// coupant entre les blocs (lignes de tableau, en-têtes de section...) —
// jamais au milieu d'un élément — pour ne jamais écraser/déformer le rendu.
export async function htmlVersPdfBlob(html) {
  const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
    import('html2canvas'),
    import('jspdf'),
  ]);

  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'position:fixed;left:-9999px;top:0;width:794px;height:1123px;border:none;';
  document.body.appendChild(iframe);
  iframe.contentDocument.open();
  iframe.contentDocument.write(html);
  iframe.contentDocument.close();

  await attendreRenduComplet(iframe.contentDocument);

  const pages = iframe.contentDocument.querySelectorAll('.page');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const A4_W = 210, A4_H = 297;
  const SCALE = 1.5;
  const PAGE_H_PX = 1123; // hauteur CSS d'1 page A4 pour une largeur de 794px

  let firstPdfPage = true;
  const ajouterCanvas = (canvas, hauteurMm) => {
    if (!firstPdfPage) pdf.addPage();
    firstPdfPage = false;
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.85), 'JPEG', 0, 0, A4_W, hauteurMm);
  };

  for (let i = 0; i < pages.length; i++) {
    const pageEl = pages[i];
    const fullHeight = pageEl.scrollHeight;

    // Cas normal : le contenu tient dans une page A4 → comportement inchangé
    if (fullHeight <= PAGE_H_PX + 2) {
      const canvas = await html2canvas(pageEl, {
        scale: SCALE,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        width: 794,
      });
      ajouterCanvas(canvas, A4_H);
      continue;
    }

    // Cas débordant : on capture TOUT le contenu à sa vraie hauteur, puis
    // on le découpe en plusieurs pages PDF, en coupant aux frontières de
    // blocs (tr, en-têtes...) les plus proches de chaque limite de page.
    const canvasFull = await html2canvas(pageEl, {
      scale: SCALE,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      width: 794,
      height: fullHeight,
      windowHeight: fullHeight,
    });

    const cuts = trouverPointsDeCoupe(pageEl, PAGE_H_PX);

    for (let s = 0; s < cuts.length - 1; s++) {
      const yStart = cuts[s] * SCALE;
      const yEnd   = cuts[s + 1] * SCALE;
      const sliceH = yEnd - yStart;
      if (sliceH <= 0) continue;

      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = canvasFull.width;
      sliceCanvas.height = sliceH;
      const ctx = sliceCanvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
      ctx.drawImage(
        canvasFull,
        0, yStart, canvasFull.width, sliceH,
        0, 0, canvasFull.width, sliceH
      );

      // hauteur mm proportionnelle à la tranche réellement capturée
      const hauteurMm = (sliceH / canvasFull.width) * A4_W;
      ajouterCanvas(sliceCanvas, hauteurMm);
    }
  }

  document.body.removeChild(iframe);
  return pdf.output('blob');
}

// Cherche les positions Y (en px CSS, relatives au haut de l'élément) où
// l'on peut couper .page sans casser un bloc en deux, en visant des
// tranches d'environ maxPageHeight.
function trouverPointsDeCoupe(pageEl, maxPageHeight) {
  const topPage = pageEl.getBoundingClientRect().top;
  const blocs = Array.from(
    pageEl.querySelectorAll('tr, .anno-titre, .plan-head, .plan-img-wrap, .essai-titre-bloc, .sig-bloc')
  );
  const positions = blocs
    .map(el => el.getBoundingClientRect().bottom - topPage)
    .filter(y => y > 0)
    .sort((a, b) => a - b);

  const fullHeight = pageEl.scrollHeight;
  const cuts = [0];
  let limite = maxPageHeight;

  while (limite < fullHeight) {
    const candidats = positions.filter(y => y > cuts[cuts.length - 1] && y <= limite);
    const coupe = candidats.length > 0 ? candidats[candidats.length - 1] : limite;
    cuts.push(coupe);
    limite = coupe + maxPageHeight;
  }
  cuts.push(fullHeight);
  return cuts;
}

// ─── Sauvegarde dossier projet (JSON + PDFs constats) ──────────────
export async function sauvegarderDossierProjet(nomProjet, constatsHtml) {
  if (!window.showDirectoryPicker) {
    return { ok: false, unsupported: true };
  }

  let dirHandle;
  try {
    dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
  } catch (e) {
    if (e.name === 'AbortError') return { ok: false, aborted: true };
    return { ok: false };
  }

  const nomDossier = (nomProjet || 'projet').replace(/[^a-z0-9_-]/gi, '_');
  const subDir = await dirHandle.getDirectoryHandle(nomDossier, { create: true });

  // Un PDF par constat
  for (const { nom, html } of constatsHtml) {
    const pdfBlob = await htmlVersPdfBlob(html);
    const nomFichier = nom.replace(/[^a-z0-9_-]/gi, '_') + '.pdf';
    const pdfFile = await subDir.getFileHandle(nomFichier, { create: true });
    const pdfWritable = await pdfFile.createWritable();
    await pdfWritable.write(pdfBlob);
    await pdfWritable.close();
  }

  return { ok: true };
}

// Gestion des récents locaux
export function ajouterRecent(entry) {
  try {
    const recents = lireRecents().filter(r => r.nom !== entry.nom);
    recents.unshift(entry);
    localStorage.setItem(RECENTS_KEY, JSON.stringify(recents.slice(0, MAX_RECENTS)));
  } catch(error) {
    console.error('Erreur lors de l\'ajout du récent:', error);
  }
}

export function lireRecents() {
  try {
    return JSON.parse(localStorage.getItem(RECENTS_KEY) || '[]');
  } catch(error) {
    console.error('Erreur lors de la lecture des récents:', error);
    return [];
  }
}