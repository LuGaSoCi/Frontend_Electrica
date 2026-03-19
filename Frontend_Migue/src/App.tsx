import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, RouterProvider, createRoutesFromElements, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Sales from './pages/Sales';
import Orders from './pages/Orders';
import Purchases from './pages/Purchases';
import ProductosPage from './pages/ProductosPage';
import Usuarios from './pages/Usuarios';
import Report from './pages/Reporte';
import FacturacionWidgetPage from './pages/FacturacionWidget';
import Clientes from './pages/Clientes';
import Creditos from './pages/Creditos';
import PrivateRoute from './components/PrivateRoute';
import { AuthProvider } from './hooks/useAuth';
import { NotificacionesProvider } from './contexts/NotificacionesContext';
import { ThemeProvider } from './contexts/ThemeContext';

const queryClient = new QueryClient();

const router = createBrowserRouter(
  createRoutesFromElements(
    <>
      <Route path="/login" element={<Login />} />
      <Route
        path="/"
        element={
          <PrivateRoute>
            <Layout />
          </PrivateRoute>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="productos" element={<ProductosPage />} />
        <Route path="sales" element={<Sales />} />
        <Route path="orders" element={<Orders />} />
        <Route path="purchases" element={<Purchases />} />
        <Route path="usuarios" element={<Usuarios />} />
        <Route path="sales-report" element={<Report />} />
        <Route path="facturas" element={<FacturacionWidgetPage />} />
        <Route path="clientes" element={<Clientes />} />
        <Route path="creditos" element={<Creditos />} />
      </Route>
    </>
  )
);

function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <NotificacionesProvider>
            <RouterProvider router={router} />
          </NotificacionesProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
