import axios from 'axios';

export const API_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
});

// Injecte le token JWT automatiquement sur chaque requête
api.interceptors.request.use(config => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Si 401 → token expiré ou invalide → on vide le localStorage et on redirige
// On utilise un flag pour éviter les boucles de rechargement multiples
let _redirecting = false;
api.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 401 && !_redirecting) {
      _redirecting = true;
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      // Petit délai pour laisser les autres requêtes en cours se terminer
      setTimeout(() => { window.location.reload(); }, 100);
    }
    return Promise.reject(err);
  }
);

// Services pour les projets
export const projetService = {
  creer: async (data) => {
    const response = await api.post('/projets', data);
    return response.data;
  },

  obtenirTous: async () => {
    const response = await api.get('/projets');
    return response.data;
  },

  obtenirParId: async (id) => {
    const response = await api.get(`/projets/${id}`);
    return response.data;
  },

  mettreAJour: async (id, data) => {
    const response = await api.put(`/projets/${id}`, data);
    return response.data;
  },

  supprimer: async (id) => {
    const response = await api.delete(`/projets/${id}`);
    return response.data;
  },

  changerStatut: async (id, statut) => {
    const response = await api.patch(`/projets/${id}/statut`, { statut });
    return response.data;
  },
};

// Services pour les constats
export const constatService = {
  creer: async (data) => {
    const response = await api.post('/constats', data);
    return response.data;
  },

  obtenirTous: async () => {
    const response = await api.get('/constats');
    return response.data;
  },

  obtenirParProjet: async (projetId) => {
    const response = await api.get(`/constats/projet/${projetId}`);
    return response.data;
  },

  obtenirParId: async (id) => {
    const response = await api.get(`/constats/${id}`);
    return response.data;
  },

  mettreAJour: async (id, data) => {
    const response = await api.put(`/constats/${id}`, data);
    return response.data;
  },

  supprimer: async (id) => {
    const response = await api.delete(`/constats/${id}`);
    return response.data;
  },

  changerStatut: async (id, statut) => {
    const response = await api.patch(`/constats/${id}/statut`, { statut });
    return response.data;
  },

  ajouterAnnotation: async (constatId, constatPlanId, annotationData) => {
    const response = await api.post(`/constats/${constatId}/plans/${constatPlanId}/annotations`, annotationData);
    return response.data;
  },
   obtenirPlansAvecAnnotations: async (id) => {
    const response = await api.get(`/constats/${id}/plans-avec-annotations`);
    return response.data;
  },
  finaliser: async (id) => {
    const response = await api.post(`/constats/${id}/finaliser`);
    return response.data;
  },
};

export const zoneService = {
  obtenirParPlan: async (constatId, planId) => {
    const response = await api.get(`/constats/${constatId}/plans/${planId}/zones`);
    return response.data;
  },
  // `mesures` = objet calculé par ZonePopup (construireMesuresFinales dans
  // utils/mesuresTypologies.js), même format que celui des zones de situation
  // du plan projet. Il est enregistré dans zones.mesures, la colonne lue par
  // le calcul du temps de tâche. Remplace l'ancien paramètre `accessoires`.
  ajouter: async (constatId, planId, numero, typologie, x, y, width, height, points, numeroLot, surface, perimetre, mesures) => {
    const response = await api.post(`/constats/${constatId}/plans/${planId}/zones`, { numero, numero_lot: numeroLot, typologie, x, y, width, height, points, surface, perimetre, mesures });
    return response.data;
  },
  supprimer: async (constatId, planId, zoneId) => {
    const response = await api.delete(`/constats/${constatId}/plans/${planId}/zones/${zoneId}`);
    return response.data;
  },
  mettreAJour: async (constatId, planId, zoneId, data) => {
    const response = await api.put(`/constats/${constatId}/plans/${planId}/zones/${zoneId}`, data);
    return response.data;
  },
};

// Nombre total de logements par bâtiment, ressaisi à chaque constat
export const batimentService = {
  obtenirParConstat: async (constatId) => {
    const response = await api.get(`/constats/${constatId}/batiments`);
    return response.data;
  },
  definir: async (constatId, batiment, nbLogementsTotal) => {
    const response = await api.post(`/constats/${constatId}/batiments`, { batiment, nbLogementsTotal });
    return response.data;
  },
};

export const reserveService = {
  obtenirTous: async () => {
    const response = await api.get('/reserves');
    return response.data;
  },
  changerStatut: async (annoId, statut) => {
    const response = await api.patch(`/reserves/${annoId}/statut`, { statut });
    return response.data;
  },
};

export const documentService = {
  obtenirParConstat: async (constatId) => {
    const response = await api.get(`/constats/${constatId}/documents`);
    return response.data;
  },
  uploader: async (constatId, fichier) => {
    const form = new FormData();
    form.append('fichier', fichier);
    const response = await api.post(`/constats/${constatId}/documents`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  supprimer: async (docId) => {
    const response = await api.delete(`/documents/${docId}`);
    return response.data;
  },
  urlFichier: (docId) => `${API_URL}/documents/${docId}/fichier`,
};

export const rapportEntretienService = {
  obtenirTous: () => api.get('/rapports-entretien').then(r => r.data),
  obtenirSuivi: () => api.get('/rapports-entretien/suivi').then(r => r.data),
  creer: (data) => api.post('/rapports-entretien', data).then(r => r.data),
  modifier: (id, data) => api.put(`/rapports-entretien/${id}`, data).then(r => r.data),
  toggleSuivi: (id, afficher_suivi) => api.patch(`/rapports-entretien/${id}/suivi`, { afficher_suivi }).then(r => r.data),
  supprimer: (id) => api.delete(`/rapports-entretien/${id}`).then(r => r.data),
};

export const utilisateurService = {
  suggestions: () => api.get('/utilisateurs/suggestions').then(r => r.data),
};

// Calcul du temps de tâche estimé pour un projet (surfaces + rendements de référence)
export const tempsTacheService = {
  calculer: (projetId, hauteurs = {}) => api.get(`/temps-tache/${projetId}`, { params: { hauteurs: JSON.stringify(hauteurs) } }).then(r => r.data),
};

export default api;