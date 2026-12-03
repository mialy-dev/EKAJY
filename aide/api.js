const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export async function apiFetch(path, { method = "GET", body, headers = {} } = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    credentials: "include", // envoie/reçoit le cookie HttpOnly
    headers: { "Content-Type": "application/json", ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* réponse sans corps */
  }

  if (!res.ok) {
    const err = new Error(data?.message || "Une erreur est survenue. Veuillez réessayer.");
    err.status = res.status;
    err.errors = data?.errors; // erreurs par champ, si le backend en renvoie
    throw err;
  }
  return data;
}

export const authApi = {
  register: (payload) => apiFetch("/api/auth/register", { method: "POST", body: payload }),
  login: (payload) => apiFetch("/api/auth/login", { method: "POST", body: payload }),
  logout: () => apiFetch("/api/auth/logout", { method: "POST" }),
  me: () => apiFetch("/api/auth/me"),
  forgotPassword: (email) => apiFetch("/api/auth/forgot-password", { method: "POST", body: { email } }),
  resetPassword: (token, password) =>
    apiFetch("/api/auth/reset-password", { method: "POST", body: { token, password } }),
};