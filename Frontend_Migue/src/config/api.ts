import axios from 'axios';

function normalizeBaseUrl(url: string): string {
  // Evitar doble slash al concatenar rutas (axios hace simple concatenación)
  return url.trim().replace(/\/+$/, '')
}

function resolveApiBaseUrl(): string {
  // 1) Fuente principal: variable de entorno del frontend
  const explicit = import.meta.env.VITE_API_URL
  if (explicit) return normalizeBaseUrl(explicit)

  // 2) Último fallback: usar rutas relativas (útil con rewrites en Vercel: /api/* -> backend)
  return '/api'
}

// Configuración base de axios
const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  headers: {
    'Content-Type': 'application/json'
  },
  timeout: 10000, // 10 segundos de timeout (aumentado)
  withCredentials: true // Importante para CORS con credenciales
});

// Interceptor para agregar el token a las peticiones
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }    
    
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Interceptor para manejar errores
api.interceptors.response.use(
  response => response,
  error => {
    if (error.code === 'ECONNABORTED') {
      console.error('Timeout en la petición');
      return Promise.reject(new Error('El servidor está tardando demasiado en responder'));
    }
    
    if (!error.response) {
      console.error('Error de conexión:', error.message);
      return Promise.reject(new Error('No se pudo conectar con el servidor'));
    }

    // Si el error es de autenticación, redirigir al login
    if (error.response.status === 401) {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }

    // Debug mejorado para errores
    console.error('Error en la petición:', {
      status: error.response.status,
      statusText: error.response.statusText,
      data: error.response.data,
      url: error.config?.url,
      method: error.config?.method?.toUpperCase(),
      fullURL: error.response.config?.url // URL real que se intentó
    });
    
    return Promise.reject(error);
  }
);

export default api;