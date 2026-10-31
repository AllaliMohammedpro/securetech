import axios from 'axios';

/**
 * Client HTTP Axios centralisé (AppSec Hardened).
 * Règles de sécurité :
 * 1. withCredentials = true : permet l'envoi/réception sécurisé des cookies HttpOnly (SameSite=Strict) pour le refresh token.
 * 2. Token d'accès injecté dynamiquement depuis la mémoire (JAMAIS depuis localStorage/sessionStorage).
 * 3. Intercepteur de réponse pour capturer les erreurs uniformes et le correlationId.
 */

// Stockage en mémoire du jeton d'accès JWT
let inMemoryAccessToken = null;

export const setAccessToken = (token) => {
  inMemoryAccessToken = token;
};

export const getAccessToken = () => inMemoryAccessToken;

export const clearAccessToken = () => {
  inMemoryAccessToken = null;
};

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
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

    // Ne pas boucler si l'erreur 401 provient déjà de l'endpoint de refresh ou de login
    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !originalRequest.url.includes('/auth/login') &&
      !originalRequest.url.includes('/auth/refresh')
    ) {
      originalRequest._retry = true;
      try {
        // Tentative de renouvellement silencieux via le cookie HttpOnly
        const refreshResponse = await axios.post(
          `${import.meta.env.VITE_API_BASE_URL || '/api'}/auth/refresh`,
          {},
          { withCredentials: true }
        );

        const newAccessToken = refreshResponse.data.accessToken;
        setAccessToken(newAccessToken);
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        clearAccessToken();
        window.dispatchEvent(new CustomEvent('auth:expired'));
        return Promise.reject(refreshError);
      }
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
