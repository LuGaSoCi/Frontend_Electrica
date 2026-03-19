import { useState, useEffect } from "react";
import api from "../config/api";
import Swal from "sweetalert2";
import { useAuth } from "../hooks/useAuth";
import ModalEditarCliente from "../components/common/ModalEditarCliente";
import { ClienteFormData, ClienteCreate, initialClienteForm } from "../types/cliente";

interface Cliente {
  id_cliente: number;
  nombre: string;
  apellidos: string;
  email?: string;
  email2?: string;
  email3?: string;
  telefono?: string;
  rfc?: string;
  razons?: string;
  usocfdi?: string;
  regimen?: string;
  numregidtrib?: string;
  calle?: string;
  numero_exterior?: string;
  numero_interior?: string;
  colonia?: string;
  ciudad?: string;
  delegacion?: string;
  localidad?: string;
  estado?: string;
  codpos?: string;
  pais?: string;
  activo: boolean;
  fechaCreacion: string;
  factura_com_synced?: boolean;
  factura_com_uid?: string;
  factura_com_sync_date?: string;
}

function Clientes() {
  const { isAdmin } = useAuth();
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [loading, setLoading] = useState(false);
  const [procesandoCliente, setProcesandoCliente] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'activos' | 'inactivos'>('todos');

  // Estados para el modal de edición
  const [showModalEditar, setShowModalEditar] = useState(false);
  const [clienteEditando, setClienteEditando] = useState<Cliente | null>(null);
  const [clienteForm, setClienteForm] = useState<ClienteFormData>(initialClienteForm);
  const [clienteFormErrors, setClienteFormErrors] = useState<Partial<ClienteCreate>>({});
  const [creatingCliente, setCreatingCliente] = useState(false);
  const [esEmpresaCliente, setEsEmpresaCliente] = useState(false);

  useEffect(() => {
    cargarClientes();
  }, []);

  const cargarClientes = async () => {
    try {
      setLoading(true);
      const response = await api.get('/clientes/todos/lista');
      setClientes(response.data);
    } catch (error: any) {
      console.error("❌ ERROR al cargar clientes:", error);

      await Swal.fire({
        icon: "error",
        title: "Error",
        text: error.response?.data?.message || "Error al cargar clientes",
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
            <p class="mt-4">El cliente volverá a aparecer como activo.</p>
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

      setProcesandoCliente(true);

      await api.patch(`/clientes/${cliente.id_cliente}/reactivar`);

      // Actualizar estado local
      setClientes(prev =>
        prev.map(c =>
          c.id_cliente === cliente.id_cliente
            ? { ...c, activo: true }
            : c
        )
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
      setProcesandoCliente(false);
    }
  };

  const handleEditarCliente = (cliente: Cliente) => {
    setClienteEditando(cliente);
    setClienteForm({
      nombre: cliente.nombre || '',
      apellidos: cliente.apellidos || '',
      email: cliente.email || '',
      email2: cliente.email2 || '',
      email3: cliente.email3 || '',
      telefono: cliente.telefono || '',
      rfc: cliente.rfc || '',
      razons: cliente.razons || '',
      usocfdi: cliente.usocfdi || '',
      regimen: cliente.regimen || '601',
      numregidtrib: cliente.numregidtrib || '',
      calle: cliente.calle || '',
      numero_exterior: cliente.numero_exterior || '',
      numero_interior: cliente.numero_interior || '',
      colonia: cliente.colonia || '',
      ciudad: cliente.ciudad || '',
      delegacion: cliente.delegacion || '',
      localidad: cliente.localidad || '',
      estado: cliente.estado || '',
      codpos: cliente.codpos || '',
      pais: cliente.pais || 'MEX'
    });
    setShowModalEditar(true);
  };

  const handleClienteFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;

    let processedValue: string | number = value;

    if (name === 'codpos') {
      const numericValue = value.replace(/\D/g, '').slice(0, 5);
      processedValue = numericValue;
    } else if (name === 'rfc') {
      processedValue = value.toUpperCase();
    } else if (name === 'email' || name === 'email2' || name === 'email3') {
      processedValue = value.toLowerCase();
    } else if (name === 'telefono') {
      processedValue = value.replace(/\D/g, '');
    } else {
      processedValue = value;
    }

    setClienteForm(prev => ({
      ...prev,
      [name]: processedValue,
    }));

    if (clienteFormErrors[name as keyof ClienteCreate]) {
      setClienteFormErrors(prev => ({
        ...prev,
        [name]: undefined,
      }));
    }
  };

  const validateClienteForm = (): boolean => {
    const errors: Partial<Record<keyof ClienteCreate, string>> = {};

    if (!clienteForm.nombre?.trim()) {
      errors.nombre = "El nombre es requerido";
    }
    // Apellidos es opcional

    if (clienteForm.email?.trim() && !/\S+@\S+\.\S+/.test(clienteForm.email)) {
      errors.email = "El email no es válido";
    }

    if (!clienteForm.rfc?.trim()) {
      errors.rfc = "El RFC es requerido";
    } else if (
      clienteForm.rfc !== "XAXX010101000" &&
      !/^[A-ZÑ&]{3,4}[0-9]{6}[A-V1-9][A-Z1-9][0-9A]$/.test(clienteForm.rfc)
    ) {
      errors.rfc = "El RFC no tiene un formato válido";
    }

    if (!clienteForm.razons?.trim()) {
      errors.razons = "La razón social es requerida";
    }

    if (!clienteForm.usocfdi || clienteForm.usocfdi === "") {
      errors.usocfdi = "Debe seleccionar un uso de CFDI";
    }

    if (!clienteForm.regimen?.trim()) {
      errors.regimen = "El régimen fiscal es requerido";
    }

    if (!clienteForm.calle?.trim()) {
      errors.calle = "La calle es requerida";
    }

    // Colonia es opcional - se guardará como "N/A" si está vacío

    if (!clienteForm.ciudad?.trim()) {
      errors.ciudad = "La ciudad es requerida";
    }

    if (!clienteForm.estado?.trim()) {
      errors.estado = "El estado es requerido";
    }

    const codposStr = String(clienteForm.codpos || '');
    if (!codposStr.trim() || codposStr.trim().length !== 5 || !/^\d{5}$/.test(codposStr.trim())) {
      errors.codpos = "El código postal debe ser un número de 5 dígitos";
    }

    setClienteFormErrors(errors);

    return Object.keys(errors).length === 0;
  };

  const handleSaveCliente = async () => {
    if (!validateClienteForm()) {
      return;
    }

    try {
      setCreatingCliente(true);

      const clienteData: ClienteCreate = {
        nombre: clienteForm.nombre.trim(),
        apellidos: esEmpresaCliente ? '' : clienteForm.apellidos.trim(),
        email: clienteForm.email.trim(),
        email2: clienteForm.email2?.trim() || "",
        email3: clienteForm.email3?.trim() || "",
        telefono: clienteForm.telefono?.trim() || "",
        rfc: clienteForm.rfc?.trim().toUpperCase() || "",
        razons: clienteForm.razons?.trim() || "",
        usocfdi: clienteForm.usocfdi || "",
        regimen: clienteForm.regimen?.trim() || "601",
        numregidtrib: clienteForm.numregidtrib?.trim() || "",
        calle: clienteForm.calle?.trim() || "",
        numero_exterior: clienteForm.numero_exterior?.trim() || "",
        numero_interior: clienteForm.numero_interior?.trim() || "",
        colonia: clienteForm.colonia?.trim() || "N/A",
        ciudad: clienteForm.ciudad?.trim() || "",
        delegacion: clienteForm.delegacion?.trim() || "",
        localidad: clienteForm.localidad?.trim() || "",
        estado: clienteForm.estado?.trim() || "",
        codpos: clienteForm.codpos?.trim() || "",
        pais: clienteForm.pais?.trim() || "MEX"
      };

      if (clienteEditando) {
        await api.put(`/clientes/${clienteEditando.id_cliente}`, clienteData);

        setClientes(prev => prev.map(c =>
          c.id_cliente === clienteEditando.id_cliente ? { ...c, ...clienteData } : c
        ));

        await Swal.fire({
          icon: "success",
          title: "Cliente actualizado",
          text: "Cliente actualizado exitosamente",
          timer: 2000,
          showConfirmButton: false,
        });
      }

      setShowModalEditar(false);
      setClienteForm(initialClienteForm);
      setClienteFormErrors({});
      setClienteEditando(null);
      setEsEmpresaCliente(false);

    } catch (err: any) {
      console.error("ERROR en handleSaveCliente:", err);

      let errorMessage = "Error al actualizar el cliente.";

      if (err.response?.data?.message) {
        errorMessage = err.response.data.message;
      } else if (err.message) {
        errorMessage = err.message;
      }

      if (errorMessage.toLowerCase().includes('rfc')) {
        setClienteFormErrors({
          rfc: "Este RFC ya está registrado. Por favor verifica el RFC.",
        });
      } else {
        setClienteFormErrors({
          nombre: errorMessage,
        });
      }

      await Swal.fire({
        icon: "error",
        title: "Error",
        text: errorMessage,
      });
    } finally {
      setCreatingCliente(false);
    }
  };

  const handleCloseModal = () => {
    setShowModalEditar(false);
    setClienteForm(initialClienteForm);
    setClienteFormErrors({});
    setClienteEditando(null);
    setEsEmpresaCliente(false);
  };

  const handleDesactivarCliente = async (cliente: Cliente) => {
    try {
      const result = await Swal.fire({
        title: "¿Desactivar cliente?",
        html: `
          <div class="text-left">
            <p class="mb-2"><strong>Cliente:</strong> ${cliente.nombre} ${cliente.apellidos}</p>
            <p class="mb-2"><strong>Email:</strong> ${cliente.email || 'N/A'}</p>
            <p class="mb-2"><strong>RFC:</strong> ${cliente.rfc || 'N/A'}</p>
            <p class="mt-4">El cliente será desactivado pero no eliminado del sistema.</p>
          </div>
        `,
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#ef4444",
        cancelButtonColor: "#6b7280",
        confirmButtonText: "Sí, desactivar",
        cancelButtonText: "Cancelar",
      });

      if (!result.isConfirmed) return;

      setProcesandoCliente(true);

      await api.delete(`/clientes/${cliente.id_cliente}`);

      // Actualizar estado local
      setClientes(prev =>
        prev.map(c =>
          c.id_cliente === cliente.id_cliente
            ? { ...c, activo: false }
            : c
        )
      );

      await Swal.fire({
        icon: "success",
        title: "Cliente desactivado",
        text: `${cliente.nombre} ${cliente.apellidos} ha sido desactivado exitosamente`,
        timer: 2000,
        showConfirmButton: false,
      });
    } catch (error: any) {
      console.error("❌ ERROR al desactivar cliente:", error);

      await Swal.fire({
        icon: "error",
        title: "Error",
        text: error.response?.data?.message || "Error al desactivar el cliente",
      });
    } finally {
      setProcesandoCliente(false);
    }
  };

  // Filtrar clientes por búsqueda y estado
  const clientesFiltrados = clientes.filter((cliente) => {
    const searchLower = searchTerm.toLowerCase();
    const coincideBusqueda = (
      cliente.nombre?.toLowerCase().includes(searchLower) ||
      cliente.apellidos?.toLowerCase().includes(searchLower) ||
      cliente.email?.toLowerCase().includes(searchLower) ||
      cliente.rfc?.toLowerCase().includes(searchLower)
    );

    const coincideEstado =
      filtroEstado === 'todos' ||
      (filtroEstado === 'activos' && cliente.activo) ||
      (filtroEstado === 'inactivos' && !cliente.activo);

    return coincideBusqueda && coincideEstado;
  });

  const clientesActivos = clientes.filter(c => c.activo).length;
  const clientesInactivos = clientes.filter(c => !c.activo).length;
  const clientesSincronizados = clientes.filter(c => c.factura_com_synced).length;

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 dark:text-dark-text">Clientes</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted">
            Gestión completa de clientes del sistema
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={cargarClientes}
            disabled={loading}
            className="inline-flex items-center px-3 sm:px-4 py-2 min-h-[44px] sm:min-h-0 border border-gray-300 dark:border-dark-border text-xs sm:text-sm font-medium rounded-md text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
            title="Actualizar lista"
          >
            <svg className="w-5 h-5 sm:w-4 sm:h-4 sm:mr-2 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span className="hidden sm:inline">Actualizar</span>
          </button>
        </div>
      </div>

      {/* Estadísticas */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="bg-white dark:bg-dark-elevated overflow-hidden shadow dark:shadow-black/30 rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <svg className="h-6 w-6 text-gray-400 dark:text-dark-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 dark:text-dark-muted truncate">Total Clientes</dt>
                  <dd className="text-lg font-medium text-gray-900 dark:text-dark-text">{clientes.length}</dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-dark-elevated overflow-hidden shadow dark:shadow-black/30 rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <svg className="h-6 w-6 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 dark:text-dark-muted truncate">Clientes Activos</dt>
                  <dd className="text-lg font-medium text-green-600">{clientesActivos}</dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-dark-elevated overflow-hidden shadow dark:shadow-black/30 rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <svg className="h-6 w-6 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                </svg>
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 dark:text-dark-muted truncate">Clientes Inactivos</dt>
                  <dd className="text-lg font-medium text-red-600">{clientesInactivos}</dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-dark-elevated overflow-hidden shadow dark:shadow-black/30 rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <svg className="h-6 w-6 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 dark:text-dark-muted truncate">Sincronizados</dt>
                  <dd className="text-lg font-medium text-blue-600">{clientesSincronizados}</dd>
                </dl>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filtros y búsqueda */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="block w-full pl-10 pr-3 py-2 border border-gray-300 dark:border-dark-border rounded-md leading-5 bg-white dark:bg-dark-input placeholder-gray-500 dark:placeholder-dark-muted focus:outline-none focus:placeholder-gray-400 focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:text-dark-text"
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

        <div className="flex gap-2">
          <button
            onClick={() => setFiltroEstado('todos')}
            className={`px-3 sm:px-4 py-2 min-h-[44px] sm:min-h-0 text-xs sm:text-sm font-medium rounded-md ${
              filtroEstado === 'todos'
                ? 'bg-indigo-100 text-indigo-700'
                : 'bg-white dark:bg-dark-elevated text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover'
            } border border-gray-300 dark:border-dark-border`}
          >
            Todos
          </button>
          <button
            onClick={() => setFiltroEstado('activos')}
            className={`px-3 sm:px-4 py-2 min-h-[44px] sm:min-h-0 text-xs sm:text-sm font-medium rounded-md ${
              filtroEstado === 'activos'
                ? 'bg-green-100 text-green-700'
                : 'bg-white dark:bg-dark-elevated text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover'
            } border border-gray-300 dark:border-dark-border`}
          >
            Activos
          </button>
          <button
            onClick={() => setFiltroEstado('inactivos')}
            className={`px-3 sm:px-4 py-2 min-h-[44px] sm:min-h-0 text-xs sm:text-sm font-medium rounded-md ${
              filtroEstado === 'inactivos'
                ? 'bg-red-100 text-red-700'
                : 'bg-white dark:bg-dark-elevated text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover'
            } border border-gray-300 dark:border-dark-border`}
          >
            Inactivos
          </button>
        </div>
      </div>

      {/* Tabla de clientes */}
      <div className="bg-white dark:bg-dark-elevated shadow dark:shadow-black/30 overflow-hidden sm:rounded-lg">
        {loading ? (
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
            <p className="mt-4 text-sm text-gray-500 dark:text-dark-muted">Cargando clientes...</p>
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
              {searchTerm || filtroEstado !== 'todos' ? "No se encontraron resultados" : "No hay clientes"}
            </h3>
            <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted">
              {searchTerm || filtroEstado !== 'todos'
                ? "Intenta con otro término de búsqueda o filtro"
                : "Los clientes aparecerán aquí cuando se agreguen desde el módulo de ventas"}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-dark-border table-fixed">
              <thead className="bg-gray-50 dark:bg-dark-surface">
                <tr>
                  <th scope="col" className="w-[22%] px-3 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                    Cliente
                  </th>
                  <th scope="col" className="w-[20%] px-3 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                    Contacto
                  </th>
                  <th scope="col" className="w-[12%] px-3 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                    RFC
                  </th>
                  <th scope="col" className="w-[14%] px-3 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                    Ubicación
                  </th>
                  <th scope="col" className="w-[8%] px-3 py-3 text-center text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                    Estado
                  </th>
                  <th scope="col" className="w-[8%] px-3 py-3 text-center text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                    Factura
                  </th>
                  <th scope="col" className="w-[16%] px-3 py-3 text-right text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-dark-elevated divide-y divide-gray-200 dark:divide-dark-border">
                {clientesFiltrados.map((cliente) => {

                  return (
                  <tr key={cliente.id_cliente} className="hover:bg-gray-50 dark:hover:bg-dark-hover">
                    <td className="px-3 py-3">
                      <div className="flex items-center">
                        <div className={`flex-shrink-0 h-8 w-8 rounded-full flex items-center justify-center ${
                          cliente.activo ? 'bg-green-100' : 'bg-gray-200'
                        }`}>
                          <span className={`font-medium text-xs ${
                            cliente.activo ? 'text-green-600' : 'text-gray-600'
                          }`}>
                            {cliente.nombre?.charAt(0)}{cliente.apellidos?.charAt(0)}
                          </span>
                        </div>
                        <div className="ml-2 min-w-0">
                          <div className="text-sm font-medium text-gray-900 dark:text-dark-text truncate">
                            {cliente.nombre} {cliente.apellidos}
                          </div>
                          <div className="text-xs text-gray-400 dark:text-dark-muted">ID: {cliente.id_cliente}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="text-sm text-gray-900 dark:text-dark-text truncate">{cliente.email || "N/A"}</div>
                      <div className="text-xs text-gray-400 dark:text-dark-muted">{cliente.telefono || "N/A"}</div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="text-xs font-mono text-gray-700 dark:text-dark-subtle">{cliente.rfc || "N/A"}</div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="text-sm text-gray-900 dark:text-dark-text truncate">{cliente.ciudad || "N/A"}</div>
                      <div className="text-xs text-gray-400 dark:text-dark-muted">{cliente.estado || ""}</div>
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                        cliente.activo
                          ? 'bg-green-100 text-green-800'
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {cliente.activo ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center">
                      {cliente.factura_com_synced ? (
                        <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-blue-100 text-blue-800" title={`UID: ${cliente.factura_com_uid || 'N/A'}`}>
                          Sync
                        </span>
                      ) : (
                        <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-gray-100 text-gray-800">
                          Local
                        </span>
                      )}
                    </td>
                    <td className="px-2 sm:px-3 py-3 text-right">
                      <div className="flex flex-wrap gap-1 sm:gap-2 justify-end">
                        {(cliente.id_cliente !== 0 &&
                          cliente.rfc !== 'XAXX010101000' &&
                          !`${cliente.nombre} ${cliente.apellidos}`.toLowerCase().includes('público general')) && (
                            <button
                              onClick={() => handleEditarCliente(cliente)}
                              className="inline-flex items-center px-2 sm:px-3 py-1.5 sm:py-2 min-h-[44px] sm:min-h-0 border border-gray-300 dark:border-dark-border text-xs font-medium rounded-md text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                              title="Editar cliente"
                            >
                              <svg className="h-4 w-4 sm:h-3.5 sm:w-3.5 sm:mr-1 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                                />
                              </svg>
                              <span className="hidden sm:inline">Editar</span>
                            </button>
                        )}

                        {isAdmin && (
                          <>
                            {cliente.activo ? (
                              <button
                                onClick={() => handleDesactivarCliente(cliente)}
                                disabled={procesandoCliente}
                                className="inline-flex items-center px-2 sm:px-3 py-1.5 sm:py-2 min-h-[44px] sm:min-h-0 border border-transparent text-xs font-medium rounded-md text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 disabled:cursor-not-allowed"
                                title="Desactivar cliente"
                              >
                                <svg className="h-4 w-4 sm:h-3.5 sm:w-3.5 sm:mr-1 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 715.636 5.636m12.728 12.728L5.636 5.636"
                                  />
                                </svg>
                                <span className="hidden sm:inline">Desactivar</span>
                              </button>
                            ) : (
                              <button
                                onClick={() => handleReactivarCliente(cliente)}
                                disabled={procesandoCliente}
                                className="inline-flex items-center px-2 sm:px-3 py-1.5 sm:py-2 min-h-[44px] sm:min-h-0 border border-transparent text-xs font-medium rounded-md text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50 disabled:cursor-not-allowed"
                                title="Reactivar cliente"
                              >
                                <svg className="h-4 w-4 sm:h-3.5 sm:w-3.5 sm:mr-1 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                                  />
                                </svg>
                                <span className="hidden sm:inline">Reactivar</span>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })}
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
            {clientesFiltrados.length !== 1 ? "s" : ""}
            {(searchTerm || filtroEstado !== 'todos') && ` de ${clientes.length} total${clientes.length !== 1 ? "es" : ""}`}
          </div>
        </div>
      )}

      {/* Modal de Editar Cliente */}
      <ModalEditarCliente
        isOpen={showModalEditar}
        onClose={handleCloseModal}
        onSave={handleSaveCliente}
        clienteEditando={clienteEditando}
        clienteForm={clienteForm}
        clienteFormErrors={clienteFormErrors}
        onFormChange={handleClienteFormChange}
        creatingCliente={creatingCliente}
        esEmpresaCliente={esEmpresaCliente}
        onEsEmpresaChange={setEsEmpresaCliente}
      />
    </div>
  );
}

export default Clientes;
