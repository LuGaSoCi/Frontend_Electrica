import { createContext, useContext, ReactNode } from 'react';

interface SidebarContextType {
  closeSidebar: () => void;
}

const SidebarContext = createContext<SidebarContextType | undefined>(undefined);

export const useSidebar = () => {
  const context = useContext(SidebarContext);
  if (!context) {
    // Si no hay contexto, retornar una función vacía (para compatibilidad)
    return { closeSidebar: () => {} };
  }
  return context;
};

interface SidebarProviderProps {
  children: ReactNode;
  closeSidebar: () => void;
}

export const SidebarProvider = ({ children, closeSidebar }: SidebarProviderProps) => {
  return (
    <SidebarContext.Provider value={{ closeSidebar }}>
      {children}
    </SidebarContext.Provider>
  );
};
