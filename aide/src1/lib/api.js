import axios from 'axios';

// Adresse du backend (sans /api). Modifiable dans frontend/.env :  VITE_API_URL=http://localhost:5000
const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '').replace(/\/api$/, '');

const api = axios.create({
  baseURL: `${API_URL}/api`,   // toutes les routes du backend commencent par /api
  withCredentials: true,        // cookie HttpOnly "token"
});

// Compatibilité : si un appel écrit déjà '/api/xxx', on évite le doublon /api/api/xxx
api.interceptors.request.use((cfg) => {
  if (typeof cfg.url === 'string' && cfg.url.startsWith('/api/')) cfg.url = cfg.url.slice(4);
  return cfg;
});

export default api;
