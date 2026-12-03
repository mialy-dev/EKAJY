import { useState, useCallback, useEffect } from 'react';
import api from '../services/api';

// Clés localStorage
// - CLE_LOGO      : logo seul (trop lourd en base64 pour repasser par l'API à chaque lecture)
// - CLE_DONNEES   : nom / adresse / ville / tel / email — mis en cache pour que
//                    lireEntete() (fonction SYNCHRONE utilisée par les générateurs
//                    de PV/PDF) puisse y accéder sans attendre l'appel API.
const CLE_LOGO    = 'ekajy_entete_logo';
const CLE_DONNEES = 'ekajy_entete_donnees';

export const ENTETE_DEFAUT = {
  logo:      null,
  nom:       '',
  adresse:   '',
  ville:     '',
  tel:       '',
  email:     '',
};

// Lecture SYNCHRONE — utilisée dans les générateurs de PV (genererQuitusT,
// genererPVAutocontrole, buildHeader...). Doit donc lire depuis localStorage
// uniquement, jamais depuis l'API (asynchrone).
export function lireEntete() {
  try {
    const logo = localStorage.getItem(CLE_LOGO) || null;
    const raw  = localStorage.getItem(CLE_DONNEES);
    const donnees = raw ? JSON.parse(raw) : {};
    return { ...ENTETE_DEFAUT, ...donnees, logo };
  } catch {
    return { ...ENTETE_DEFAUT };
  }
}

// Écrit les données (hors logo) en cache local, pour que lireEntete() les retrouve.
function cacherDonnees(entete) {
  try {
    const { logo, ...donnees } = entete;
    localStorage.setItem(CLE_DONNEES, JSON.stringify(donnees));
  } catch {
    // silencieux : le cache est un confort, pas une source de vérité
  }
}

export function useEntete() {
  const [entete, setEnteteState] = useState(lireEntete);
  const [loading, setLoading]   = useState(true);

  // Chargement initial depuis l'API
  useEffect(() => {
    api.get('/entreprise')
      .then(res => {
        const d = res.data.data;
        const logo = d.logo || localStorage.getItem(CLE_LOGO) || null;
        const nouvelEntete = {
          logo,
          nom:     d.nom     || '',
          adresse: d.adresse || '',
          ville:   d.ville   || '',
          tel:     d.telephone || '',
          email:   d.email   || '',
        };
        setEnteteState(nouvelEntete);
        cacherDonnees(nouvelEntete); // ← clé du fix : on met en cache pour lireEntete()
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const sauvegarder = useCallback(async (nouvelEntete) => {
    const merged = { ...entete, ...nouvelEntete };
    // Logo stocké en localStorage (base64 trop volumineux pour l'API)
    if (merged.logo) localStorage.setItem(CLE_LOGO, merged.logo);
    else localStorage.removeItem(CLE_LOGO);

    await api.put('/entreprise', {
      nom:       merged.nom,
      email:     merged.email,
      telephone: merged.tel,
      adresse:   merged.adresse,
      ville:     merged.ville,
      logo:      null, // logo géré en localStorage
    });
    setEnteteState(merged);
    cacherDonnees(merged); // ← idem ici
  }, [entete]);

  return { entete, sauvegarder, loading };
}