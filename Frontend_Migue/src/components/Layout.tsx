import { useState, useEffect } from 'react';
import {
  HomeIcon,
  UsersIcon,
  ShoppingCartIcon,
  XMarkIcon,
  Bars3Icon,
  CubeIcon,
  ArrowLeftOnRectangleIcon,
  ChartBarIcon,
  UserGroupIcon,
  BellIcon,
  CreditCardIcon,
  TruckIcon,
  ReceiptPercentIcon,
  SunIcon,
  MoonIcon,
} from '@heroicons/react/24/outline';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { SidebarProvider } from '../contexts/SidebarContext';
import { useNotificaciones } from '../contexts/NotificacionesContext';
import { useTheme } from '../contexts/ThemeContext';
import { getComprasPendientes } from '../services/comprasService';
import NotificacionesModal from './NotificacionesModal';
import logo from '../assets/core-logo.png';

export default function Layout() {
  const { user, role, isAdmin, logout } = useAuth();
  const { comprasPendientes } = useNotificaciones();
  const { isDark, toggleTheme } = useTheme();
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [isDesktopSidebarCompact, setIsDesktopSidebarCompact] = useState(false);
  const [isNotificacionesModalOpen, setIsNotificacionesModalOpen] = useState(false);
  const [comprasPendientesData, setComprasPendientesData] = useState<any[]>([]);
  const location = useLocation();
  const navigate = useNavigate();

  const allNavigation = [
    { name: 'Resumen',   href: '/',          icon: HomeIcon,            allowedRoles: ['admin', 'vendedor'] },
    { name: 'Productos', href: '/productos',  icon: CubeIcon,            allowedRoles: ['vendedor', 'admin'] },
    { name: 'Ventas',    href: '/sales',      icon: ShoppingCartIcon,    allowedRoles: ['vendedor', 'admin'] },
    { name: 'Créditos',  href: '/creditos',   icon: CreditCardIcon,      allowedRoles: ['vendedor', 'admin'] },
    { name: 'Compras',   href: '/purchases',  icon: TruckIcon,           allowedRoles: ['vendedor', 'admin'] },
    { name: 'Usuarios',  href: '/usuarios',   icon: UsersIcon,           allowedRoles: ['admin', 'vendedor'] },
    { name: 'Clientes',  href: '/clientes',   icon: UserGroupIcon,       allowedRoles: ['admin', 'vendedor'] },
    { name: 'Facturas',  href: '/facturas',   icon: ReceiptPercentIcon,  allowedRoles: ['admin', 'vendedor'] },
  ];

  const navigation = allNavigation.filter(item => item.allowedRoles.includes(role || ''));

  const canAccessRoute = (pathname: string) => {
    const route = allNavigation.find(item => item.href === pathname);
    if (!route) return true;
    return route.allowedRoles.includes(role || '');
  };

  const getFirstAvailableRoute = () => {
    const firstAvailable = navigation[0];
    return firstAvailable ? firstAvailable.href : '/productos';
  };

  useEffect(() => {
    if (!canAccessRoute(location.pathname)) {
      navigate(getFirstAvailableRoute(), { replace: true });
    }
  }, [role, location.pathname, navigate]);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (mobile) {
        setIsSidebarOpen(false);
      } else {
        setIsSidebarOpen(!isDesktopSidebarCompact);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isDesktopSidebarCompact]);

  useEffect(() => {
    if (isMobile) setIsSidebarOpen(false);
  }, [location, isMobile]);

  const toggleSidebar = () => {
    if (isMobile) {
      setIsSidebarOpen(prev => !prev);
    } else {
      const newCompact = !isDesktopSidebarCompact;
      setIsDesktopSidebarCompact(newCompact);
      setIsSidebarOpen(!newCompact);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleOpenNotificaciones = async () => {
    try {
      const compras = await getComprasPendientes();
      setComprasPendientesData(compras);
    } catch {
      // abrir aunque falle
    }
    setIsNotificacionesModalOpen(true);
  };

  const closeSidebar = () => {
    if (isMobile) setIsSidebarOpen(false);
  };

  return (
    <div className="min-h-screen bg-gray-100 dark:bg-dark-bg transition-colors duration-200">
      {/* Overlay móvil */}
      {isMobile && isSidebarOpen && (
        <div
          className="fixed inset-0 bg-gray-600 bg-opacity-75 dark:bg-black dark:bg-opacity-60 z-20 transition-opacity"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      <div className="flex min-h-screen">
        {/* Sidebar */}
        <aside
          className={`
            fixed inset-y-0 left-0 z-30
            transition-all duration-300 ease-in-out
            ${isMobile
              ? (isSidebarOpen ? 'w-64 translate-x-0' : 'w-64 -translate-x-full')
              : (isSidebarOpen ? 'w-64' : 'w-0 overflow-hidden')
            }
            bg-white dark:bg-dark-surface shadow-lg dark:shadow-black/40
          `}
        >
          <div className={`flex flex-col h-full w-64 ${!isMobile && !isSidebarOpen ? 'hidden' : ''}`}>
            {/* Logo */}
            <div className="flex items-center justify-center h-16 px-4 border-b border-gray-200 dark:border-dark-border flex-shrink-0">
              <img src={logo} alt="CORE-Integra" className="h-28 w-auto" />
            </div>

            {/* Navigation */}
            <nav className="flex-1 px-4 py-4 space-y-1 overflow-y-auto">
              {navigation.map((item) => {
                const Icon = item.icon;
                const isCompras = item.name === 'Compras';
                const showComprasBadge = isCompras && isAdmin && comprasPendientes > 0;
                const isActive = location.pathname === item.href;

                return (
                  <Link
                    key={item.name}
                    to={item.href}
                    className={`flex items-center justify-between px-4 py-2 text-sm font-semibold rounded-md transition-colors duration-200 ${
                      isActive
                        ? 'bg-primary-500/20 text-primary-400 border-l-2 border-primary-500'
                        : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900 dark:text-dark-subtle dark:hover:bg-dark-hover dark:hover:text-primary-400'
                    }`}
                    onClick={() => setIsSidebarOpen(false)}
                  >
                    <div className="flex items-center min-w-0">
                      <Icon className="h-5 w-5 mr-3 flex-shrink-0" />
                      <span className="truncate">{item.name}</span>
                    </div>
                    {showComprasBadge && (
                      <span className="ml-2 inline-flex items-center justify-center px-2 py-1 text-xs font-bold leading-none text-white bg-green-600 rounded-full flex-shrink-0">
                        {comprasPendientes}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>

            {/* User info */}
            <div className="p-4 border-t border-gray-200 dark:border-dark-border flex-shrink-0">
              <div className="text-sm text-gray-500 dark:text-dark-muted">
                Conectado como:{' '}
                <span className="font-medium text-gray-700 dark:text-dark-subtle capitalize">{role}</span>
              </div>
            </div>
          </div>
        </aside>

        {/* Contenido principal */}
        <div
          className={`flex-1 flex flex-col min-w-0 transition-all duration-300 ease-in-out ${
            !isMobile && isSidebarOpen ? 'ml-64' : 'ml-0'
          }`}
        >
          {/* Header */}
          <header className="h-16 bg-white dark:bg-dark-surface shadow-sm dark:shadow-black/30 border-b border-gray-200 dark:border-dark-border sticky top-0 z-10 flex-shrink-0">
            <div className="h-full flex items-center justify-between px-4 sm:px-6">
              {/* Izquierda: toggle sidebar + campana */}
              <div className="flex items-center gap-2">
                <button
                  onClick={toggleSidebar}
                  className="p-2 rounded-md text-gray-400 hover:text-gray-500 hover:bg-gray-100 dark:text-dark-muted dark:hover:text-dark-text dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary-500 transition-colors duration-200"
                >
                  <span className="sr-only">{(isMobile && isSidebarOpen) ? 'Cerrar menú' : 'Abrir menú'}</span>
                  {(isMobile && isSidebarOpen) ? (
                    <XMarkIcon className="h-6 w-6" />
                  ) : (
                    <Bars3Icon className="h-6 w-6" />
                  )}
                </button>

                {!isSidebarOpen && isAdmin && (
                  <button
                    onClick={handleOpenNotificaciones}
                    className="relative p-2 rounded-md text-gray-400 hover:text-gray-500 hover:bg-gray-100 dark:text-dark-muted dark:hover:text-dark-text dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary-500 transition-colors duration-200"
                  >
                    <BellIcon className="h-6 w-6" />
                    {comprasPendientes > 0 && (
                      <span className="absolute -top-1 -right-1 inline-flex items-center justify-center px-2 py-1 text-xs font-bold leading-none text-black bg-primary-500 rounded-full min-w-[20px]">
                        {comprasPendientes}
                      </span>
                    )}
                  </button>
                )}
              </div>

              {/* Derecha: toggle tema + cerrar sesión */}
              <div className="flex items-center gap-2">
                <button
                  onClick={toggleTheme}
                  className="p-2 rounded-md text-gray-400 hover:text-gray-500 hover:bg-gray-100 dark:text-dark-muted dark:hover:text-dark-text dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-primary-500 transition-colors duration-200"
                  title={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                >
                  {isDark ? <SunIcon className="h-5 w-5" /> : <MoonIcon className="h-5 w-5" />}
                </button>

                <button
                  onClick={handleLogout}
                  className="flex items-center p-2 rounded-md text-gray-600 hover:text-gray-800 hover:bg-gray-100 dark:text-dark-subtle dark:hover:text-dark-text dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-primary-500 transition-colors duration-200"
                >
                  <ArrowLeftOnRectangleIcon className="h-5 w-5 mr-1 flex-shrink-0" />
                  <span className="text-sm font-medium hidden sm:inline">Cerrar Sesión</span>
                </button>
              </div>
            </div>
          </header>

          {/* Main content */}
          <main className="flex-1 p-3 sm:p-4 md:p-6 overflow-auto">
            {canAccessRoute(location.pathname) ? (
              <SidebarProvider closeSidebar={closeSidebar}>
                <Outlet />
              </SidebarProvider>
            ) : (
              <div className="flex flex-col items-center justify-center h-full py-10 sm:py-20">
                <div className="bg-white dark:bg-dark-elevated p-6 sm:p-8 rounded-lg shadow-md dark:shadow-black/30 max-w-md w-full mx-4">
                  <h2 className="text-xl sm:text-2xl font-bold text-gray-800 dark:text-dark-text mb-4">
                    Acceso Restringido
                  </h2>
                  <p className="text-sm sm:text-base text-gray-600 dark:text-dark-subtle mb-6">
                    No tienes permisos para acceder a esta sección como {role}.
                    Has sido redirigido a una página disponible.
                  </p>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>

      <NotificacionesModal
        isOpen={isNotificacionesModalOpen}
        onClose={() => setIsNotificacionesModalOpen(false)}
        compras={comprasPendientesData}
      />
    </div>
  );
}
