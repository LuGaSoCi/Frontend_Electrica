import { useState, useEffect } from "react";
import { useAuth } from "../hooks/useAuth";
import {
  getCompras,
  getProveedores,
  updateCompra,
  deleteCompra,
  updateEstadoCompra,
  updateTipoCompra,
  Compra,
  Proveedor,
} from "../services/comprasService";
import { getProductos, Producto } from "../services/productosService";
import { getSucursales } from "../services/sucursalesService";
import CompraModal from "../components/compra/CompraModal";
import api from "@/config/api";
import { showSuccess, showError, showWarning, showConfirm, showInfo } from '../utils/sweetAlert';
import { useNotificaciones } from "../contexts/NotificacionesContext";
import { generarPDFCompra } from "../utils/comprasPdfGenerator";

export default function Purchases() {
  const { isAdmin, user } = useAuth();
  const { actualizarNotificaciones } = useNotificaciones();
  const [compras, setCompras] = useState<Compra[]>([]);
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [sucursales, setSucursales] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedPurchase, setSelectedPurchase] = useState<Compra | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [showTicketModal, setShowTicketModal] = useState<boolean>(false);
  const [selectedTicket, setSelectedTicket] = useState<Compra | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loadingPdf, setLoadingPdf] = useState<boolean>(false);

  const getSucursalName = (id_sucursal: number | null) => {
    if (!id_sucursal) return "Sin sucursal";
    const sucursal = sucursales.find((s) => s.id_sucursal === id_sucursal);
    return sucursal ? sucursal.nombre : "Sucursal no encontrada";
  };

  const handleVerTicket = (compra: Compra) => {
    setSelectedTicket(compra);
    setShowTicketModal(true);

    // Generar PDF y crear URL
    setLoadingPdf(true);
    try {
      const blob = generarPDFCompra({
        compra,
        sucursalNombre: getSucursalName(compra.id_sucursal)
      });
      const url = URL.createObjectURL(blob);
      setPdfUrl((prevUrl) => {
        if (prevUrl) URL.revokeObjectURL(prevUrl);
        return url;
      });
    } catch (err) {
      console.error('Error al generar PDF:', err);
    } finally {
      setLoadingPdf(false);
    }
  };

  const closeTicketModal = () => {
    setShowTicketModal(false);
    setSelectedTicket(null);
    if (pdfUrl) {
      URL.revokeObjectURL(pdfUrl);
      setPdfUrl(null);
    }
  };

const handleEstadoChange = async (compraId: number, nuevoEstado: string) => {
  if (
    await showConfirm(
      `¿Estás seguro de cambiar el estado a "${getStatusText(nuevoEstado)}"?`
    )
  ) {
    try {
      setLoading(true);

      await updateEstadoCompra(compraId, nuevoEstado as Compra["estado"]);

      // APLICAR FILTRO AL RECARGAR
      let comprasUrl = "/compras";
      if (!isAdmin && user?.sucursal) {
        comprasUrl = `/compras?sucursal=${user.sucursal}`;
      }

      const comprasResponse = await api.get(comprasUrl);
      setCompras(comprasResponse.data);

      // Actualizar notificaciones después de cambiar el estado
      await actualizarNotificaciones();

      await showSuccess(
        `Estado actualizado a "${getStatusText(nuevoEstado)}" correctamente`
      );
    } catch (err: any) {
      console.error("Error al actualizar el estado:", err);
      setError(err.message || "Error al actualizar el estado de la compra");
    } finally {
      setLoading(false);
    }
  }
};

const handleTipoCompraChange = async (
  compraId: number,
  nuevoTipo: string
) => {
  if (
    await showConfirm(
      `¿Estás seguro de cambiar el tipo de compra a "${
        nuevoTipo === "credito" ? "Crédito" : "Pagada"
      }"?`
    )
  ) {
    try {
      setLoading(true);

      await updateTipoCompra(compraId, nuevoTipo);

      // APLICAR FILTRO AL RECARGAR
      let comprasUrl = "/compras";
      if (!isAdmin && user?.sucursal) {
        comprasUrl = `/compras?sucursal=${user.sucursal}`;
      }

      const comprasResponse = await api.get(comprasUrl);
      setCompras(comprasResponse.data);

      await showSuccess(
        `Tipo de compra actualizado a "${
          nuevoTipo === "credito" ? "Crédito" : "Pagada"
        }" correctamente`
      );
    } catch (err: any) {
      console.error("Error al actualizar tipo de compra:", err);
      setError(err.message || "Error al actualizar el tipo de compra");
    } finally {
      setLoading(false);
    }
  }
};

  const getTipoCompraColor = (tipo: string) => {
    switch (tipo) {
      case "pagada":
        return "bg-green-100 text-green-800";
      case "credito":
        return "bg-yellow-100 text-yellow-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const getTipoCompraText = (tipo: string) => {
    switch (tipo) {
      case "pagada":
        return "Pagada";
      case "credito":
        return "Crédito";
      default:
        return tipo;
    }
  };

useEffect(() => {
  const loadInitialData = async () => {
    try {
      setLoading(true);

      setSearchTerm("");
      setStatusFilter("all");

      // MISMO FILTRO QUE ORDERS Y VENTAS: Usar el filtro del backend si no es admin
      let comprasUrl = "/compras";
      if (!isAdmin && user?.sucursal) {
        comprasUrl = `/compras?sucursal=${user.sucursal}`;
      }



      const [comprasData, proveedoresData, productosData, sucursalesData] =
        await Promise.all([
          api.get(comprasUrl),
          getProveedores(),
          getProductos(),
          getSucursales(),
        ]);

      setCompras(comprasData.data);
      setProveedores(proveedoresData);
      // Filtrar solo productos activos (activo puede ser boolean o tinyint 1/0)
      setProductos(productosData.filter((p: any) => p.activo === true || p.activo === 1));
      setSucursales(sucursalesData);

      setError(null);
    } catch (err) {
      console.error("Error cargando datos iniciales:", err);
      setError(
        "Error al cargar los datos iniciales. Por favor, recarga la página."
      );
    } finally {
      setLoading(false);
    }
  };

  loadInitialData();
}, [isAdmin, user?.sucursal]); 


  const handleEdit = async (compraId: number) => {
    try {
      setLoading(true);
      const compraResponse = await getCompras();
      const compra = compraResponse.find((c) => c.id_compra === compraId);

      if (compra) {
        setSelectedPurchase(compra);
        setIsModalOpen(true);
      } else {
        setError("No se encontró la compra seleccionada");
      }
    } catch (err: any) {
      console.error("Error al obtener la compra:", err);
      setError(err.message || "Error al obtener los datos de la compra");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (compraId: number) => {
    if (await showConfirm("¿Estás seguro de que quieres eliminar esta compra?")) {
      try {
        setLoading(true);
        await deleteCompra(compraId);

        setCompras(compras.filter((c) => c.id_compra !== compraId));

        // Actualizar notificaciones inmediatamente después de eliminar
        await actualizarNotificaciones();

        setLoading(false);
      } catch (err: any) {
        console.error("Error al eliminar la compra:", err);
        setError(err.message || "Error al eliminar la compra");
        setLoading(false);
      }
    }
  };

const handleModalSuccess = async () => {
  try {
    setSearchTerm("");
    setStatusFilter("all");

    // APLICAR EL MISMO FILTRO AL RECARGAR
    let comprasUrl = "/compras";
    if (!isAdmin && user?.sucursal) {
      comprasUrl = `/compras?sucursal=${user.sucursal}`;
    }

    const comprasResponse = await api.get(comprasUrl);

    if (Array.isArray(comprasResponse.data)) {
      setCompras(comprasResponse.data);
    } else {
      console.error("Los datos recibidos no son un array:", comprasResponse.data);
      setError("Formato de datos incorrecto al recargar compras");
    }

    // Actualizar notificaciones después de crear una compra
    await actualizarNotificaciones();
  } catch (error) {
    console.error("Error al recargar compras:", error);
    setError("Se guardó la compra pero hubo un error al actualizar la lista");
  }
};
  const handleModalError = (errorMessage: string) => {
    setError(errorMessage);
  };

  const handleUpdateProveedores = (newProveedores: Proveedor[]) => {
    setProveedores(newProveedores);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setSelectedPurchase(null);
  };

  const filteredCompras = compras.filter((compra) => {
    // Mostrar todas las compras (crédito y pagada)
    let matchesProveedorNombre = false;
    let matchesNumeroSeguimiento = false;
    let matchesNumeroFactura = false;

    if (compra.proveedor && compra.proveedor.nombre) {
      matchesProveedorNombre = compra.proveedor.nombre
        .toLowerCase()
        .includes(searchTerm.toLowerCase());
    }

    if (compra.numeroSeguimiento) {
      matchesNumeroSeguimiento = compra.numeroSeguimiento
        .toLowerCase()
        .includes(searchTerm.toLowerCase());
    }

    if (compra.numeroFactura) {
      matchesNumeroFactura = compra.numeroFactura
        .toLowerCase()
        .includes(searchTerm.toLowerCase());
    }

    const matchesSearch =
      matchesProveedorNombre ||
      matchesNumeroSeguimiento ||
      matchesNumeroFactura;
    const matchesStatus =
      statusFilter === "all" || compra.estado === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case "pendiente":
        return "bg-gray-100 text-gray-800";
      case "pedido":
        return "bg-blue-100 text-blue-800";
      case "en_transito":
        return "bg-yellow-100 text-yellow-800";
      case "surtido":
        return "bg-green-100 text-green-800";
      case "cancelado":
        return "bg-red-100 text-red-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case "pendiente":
        return "Pendiente";
      case "pedido":
        return "Pedido";
      case "en_transito":
        return "En Tránsito";
      case "surtido":
        return "Surtido";
      case "cancelado":
        return "Cancelado";
      default:
        return status;
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  const renderMobileCards = () => (
    <div className="grid grid-cols-1 gap-3 sm:gap-4 sm:hidden">
      {filteredCompras.map((compra) => (
        <div key={compra.id_compra} className="bg-white dark:bg-dark-elevated rounded-lg shadow dark:shadow-black/30 p-3">
          <div className="flex justify-between items-start mb-3">
            <div className="flex-1 min-w-0">
              <h3 className="text-base font-medium text-gray-900 dark:text-dark-text truncate">
                {compra.proveedor?.nombre}
              </h3>
              <p className="text-xs text-gray-500 dark:text-dark-muted mt-1">
                {new Date(compra.fecha || "").toLocaleDateString('es-MX', {  })}
              </p>
            </div>
            <div className="ml-2 flex flex-col gap-1 flex-shrink-0">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(
                  compra.estado
                )}`}
              >
                {getStatusText(compra.estado)}
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getTipoCompraColor(
                  compra.tipoCompra || "credito"
                )}`}
              >
                {getTipoCompraText(compra.tipoCompra || "credito")}
              </span>
            </div>
          </div>
          <div className="space-y-2 mb-3">
            <div>
              <span className="text-gray-500 dark:text-dark-muted text-xs font-medium">Sucursal:</span>
              <p className="text-xs font-medium">
                {getSucursalName(compra.id_sucursal)}
              </p>
            </div>
            <div>
              <span className="text-gray-500 dark:text-dark-muted text-xs font-medium block mb-1">Productos:</span>
              <div className="space-y-1">
                {compra.detallesCompra && compra.detallesCompra.length > 0 ? (
                  compra.detallesCompra.map((detalle, idx) => {
                    const nombreItem = detalle.producto?.nombre || detalle.nombreItem || 'Producto no encontrado';

                    return (
                      <div key={idx} className="flex items-center justify-between text-xs p-1.5 rounded bg-gray-50 dark:bg-dark-surface">
                        <span className="font-medium truncate text-gray-900 dark:text-dark-text">
                          {nombreItem}
                        </span>
                        <span className="text-gray-500 dark:text-dark-muted ml-2 flex-shrink-0">
                          x{detalle.cantidad}
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <span className="text-gray-400 italic text-xs">Sin productos</span>
                )}
              </div>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500 dark:text-dark-muted text-xs">Total:</span>
              <span className="font-medium text-xs">
                ${parseFloat(compra.total).toFixed(2)}
              </span>
            </div>
            {compra.numeroFactura && (
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-dark-muted text-xs">Factura:</span>
                <span className="text-xs truncate ml-2">{compra.numeroFactura}</span>
              </div>
            )}
          </div>

          {/* Controles de estado para móvil */}
          {isAdmin && (
            <div className="pt-3 border-t space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-700 dark:text-dark-subtle">Estado:</span>
                <select
                  value={compra.estado}
                  onChange={(e) => handleEstadoChange(compra.id_compra!, e.target.value)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-full border focus:ring-2 focus:ring-primary-500 ${getStatusColor(
                    compra.estado
                  )}`}
                >
                  <option value="pedido">Pedido</option>
                  <option value="surtido">Surtido</option>
                  <option value="cancelado">Cancelado</option>
                </select>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-700 dark:text-dark-subtle">Tipo:</span>
                <select
                  value={compra.tipoCompra || "credito"}
                  onChange={(e) => handleTipoCompraChange(compra.id_compra!, e.target.value)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-full border focus:ring-2 focus:ring-primary-500 ${getTipoCompraColor(
                    compra.tipoCompra || "credito"
                  )}`}
                >
                  <option value="credito">Crédito</option>
                  <option value="pagada">Pagada</option>
                </select>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2 pt-3 border-t">
            <button
              onClick={() => handleVerTicket(compra)}
              className="w-full inline-flex items-center justify-center min-h-[44px] px-2 sm:px-3 py-2 border border-blue-300 text-xs font-medium rounded-md text-blue-700 bg-white dark:bg-dark-elevated hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              title="Ver ticket"
            >
              <svg
                className="w-3 h-3 mr-1"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                />
              </svg>
              Ver Factura
            </button>
            <div className="flex gap-2">
              <button
                onClick={() => handleEdit(compra.id_compra!)}
                className="flex-1 inline-flex items-center justify-center min-h-[44px] px-2 sm:px-3 py-2 border border-gray-300 dark:border-dark-border text-xs font-medium rounded-md text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                title="Editar compra"
              >
                Editar
              </button>
              {isAdmin && (
                <button
                  onClick={() => handleDelete(compra.id_compra!)}
                  className="flex-1 inline-flex items-center justify-center min-h-[44px] px-2 sm:px-3 py-2 border border-red-300 dark:border-red-700 text-xs font-medium rounded-md text-red-700 bg-white dark:bg-dark-elevated hover:bg-red-50 dark:hover:bg-red-900/20 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                  title="Eliminar compra"
                >
                  Eliminar
                </button>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="space-y-4 sm:space-y-6 p-3 sm:p-4 md:p-6">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-gray-900 dark:text-dark-text">Compras</h1>
          <p className="mt-1 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
            Gestión de órdenes de compra y seguimiento de entregas
          </p>
        </div>
        <button
          onClick={() => {
            setSelectedPurchase(null);
            setIsModalOpen(true);
          }}
          className="inline-flex items-center justify-center px-3 sm:px-4 py-2 border border-transparent text-xs sm:text-sm font-medium rounded-md shadow-sm text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 w-full sm:w-auto"
        >
          <span className="hidden sm:inline">Nueva Orden de Compra</span>
          <span className="sm:hidden">+ Orden</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
        <div className="relative flex-1">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="block w-full pl-9 sm:pl-10 pr-3 py-2 border border-gray-300 dark:border-dark-border rounded-md leading-5 bg-white dark:bg-dark-input placeholder-gray-500 dark:placeholder-dark-muted focus:outline-none focus:placeholder-gray-400 focus:ring-1 focus:ring-primary-500 focus:border-primary-500 text-xs sm:text-sm dark:text-dark-text"
            placeholder="Buscar proveedor, factura..."
          />
          <div className="absolute inset-y-0 left-0 pl-2 sm:pl-3 flex items-center pointer-events-none">
            <svg
              className="h-4 w-4 sm:h-5 sm:w-5 text-gray-400 dark:text-dark-muted"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z"
                clipRule="evenodd"
              />
            </svg>
          </div>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="block w-full sm:w-48 pl-3 pr-8 sm:pr-10 py-2 text-xs sm:text-sm border-gray-300 dark:border-dark-border focus:outline-none focus:ring-primary-500 focus:border-primary-500 rounded-md bg-white dark:bg-dark-input dark:text-dark-text"
        >
          <option value="all">Todos los estados</option>
          <option value="pendiente">Pendiente</option>
          <option value="pedido">Pedido</option>
          <option value="en_transito">En Tránsito</option>
          <option value="surtido">Surtido</option>
          <option value="cancelado">Cancelados</option>
        </select>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border-l-4 border-red-400 dark:border-red-700 p-4">
          <div className="flex">
            <div className="flex-shrink-0">
              <svg
                className="h-5 w-5 text-red-400 dark:text-red-500"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                  clipRule="evenodd"
                />
              </svg>
            </div>
            <div className="ml-3">
              <p className="text-sm text-red-700 dark:text-red-400">{error}</p>
            </div>
          </div>
        </div>
      )}

      {renderMobileCards()}

      <div className="hidden sm:block">
        <div className="overflow-x-auto">
          <div className="inline-block min-w-full align-middle">
            <div className="overflow-hidden shadow ring-1 ring-black ring-opacity-5 rounded-lg">
              <table className="min-w-full divide-y divide-gray-300 dark:divide-dark-border">
                <thead className="bg-gray-50 dark:bg-dark-surface">
                  <tr>
                    <th
                      scope="col"
                      className="py-2 sm:py-3.5 pl-3 sm:pl-4 pr-2 sm:pr-3 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text"
                    >
                      Proveedor
                    </th>
                    <th
                      scope="col"
                      className="px-2 sm:px-3 py-2 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text hidden md:table-cell"
                    >
                      Sucursal
                    </th>
                    <th
                      scope="col"
                      className="px-2 sm:px-3 py-2 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text"
                    >
                      Productos
                    </th>
                    <th
                      scope="col"
                      className="px-2 sm:px-3 py-2 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text"
                    >
                      Costo
                    </th>
                    <th
                      scope="col"
                      className="px-2 sm:px-3 py-2 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text"
                    >
                      Tipo
                    </th>
                    <th
                      scope="col"
                      className="px-2 sm:px-3 py-2 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text hidden lg:table-cell"
                    >
                      Factura
                    </th>
                    <th
                      scope="col"
                      className="px-2 sm:px-3 py-2 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text hidden lg:table-cell"
                    >
                      Fecha
                    </th>
                    <th
                      scope="col"
                      className="px-2 sm:px-3 py-2 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text hidden xl:table-cell"
                    >
                      F. Surtido/Cancel.
                    </th>
                    <th
                      scope="col"
                      className="px-2 sm:px-3 py-2 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text"
                    >
                      Estado
                    </th>
                    <th
                      scope="col"
                      className="px-2 sm:px-3 py-2 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text"
                    >
                      Acciones
                    </th>
                    <th
                      scope="col"
                      className="relative py-2 sm:py-3.5 pl-2 sm:pl-3 pr-3 sm:pr-4"
                    >
                      <span className="sr-only">Administrar</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-dark-border bg-white dark:bg-dark-elevated">
                  {filteredCompras.map((compra) => (
                    <tr key={compra.id_compra} className="hover:bg-blue-50 dark:hover:bg-dark-hover transition-colors duration-150">
                      <td className="whitespace-nowrap py-3 sm:py-4 pl-3 sm:pl-4 pr-2 sm:pr-3 text-xs sm:text-sm font-medium text-gray-900 dark:text-dark-text">
                        {compra.proveedor?.nombre}
                      </td>
                      <td className="whitespace-nowrap px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted hidden md:table-cell">
                        <div className="max-w-[150px] sm:max-w-xs truncate font-medium">
                          {getSucursalName(compra.id_sucursal)}
                        </div>
                      </td>
                      <td className="px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
                        <div className="max-w-[120px] sm:max-w-xs">
                          {compra.detallesCompra && compra.detallesCompra.length > 0 ? (
                            <div className="space-y-1">
                              {compra.detallesCompra.map((detalle, idx) => {
                                const nombreItem = detalle.producto?.nombre || detalle.nombreItem || 'Producto no encontrado';

                                return (
                                  <div key={idx} className="flex items-center justify-between text-xs dark:bg-transparent">
                                    <span className="font-medium truncate mr-2 text-gray-900 dark:text-dark-text">
                                      {nombreItem}
                                    </span>
                                    <span className="text-gray-500 dark:text-dark-muted whitespace-nowrap flex-shrink-0">
                                      x{detalle.cantidad}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-gray-400 italic">Sin productos</span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm font-medium text-gray-900 dark:text-dark-text">
                        ${parseFloat(compra.total).toFixed(2)}
                      </td>
                      <td className="whitespace-nowrap px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
                        {isAdmin ? (
                          <select
                            value={compra.tipoCompra || "credito"}
                            onChange={(e) =>
                              handleTipoCompraChange(
                                compra.id_compra!,
                                e.target.value
                              )
                            }
                            className={`px-2 py-0.5 text-xs leading-5 font-semibold rounded-full border-0 focus:ring-2 focus:ring-primary-500 ${getTipoCompraColor(
                              compra.tipoCompra || "credito"
                            )}`}
                          >
                            <option value="credito">Crédito</option>
                            <option value="pagada">Pagada</option>
                          </select>
                        ) : (
                          <span
                            className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getTipoCompraColor(
                              compra.tipoCompra || "credito"
                            )}`}
                          >
                            {getTipoCompraText(compra.tipoCompra || "credito")}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted hidden lg:table-cell">
                        {compra.numeroFactura || "-"}
                      </td>
                      <td className="whitespace-nowrap px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted hidden lg:table-cell">
                        {compra.fecha
                          ? new Date(compra.fecha).toLocaleDateString('es-MX', {  })
                          : "-"}
                      </td>
                      <td className="whitespace-nowrap px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted hidden xl:table-cell">
                        {compra.fechaSurtidoCancelacion
                          ? new Date(
                              compra.fechaSurtidoCancelacion
                            ).toLocaleDateString('es-MX', {  })
                          : "-"}
                      </td>
                      <td className="whitespace-nowrap px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
                        {isAdmin ? (
                          <select
                            value={compra.estado}
                            onChange={(e) =>
                              handleEstadoChange(
                                compra.id_compra!,
                                e.target.value
                              )
                            }
                            className={`px-2 py-0.5 text-xs leading-5 font-semibold rounded-full border-0 focus:ring-2 focus:ring-primary-500 ${getStatusColor(
                              compra.estado
                            )}`}
                          >
                            <option value="pedido">Pedido</option>
                            <option value="surtido">Surtido</option>
                            <option value="cancelado">Cancelado</option>
                          </select>
                        ) : (
                          <span
                            className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusColor(
                              compra.estado
                            )}`}
                          >
                            {getStatusText(compra.estado)}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
                        <button
                          onClick={() => handleVerTicket(compra)}
                          className="inline-flex items-center px-2 sm:px-3 py-1 sm:py-1.5 border border-blue-300 text-xs font-medium rounded-md text-blue-700 bg-white dark:bg-dark-elevated hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                        >
                          <svg
                            className="w-3 h-3 sm:w-4 sm:h-4 sm:mr-1"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                            />
                          </svg>
                          <span className="hidden sm:inline">Ver Factura</span>
                        </button>
                      </td>
                      <td className="relative whitespace-nowrap py-3 sm:py-4 pl-2 sm:pl-3 pr-3 sm:pr-4 text-right text-xs sm:text-sm font-medium">
                        <div className="flex flex-col sm:flex-row justify-end gap-1 sm:gap-2">
                          <button
                            onClick={() => handleEdit(compra.id_compra!)}
                            className="inline-flex items-center px-2 sm:px-3 py-1 sm:py-1.5 border border-gray-300 dark:border-dark-border text-xs font-medium rounded-md text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                          >
                            <span className="hidden md:inline">Editar</span>
                            <span className="md:hidden">Edit</span>
                          </button>
                          {isAdmin && (
                            <button
                              onClick={() => handleDelete(compra.id_compra!)}
                              className="inline-flex items-center px-2 sm:px-3 py-1 sm:py-1.5 border border-red-300 text-xs font-medium rounded-md text-red-700 bg-white dark:bg-dark-elevated hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                            >
                              <span className="hidden md:inline">Eliminar</span>
                              <span className="md:hidden">Elim</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {showTicketModal && selectedTicket && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40">
            <div className="bg-white dark:bg-dark-elevated rounded-xl shadow-xl dark:shadow-black/30 max-w-4xl w-full h-[80vh] flex flex-col">
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-dark-border">
                <div>
                  <h3 className="text-sm font-medium text-slate-900 dark:text-dark-text">
                    Orden de Compra #{selectedTicket.id_compra?.toString().padStart(6, "0")}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-dark-muted">
                    Proveedor: {selectedTicket.proveedor?.nombre || 'Sin nombre'}
                  </p>
                </div>
                <button
                  onClick={closeTicketModal}
                  className="text-slate-500 dark:text-dark-muted hover:text-slate-700 dark:hover:text-dark-subtle text-sm"
                >
                  Cerrar
                </button>
              </div>
              <div className="flex flex-col gap-2 px-6 py-3 border-b border-slate-200 dark:border-dark-border">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex gap-3">
                    <button
                      onClick={() => {
                        if (pdfUrl) {
                          const printWindow = window.open(pdfUrl, '_blank');
                          if (printWindow) {
                            printWindow.onload = () => {
                              printWindow.print();
                            };
                          }
                        }
                      }}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700 disabled:opacity-50"
                      disabled={!pdfUrl}
                    >
                      Imprimir
                    </button>
                    <button
                      onClick={() => {
                        if (selectedTicket && pdfUrl) {
                          const a = document.createElement('a');
                          a.href = pdfUrl;
                          const nombreArchivo = `Orden_Compra_${selectedTicket.id_compra?.toString().padStart(6, '0') || 'NA'}.pdf`;
                          a.download = nombreArchivo;
                          document.body.appendChild(a);
                          a.click();
                          document.body.removeChild(a);
                        }
                      }}
                      className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
                      disabled={!pdfUrl}
                    >
                      Descargar PDF
                    </button>
                  </div>
                </div>
              </div>
              <div className="flex-1 bg-slate-50 dark:bg-dark-surface">
                {pdfUrl ? (
                  <iframe
                    src={pdfUrl}
                    title="Vista previa Orden de Compra PDF"
                    className="w-full h-full border-0"
                  />
                ) : loadingPdf ? (
                  <div className="h-full flex items-center justify-center text-sm text-slate-500 dark:text-dark-muted">
                    Cargando vista previa del PDF...
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center text-sm text-slate-500 dark:text-dark-muted">
                    No se pudo cargar automáticamente el PDF.
                  </div>
                )}
              </div>
            </div>
        </div>
      )}

      <CompraModal
        isOpen={isModalOpen}
        onClose={closeModal}
        onSuccess={handleModalSuccess}
        onError={handleModalError}
        selectedPurchase={selectedPurchase}
        proveedores={proveedores}
        productos={productos}
        sucursales={sucursales}
        onUpdateProveedores={handleUpdateProveedores}
      />
    </div>
  );
}
