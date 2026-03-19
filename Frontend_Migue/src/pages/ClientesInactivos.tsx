import { useState, useEffect } from "react";
import api from "../config/api";
import Swal from "sweetalert2";

interface Cliente {
  id_cliente: number;
  nombre: string;
  apellidos: string;
  email?: string;
  telefono?: string;
  rfc?: string;
  ciudad?: string;
  estado?: string;
  activo: boolean;
  fechaCreacion: string;
}

function ClientesInactivos() {
  const [clientesInactivos, setClientesInactivos] = useState<Cliente[]>([]);
  const [loading, setLoading] = useState(false);
  const [reactivandoCliente, setReactivandoCliente] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  // Cargar clientes inactivos al montar el componente
  useEffect(() => {
    cargarClientesInactivos();
  }, []);

  const cargarClientesInactivos = async () => {
    try {
      setLoading(true);
      const response = await api.get('/clientes/inactivos/lista');
      setClientesInactivos(response.data);
    } catch (error: any) {
      console.error("❌ ERROR al cargar clientes inactivos:", error);

      await Swal.fire({
        icon: "error",
        title: "Error",
        text: error.response?.data?.message || "Error al cargar clientes inactivos",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleReactivarCliente = async (cliente: Cliente) => {
    try {
      const result = await Swal.fire({
        title: "¿Reactivar cliente?",
        html: `
          <div class="text-left">
            <p class="mb-2"><strong>Cliente:</strong> ${cliente.nombre} ${cliente.apellidos}</p>
            <p class="mb-2"><strong>Email:</strong> ${cliente.email || 'N/A'}</p>
            <p class="mb-2"><strong>RFC:</strong> ${cliente.rfc || 'N/A'}</p>
            <p class="mt-4">El cliente volverá a aparecer en la lista de clientes activos.</p>
          </div>
        `,
        icon: "question",
        showCancelButton: true,
        confirmButtonColor: "#10b981",
        cancelButtonColor: "#6b7280",
        confirmButtonText: "Sí, reactivar",
        cancelButtonText: "Cancelar",
      });

      if (!result.isConfirmed) return;

      setReactivandoCliente(true);

      await api.patch(`/clientes/${cliente.id_cliente}/reactivar`);

      // Actualizar lista removiendo el cliente reactivado
      setClientesInactivos(prev =>
        prev.filter(c => c.id_cliente !== cliente.id_cliente)
      );

      await Swal.fire({
        icon: "success",
        title: "Cliente reactivado",
        text: `${cliente.nombre} ${cliente.apellidos} ha sido reactivado exitosamente`,
        timer: 2000,
        showConfirmButton: false,
      });
    } catch (error: any) {
      console.error("❌ ERROR al reactivar cliente:", error);

      await Swal.fire({
        icon: "error",
        title: "Error",
        text: error.response?.data?.message || "Error al reactivar el cliente",
      });
    } finally {
      setReactivandoCliente(false);
    }
  };

  // Filtrar clientes por búsqueda
  const clientesFiltrados = clientesInactivos.filter((cliente) => {
    const searchLower = searchTerm.toLowerCase();
    return (
      cliente.nombre?.toLowerCase().includes(searchLower) ||
      cliente.apellidos?.toLowerCase().includes(searchLower) ||
      cliente.email?.toLowerCase().includes(searchLower) ||
      cliente.rfc?.toLowerCase().includes(searchLower)
    );
  });

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 dark:text-dark-text">Clientes Inactivos</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted">
            Gestión de clientes desactivados del sistema
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={cargarClientesInactivos}
            disabled={loading}
            className="inline-flex items-center px-4 py-2 border border-gray-300 dark:border-dark-border text-sm font-medium rounded-md text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Actualizar
          </button>
        </div>
      </div>

      {/* Búsqueda */}
      <div className="flex gap-4">
        <div className="relative flex-1">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="block w-full pl-10 pr-3 py-2 border border-gray-300 dark:border-dark-border rounded-md leading-5 bg-white dark:bg-dark-input placeholder-gray-500 dark:placeholder-dark-muted dark:text-dark-text focus:outline-none focus:placeholder-gray-400 focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
            placeholder="Buscar por nombre, email o RFC..."
          />
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <svg
              className="h-5 w-5 text-gray-400 dark:text-dark-muted"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </div>
        </div>
      </div>

      {/* Tabla de clientes */}
      <div className="bg-white dark:bg-dark-elevated shadow overflow-hidden sm:rounded-lg">
        {loading ? (
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
            <p className="mt-4 text-sm text-gray-500 dark:text-dark-muted">Cargando clientes inactivos...</p>
          </div>
        ) : clientesFiltrados.length === 0 ? (
          <div className="text-center py-12">
            <svg
              className="mx-auto h-12 w-12 text-gray-400 dark:text-dark-muted"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
              />
            </svg>
            <h3 className="mt-2 text-sm font-medium text-gray-900 dark:text-dark-text">
              {searchTerm ? "No se encontraron resultados" : "No hay clientes inactivos"}
            </h3>
            <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted">
              {searchTerm
                ? "Intenta con otro término de búsqueda"
                : "Todos los clientes están activos"}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-dark-border">
              <thead className="bg-gray-50 dark:bg-dark-surface">
                <tr>
                  <th
                    scope="col"
                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider"
                  >
                    Cliente
                  </th>
                  <th
                    scope="col"
                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider"
                  >
                    Contacto
                  </th>
                  <th
                    scope="col"
                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider"
                  >
                    RFC
                  </th>
                  <th
                    scope="col"
                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider"
                  >
                    Ubicación
                  </th>
                  <th
                    scope="col"
                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider"
                  >
                    Fecha Creación
                  </th>
                  <th
                    scope="col"
                    className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider"
                  >
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-dark-elevated divide-y divide-gray-200 dark:divide-dark-border">
                {clientesFiltrados.map((cliente) => (
                  <tr key={cliente.id_cliente} className="hover:bg-gray-50 dark:hover:bg-dark-hover">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="flex-shrink-0 h-10 w-10 bg-gray-200 dark:bg-dark-hover rounded-full flex items-center justify-center">
                          <span className="text-gray-600 dark:text-dark-subtle font-medium text-sm">
                            {cliente.nombre?.charAt(0)}{cliente.apellidos?.charAt(0)}
                          </span>
                        </div>
                        <div className="ml-4">
                          <div className="text-sm font-medium text-gray-900 dark:text-dark-text">
                            {cliente.nombre} {cliente.apellidos}
                          </div>
                          <div className="text-sm text-gray-500 dark:text-dark-muted">ID: {cliente.id_cliente}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900 dark:text-dark-text">{cliente.email || "N/A"}</div>
                      <div className="text-sm text-gray-500 dark:text-dark-muted">{cliente.telefono || "N/A"}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900 dark:text-dark-text">{cliente.rfc || "N/A"}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900 dark:text-dark-text">{cliente.ciudad || "N/A"}</div>
                      <div className="text-sm text-gray-500 dark:text-dark-muted">{cliente.estado || "N/A"}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-dark-muted">
                      {new Date(cliente.fechaCreacion).toLocaleDateString("es-MX")}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <button
                        onClick={() => handleReactivarCliente(cliente)}
                        disabled={reactivandoCliente}
                        className="inline-flex items-center px-3 py-2 border border-transparent text-sm leading-4 font-medium rounded-md text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <svg className="h-4 w-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                          />
                        </svg>
                        {reactivandoCliente ? "Reactivando..." : "Reactivar"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Footer con información */}
      {!loading && clientesFiltrados.length > 0 && (
        <div className="bg-white dark:bg-dark-elevated px-4 py-3 border-t border-gray-200 dark:border-dark-border sm:px-6">
          <div className="text-sm text-gray-700 dark:text-dark-subtle">
            Mostrando <span className="font-medium">{clientesFiltrados.length}</span> cliente
            {clientesFiltrados.length !== 1 ? "s" : ""} inactivo
            {clientesFiltrados.length !== 1 ? "s" : ""}
            {searchTerm && ` de ${clientesInactivos.length} total${clientesInactivos.length !== 1 ? "es" : ""}`}
          </div>
        </div>
      )}
    </div>
  );
}

export default ClientesInactivos;
