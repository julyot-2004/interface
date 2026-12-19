
import axios from 'axios';

// ==========================================
// API CONFIGURATION
// ==========================================

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:4000/api'
).replace(/\/+$/, '');

const SOCKET_BASE_URL = (
  import.meta.env.VITE_SOCKET_URL || 'http://localhost:4000'
).replace(/\/+$/, '');

// ==========================================
// AXIOS INSTANCE
// ==========================================

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    Accept: 'application/json'
  }
});

// ==========================================
// REQUEST INTERCEPTOR
// JWT AUTHENTICATION
// ==========================================

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('novachat_token');

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// ==========================================
// RESPONSE INTERCEPTOR
// ERROR HANDLING
// ==========================================

api.interceptors.response.use(
  (response) => response,

  (error) => {
    const status = error.response?.status;
    const requestUrl = String(error.config?.url || '');

    const isAuthRequest =
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/register');

    if (status === 401 && !isAuthRequest) {
      localStorage.removeItem('novachat_token');
      localStorage.removeItem('novachat_user');

      window.dispatchEvent(
        new Event('novachat:unauthorized')
      );
    }

    if (!error.response && error.code === 'ERR_NETWORK') {
      console.error(
        '[NovaChat API] Impossible de contacter le serveur.',
        {
          apiBaseUrl: API_BASE_URL,
          message: error.message
        }
      );
    }

    if (error.code === 'ECONNABORTED') {
      console.error('[NovaChat API] Délai de connexion dépassé.');
    }

    return Promise.reject(error);
  }
);

// ==========================================
// ASSET URL HELPER
// AVATAR / IMAGE / VIDEO / FILE
// ==========================================

export const assetUrl = (path) => {
  if (!path) return '';

  const value = String(path).trim();

  if (!value) return '';

  // URL externe, blob ou data URL
  if (/^(https?:\/\/|data:|blob:)/i.test(value)) {
    return value;
  }

  const normalizedPath = value.startsWith('/')
    ? value
    : `/${value}`;

  return `${SOCKET_BASE_URL}${normalizedPath}`;
};

// ==========================================
// EXPORT CONFIGURATION
// ==========================================

export const API_URL = API_BASE_URL;
export const SERVER_URL = SOCKET_BASE_URL;

export default api;
