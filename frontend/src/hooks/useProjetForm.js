import { useState, useEffect } from "react";

export const BATIMENT_OPTIONS = [];
export const NIVEAU_OPTIONS   = [];

const enrichPlan = (plan) => ({
  ...plan,
  designation: [plan.batiment, plan.niveau].filter(Boolean).join(' – ') || plan.designation || '',
});

const NIVEAU_ORDER = [
  'Sous-sol 3', 'Sous-sol 2', 'Sous-sol 1',
  'RDC',
  'R+1', 'R+2', 'R+3', 'R+4', 'R+5', 'R+6', 'R+7', 'R+8', 'R+9', 'R+10',
  'Combles', 'Casquette', 'Toiture',
];

const niveauRank = (n) => {
  const i = NIVEAU_ORDER.indexOf(n);
  return i === -1 ? 999 : i;
};

export const sortPlans = (plansToSort) =>
  [...plansToSort].sort((a, b) => {
    const bat = (a.batiment || '').localeCompare(b.batiment || '', 'fr');
    if (bat !== 0) return bat;
    const niv = niveauRank(a.niveau) - niveauRank(b.niveau);
    if (niv !== 0) return niv;
    return a.pageNumber - b.pageNumber;
  });

const createBlankIntervenant = () => ({ nom: "", email: "", numero: "" });

const resizeIntervenants = (current, count) =>
  Array.from({ length: count }, (_, i) => current[i] || createBlankIntervenant());

export const normalisePlans = (plans) =>
  plans.map((plan) => {
    // Plan déjà en base (id numérique) et image non modifiée → on n'envoie pas
    // l'image pour alléger le payload (le backend garde l'image existante).
    const idEnBase = plan.id && !String(plan.id).includes('-') && !String(plan.id).includes('_');
    const imageModifiee = plan._imageModifiee === true;
    const cropped_image = (idEnBase && !imageModifiee)
      ? undefined
      : (plan.croppedImage || plan.fullPageImage || null);

    return {
      id:                  idEnBase ? plan.id : undefined,
      pageNumber:          plan.pageNumber,
      originalDesignation: plan.originalDesignation || "",
      type:                plan.type          || "",
      designation:         plan.designation   || "",
      batiment:            plan.batiment      || "",
      niveau:              plan.niveau        || "",
      planSituation:       plan.planSituation || "",
      crop_data:           plan.crop ? JSON.stringify(plan.crop) : null,
      render_scale:        plan.renderScale   || null,
      pdf_width_pt:        plan.pdfWidthPt    || null,
      pdf_height_pt:       plan.pdfHeightPt   || null,
      thumbnail:           plan.thumbnail     || null,
      ...(cropped_image !== undefined ? { cropped_image } : {}),
    };
  });

const buildForm = (initial) => ({
    societe1:        initial.societe1        || "",
    lots:            initial.lots            || [],
    nom:             initial.nom             || "",
    adresse:         initial.adresse         || "",
    codePostal:      initial.codePostal      || initial.code_postal      || "",
    telephone:       initial.telephone       || "",
    email:           initial.email           || "",
    nature:          initial.nature          || "Construction",
    phase:           initial.phase           || "Réception de supports",
    nbZonesTravaux:  "",
    nbZonesTotales:  "",
    nbIntervenants:  initial.nbIntervenants  ?? initial.intervenants?.length ?? "",
    surface:         initial.surface         || "",
    nombre_ouvriers: initial.nombre_ouvriers || "",
    maitreDOuvrage:  initial.maitreDOuvrage  || initial.maitre_douvrage || "",
    logoMaitreDOuvrage: initial.logoMaitreDOuvrage || initial.logo_maitre_douvrage || "",
    statut:          initial.statut === "archive" ? "archive"
      : "remarques_localisation",
    responsable_id:  initial.responsable_id  ? String(initial.responsable_id) : "",
});

export function useProjetForm(initial = {}) {
  const [form, setForm] = useState(() => buildForm(initial));

  const [intervenants, setIntervenants] = useState(() =>
    resizeIntervenants(
      initial.intervenants || [],
      Number(initial.nbIntervenants || initial.intervenants?.length || 0)
    )
  );

  const [plans,            setPlans]            = useState(initial.plans || []);
  const [pdfDocument,      setPdfDocument]      = useState(null);
  const [selectedPlanId,   setSelectedPlanId]   = useState("");
  const [isPreviewOpen,    setIsPreviewOpen]    = useState(false);
  const [isImportingPlans, setIsImportingPlans] = useState(false);
  const [importProgress,   setImportProgress]   = useState({ current: 0, total: 0 });

  // Réinitialise le form quand les données initiales arrivent (mode édition)
  useEffect(() => {
    if (!initial || !initial.nom) return;
    setForm(buildForm(initial));
    setIntervenants(resizeIntervenants(
      initial.intervenants || [],
      Number(initial.nbIntervenants || initial.intervenants?.length || 0)
    ));
    setPlans(initial.plans || []);
  }, [initial.id]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleIntervenantCountChange = (e) => {
    const value = e.target.value;
    const count = value === "" ? 0 : Math.max(0, Math.min(10, Number(value) || 0));
    setForm((prev) => ({ ...prev, nbIntervenants: value === "" ? "" : String(count) }));
    setIntervenants((prev) => resizeIntervenants(prev, count));
  };

  const handleIntervenantChange = (index, field, value) => {
    setIntervenants((prev) =>
      prev.map((it, i) => (i === index ? { ...it, [field]: value } : it))
    );
  };

  const handlePlanChange = (planId, field, value) => {
    const sortFields = ['batiment', 'niveau', 'pageNumber'];
    setPlans((prev) => {
      const updated = prev.map((p) => (p.id === planId ? enrichPlan({ ...p, [field]: value }) : p));
      return sortFields.includes(field) ? sortPlans(updated) : updated;
    });
  };

  const duplicatePlan = (planId) => {
    setPlans((prev) => {
      const idx  = prev.findIndex((p) => p.id === planId);
      if (idx === -1) return prev;
      const src  = prev[idx];
      const copy = {
        ...src,
        id:         `${src.id}_copy_${Date.now()}`,
        pageNumber: src.pageNumber + 0.5, // sera re-numéroté après tri
      };
      const next = [...prev.slice(0, idx + 1), copy, ...prev.slice(idx + 1)];
      // Re-numéroter les pageNumbers pour qu'ils soient entiers et consécutifs
      return sortPlans(next.map((p, i) => ({ ...p, pageNumber: i + 1 })));
    });
  };

  const deletePlan = (planId) => {
    setPlans((prev) => {
      const next = prev.filter((p) => p.id !== planId);
      return next.map((p, i) => ({ ...p, pageNumber: i + 1 }));
    });
    setSelectedPlanId((prev) => (prev === planId ? "" : prev));
    setIsPreviewOpen((prev) => (prev && selectedPlanId === planId ? false : prev));
  };

  // Fusionne plusieurs pages en une seule image (concaténation verticale)
  const mergePlans = (planIds) => {
    if (planIds.length < 2) return;

    setPlans((prev) => {
      const toMerge = planIds.map((id) => prev.find((p) => p.id === id)).filter(Boolean);
      if (toMerge.length < 2) return prev;

      const firstPlan = toMerge[0];
      const mergedId  = `merged_${Date.now()}`;

      const loadImage = (src) =>
        new Promise((resolve, reject) => {
          const img = new Image();
          img.onload  = () => resolve(img);
          img.onerror = reject;
          img.src = src;
        });

      Promise.all(toMerge.map((p) => loadImage(p.croppedImage || p.fullPageImage || '')))
        .then((images) => {
          const maxW   = Math.max(...images.map((i) => i.naturalWidth));
          const totalH = images.reduce((s, i) => s + i.naturalHeight, 0);
          if (!maxW || !totalH) return;

          const scaled = images.map((img) => ({
            img,
            w: maxW,
            h: Math.round(img.naturalHeight * (maxW / img.naturalWidth)),
          }));
          const scaledH = scaled.reduce((s, i) => s + i.h, 0);

          const canvas = document.createElement('canvas');
          canvas.width  = maxW;
          canvas.height = scaledH;
          const ctx = canvas.getContext('2d');
          let y = 0;
          scaled.forEach(({ img, w, h }) => {
            ctx.drawImage(img, 0, y, w, h);
            y += h;
          });

          const mergedImage = canvas.toDataURL('image/png');
          setPlans((current) => {
            const rest = current.filter((p) => !planIds.includes(p.id));
            const mergedPlan = {
              ...firstPlan,
              id:            mergedId,
              fullPageImage: mergedImage,
              croppedImage:  null,
              crop:          null,
              designation:   firstPlan.designation || `Fusion p.${toMerge.map((p) => p.pageNumber).join('+')}`,
            };
            return sortPlans([mergedPlan, ...rest]).map((p, i) => ({ ...p, pageNumber: i + 1 }));
          });
        })
        .catch((err) => console.error('Fusion échouée :', err));

      return prev;
    });
  };

  const openPlanPreview = (planId) => {
    setSelectedPlanId(planId);
    setIsPreviewOpen(true);
  };

  return {
    form, intervenants, plans, setPlans,
    pdfDocument, setPdfDocument,
    selectedPlanId, setSelectedPlanId,
    isPreviewOpen, setIsPreviewOpen,
    isImportingPlans, setIsImportingPlans,
    importProgress, setImportProgress,
    handleChange, handleIntervenantCountChange,
    handleIntervenantChange, handlePlanChange,
    openPlanPreview, duplicatePlan, deletePlan, mergePlans,
  };
}
