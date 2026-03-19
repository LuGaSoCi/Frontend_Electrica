import { createContext, useContext, useState, ReactNode, useEffect } from 'react';
import api from '../config/api';

interface User {
  id: number;
  email: string;
  nombre: string;
  rol: 'admin' | 'vendedor' | 'inventario';
  sucursal?: string;
  sucursal_codigo_postal?: string; // Código postal de la sucursal del usuario
} 

interface AuthContextType { 
  user: User | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  role: 'admin' | 'vendedor' | 'inventario' | null; 
  userBranchId: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      // Verificar el token y obtener la información del usuario
      api.get('/usuarios/me')
        .then(response => {

          setUser(response.data);
        })
        .catch((error) => {
          console.error('Error al verificar token:', error);
          // Si hay error, limpiar el token
          localStorage.removeItem('token');
          delete api.defaults.headers.common['Authorization'];
        })
        .finally(() => {
          setIsLoading(false);
        });
    } else {
      setIsLoading(false);
    }
  }, []);

  const login = async (email: string, password: string) => {
    try {

      const response = await api.post('/usuarios/login', { email, password });
      const { usuario, token } = response.data;
      
      localStorage.setItem('token', token);
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      setUser(usuario);

    } catch (error) {
      console.error('Error en login:', error);
      throw error;
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    delete api.defaults.headers.common['Authorization'];
    setUser(null);
  };

  const value = {
    user,
    isAuthenticated: !!user,
    isAdmin: user?.rol === 'admin',
    role: user?.rol || null, 
    userBranchId: user?.sucursal || null,
    login,
    logout,
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth debe ser usado dentro de un AuthProvider');
  }
  return context;
}