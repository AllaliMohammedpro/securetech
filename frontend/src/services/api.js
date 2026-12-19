import axios from 'axios';

/**
 * Client HTTP Axios centralisé (AppSec Hardened).
 * Règles de sécurité :
 * 1. withCredentials = true : permet l'envoi/réception sécurisé des cookies HttpOnly (SameSite=Strict) pour le refresh token.
 * 2. Token d'accès injecté dynamiquement depuis la mémoire (JAMAIS depuis localStorage/sessionStorage).
 * 3. Intercepteur de réponse pour capturer les erreurs uniformes et le correlationId.
 */

let inMemoryAccessToken = null;
let refreshInFlight = null;
let authInFlight = null;
let logoutInFlight = null;
let sessionVersion = 0;
let refreshAllowed = true;

export const getAccessToken = () => inMemoryAccessToken;

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';
const sessionConfig = { withCredentials: true, timeout: 30000 };
const sessionPaths = new Set(['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout']);

export function refreshSession() {
  if (!refreshAllowed || authInFlight || logoutInFlight) {
    return Promise.reject(new Error('Session inactive.'));
  }
  if (refreshInFlight) return refreshInFlight;

  const version = sessionVersion;
  refreshInFlight = axios.post(baseURL + '/auth/refresh', undefined, sessionConfig)
    .then(({ data }) => {
      if (version !== sessionVersion || typeof data?.accessToken !== 'string' || !data.accessToken) {
        throw new Error('Session expirée.');
      }
      inMemoryAccessToken = data.accessToken;
      return data;
    })
    .catch((error) => {
      if (version === sessionVersion) {
        sessionVersion++;
        refreshAllowed = false;
        inMemoryAccessToken = null;
        window.dispatchEvent(new CustomEvent('auth:expired'));
      }
      throw error;
    })
    .finally(() => { refreshInFlight = null; });
  return refreshInFlight;
}

export function submitAuthentication(path, payload) {
  if (authInFlight || logoutInFlight) {
    return Promise.reject(new Error('Une opération de session est en cours.'));
  }

  authInFlight = (async () => {
    await Promise.allSettled([refreshInFlight]);
    if (logoutInFlight) throw new Error('Session fermée.');
    const { data } = await api.post(path, payload);
    if (logoutInFlight) {
      throw new Error('La session a changé.');
    }
    if (typeof data?.accessToken === 'string' && data.accessToken) {
      sessionVersion++;
      refreshAllowed = true;
      inMemoryAccessToken = data.accessToken;
    }
    return data;
  })().finally(() => { authInFlight = null; });
  return authInFlight;
}

export function logoutSession() {
  if (logoutInFlight) return logoutInFlight;
  sessionVersion++;
  refreshAllowed = false;
  inMemoryAccessToken = null;

  // Attendre le dernier Set-Cookie avant de demander sa révocation.
  logoutInFlight = Promise.allSettled([refreshInFlight, authInFlight])
    .then(() => api.post('/auth/logout'))
    .finally(() => { logoutInFlight = null; });
  return logoutInFlight;
}

const api = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  },
  timeout: 30000,
});

// Intercepteur de requête : injection de l'Access Token en mémoire
api.interceptors.request.use(
  (config) => {
    config._sessionVersion = sessionVersion;
    config._sentToken = inMemoryAccessToken;
    if (inMemoryAccessToken) {
      config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Intercepteur de réponse : gestion des erreurs 401 et extraction du correlationId
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const correlationId = error.response?.headers?.['x-correlation-id'] || error.response?.data?.correlationId;

    if (
      error.response?.status === 401 &&
      originalRequest && !originalRequest._retry &&
      !sessionPaths.has(originalRequest.url?.split('?')[0]) &&
      originalRequest._sessionVersion === sessionVersion &&
      refreshAllowed && !authInFlight && !logoutInFlight
    ) {
      originalRequest._retry = true;
      if (!inMemoryAccessToken || originalRequest._sentToken === inMemoryAccessToken) {
        await refreshSession();
      }
      if (originalRequest._sessionVersion !== sessionVersion || !inMemoryAccessToken) {
        throw new Error('Session expirée.');
      }
      return api(originalRequest);
    }

    // Normalisation du message en cas de problème de connectivité ou timeout
    let errorMessage = error.response?.data?.message;
    if (!errorMessage) {
      if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
        errorMessage = 'Le serveur met trop de temps à répondre (délai dépassé).';
      } else if (error.message === 'Network Error' || !error.response) {
        errorMessage = 'Impossible de contacter le serveur backend (Vérifiez que le serveur tourne).';
      } else {
        errorMessage = 'Une erreur inattendue est survenue.';
      }
    }

    // Normalisation de l'objet d'erreur pour les composants UI (instance d'Error standard pour SAST)
    const apiError = new Error(errorMessage);
    apiError.status = error.response?.status || 500;
    apiError.error = error.response?.data?.error || 'Erreur de communication';
    apiError.correlationId = correlationId || (error.response ? 'NON_FOURNI' : 'RESEAU_INDISPONIBLE');
    apiError.validationErrors = error.response?.data?.validationErrors || null;

    return Promise.reject(apiError);
  }
);

export default api;
