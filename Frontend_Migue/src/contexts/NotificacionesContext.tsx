import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { getComprasPendientesCount } from '../services/comprasService';
import { useAuth } from '../hooks/useAuth';

interface NotificacionesContextType {
  comprasPendientes: number;
  actualizarNotificaciones: () => Promise<void>;
}

const NotificacionesContext = createContext<NotificacionesContextType | undefined>(undefined);

export const useNotificaciones = () => {
  const context = useContext(NotificacionesContext);
  if (!context) {
    throw new Error('useNotificaciones debe ser usado dentro de NotificacionesProvider');
  }
  return context;
};

interface NotificacionesProviderProps {
  children: ReactNode;
}

export const NotificacionesProvider = ({ children }: NotificacionesProviderProps) => {
  const { isAdmin } = useAuth();
  const [comprasPendientes, setComprasPendientes] = useState(0);

  const actualizarNotificaciones = async () => {
    if (isAdmin) {
      try {
        const comprasCount = await getComprasPendientesCount();
        setComprasPendientes(comprasCount);
      } catch (error) {
        console.error('Error al actualizar notificaciones:', error);
      }
    }
  };

  useEffect(() => {
    actualizarNotificaciones();

    const interval = setInterval(actualizarNotificaciones, 60000);

    return () => clearInterval(interval);
  }, [isAdmin]);

  return (
    <NotificacionesContext.Provider value={{ comprasPendientes, actualizarNotificaciones }}>
      {children}
    </NotificacionesContext.Provider>
  );
};
