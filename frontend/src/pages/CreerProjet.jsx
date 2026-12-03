import { useState, useEffect, useRef } from "react";
import { projetService } from "../services/api";
import { sauvegarderFichier } from "../utils/localSave";
import ProjetForm from "../components/ProjetForm";
import "../styles/CreerProjet.css";

function CreerProjet({ setActivePage, projetId, onRetour, onProjetOuvert, onRegisterSave, onOuvrirConstat, onCreerConstat }) {
  const [initialData,    setInitialData]    = useState(null);
  const [loading,        setLoading]        = useState(true);
  const [nomEntreprise,  setNomEntreprise]  = useState('');
  const [isSubmitting,   setIsSubmitting]   = useState(false);

  const estEnEdition = Boolean(projetId);

  useEffect(() => {
    const init = async () => {
      try {
        const res = await import('../services/api').then(m => m.default.get('/entreprise'));
        setNomEntreprise(res.data?.data?.nom || '');
      } catch { /* silencieux */ }
      if (projetId) {
        await chargerProjet();
        onProjetOuvert?.(projetId);
      } else {
        setLoading(false);
      }
    };
    init();
  }, [projetId]);

  const chargerProjet = async () => {
    try {
      const result = await projetService.obtenirParId(projetId);
      setInitialData(result.data);
    } catch (error) {
      console.error("❌ Erreur chargement projet :", error);
      alert("Impossible de charger le projet à modifier");
    } finally {
      setLoading(false);
    }
  };

  // Expose au parent (FileMenu) une sauvegarde locale sur disque
  const formDataRef = useRef(null);

  const handleEnregistrerLocal = async () => {
    if (!formDataRef.current) return;
    const result = await sauvegarderFichier(formDataRef.current, fileHandleRef.current);
    if (result?.fileHandle) fileHandleRef.current = result.fileHandle;
  };

  const fileHandleRef = useRef(null);

  useEffect(() => {
    if (onRegisterSave) onRegisterSave(handleEnregistrerLocal);
  }, []);

  const handleSave = async (formData) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      if (!formData.nom || !formData.adresse) {
        alert("Veuillez renseigner le nom du projet et l'adresse");
        return;
      }

      if (!estEnEdition && (!formData.plans || formData.plans.length === 0)) {
        alert("Vous devez importer au moins un plan avant de créer le projet");
        return;
      }

      const payload = { ...formData };

      if (estEnEdition) {
        console.log("📤 Mise à jour du projet :", projetId);
        const result = await projetService.mettreAJour(projetId, payload);
        console.log("✅ Projet mis à jour :", result);
        alert("Projet modifié avec succès !");
      } else {
        console.log("📤 Envoi au backend :", {
          nom:          payload.nom,
          nbPlans:      payload.plans.length,
          plansAvecImg: payload.plans.filter(p => p.cropped_image).length,
        });
        const result = await projetService.creer(payload);
        console.log("✅ Projet créé :", result);
        alert("Projet créé avec succès !");
      }

      if (onRetour) {
        onRetour();
      } else {
        setActivePage("liste");
      }
    } catch (error) {
      console.error("❌ Erreur sauvegarde projet :", error);
      alert(error.response?.data?.message || "Erreur lors de la sauvegarde du projet");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return <div className="creer-page">Chargement...</div>;
  }

  return (
    <div className="creer-page">
      <ProjetForm
        initial={initialData ? initialData : { societe1: nomEntreprise }}
        onSave={handleSave}
        isSubmitting={isSubmitting}
        onCancel={onRetour || (() => setActivePage("liste"))}
        onFormChange={(data) => { formDataRef.current = data; }}
        projetId={projetId}
        onOuvrirConstat={onOuvrirConstat}
        onCreerConstat={onCreerConstat}
      />
    </div>
  );
}

export default CreerProjet;