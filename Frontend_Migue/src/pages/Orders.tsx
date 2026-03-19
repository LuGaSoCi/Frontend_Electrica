import { useState, useEffect } from "react";
import api from "../config/api";
import { useAuth } from "../hooks/useAuth";
import { createVenta } from "../services/ventasService";
import PedidoModal from "../components/pedido/pedidoModal";
import { showSuccess, showError, showWarning, showConfirm } from '../utils/sweetAlert';


interface Producto {
  id_producto: number;
  nombre: string;
  descripcion: string;
  precio_venta: number;
  costo: number;
  id_unidad: number;
  id_categoria: number;
  activo: boolean;
  stock_minimo: number;
  stock_total?: number;
  categoria?: {
    id_categoria: number;
    nombre: string;
  };
  unidadMedida?: {
    id_unidad: number;
    nombre: string;
  };
  inventarios?: Array<any>;
}

interface Cliente {
  id_cliente: number;
  nombre: string;
  apellidos: string;
  email: string;
  telefono?: string;
  direccion?: string;
  activo: boolean;
  fechaCreacion?: Date;
  fechaActualizacion?: Date;
}

interface ClienteCreate {
  // Datos básicos (requeridos)
  nombre: string;
  apellidos: string;
  email: string;
  
  // Datos opcionales
  email2?: string;
  email3?: string;
  telefono?: string;
  direccion?: string;
  
  // Datos fiscales
  rfc?: string;
  razons?: string;
  usocfdi?: string;
  regimen?: string;
  numregidtrib?: string;
  
  // Dirección completa
  calle?: string;
  numero_exterior?: string;
  numero_interior?: string;
  colonia?: string;
  ciudad?: string;
  delegacion?: string;
  localidad?: string;
  estado?: string;
  codpos?: number;
  pais?: string;
}

interface Pedido {
  id_pedido: number;
  cliente: Cliente;
  id_cliente: number;
  detalles: {
    id_detalle?: number;
    id_producto: number;
    cantidad: number;
    precio_unitario: number;
    subtotal: number;
    producto?: Producto;
  }[];
  numero_seguimiento?: string;
  fecha: string;
  estado: "pendiente" | "en_transito" | "entregado" | "cancelado";
  total: number | string;
  anticipo?: number;
  total_pendiente?: number;
  id_sucursal?: number;
}

const formatTotal = (value: any): string => {
  if (typeof value === "number") {
    return value.toFixed(2);
  }

  if (typeof value === "string") {
    const numberValue = parseFloat(value);
    if (!isNaN(numberValue)) {
      return numberValue.toFixed(2);
    }
  }

  return "0.00";
};

export default function Orders() {
  const { isAdmin, userBranchId, user } = useAuth();

  const [orders, setOrders] = useState<Pedido[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedOrder, setSelectedOrder] = useState<Pedido | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  

useEffect(() => {
  const fetchInitialData = async () => {
    try {
      setLoading(true);

      // Usar el filtro del backend si no es admin
      let pedidosUrl = "/pedidos";
      if (!isAdmin && userBranchId) {
        pedidosUrl = `/pedidos?sucursal=${userBranchId}`;
      }

      const pedidosResponse = await api.get(pedidosUrl);

      // DEBUG: Ver estructura de los pedidos con más detalle


      if (pedidosResponse.data.length > 0) {


        // Verificar si hay clientes undefined o null
        const pedidosConClienteUndefined = pedidosResponse.data.filter((p: any) => !p.cliente);
        if (pedidosConClienteUndefined.length > 0) {
          console.warn('Pedidos sin cliente encontrados:', pedidosConClienteUndefined.length);
        }
      }


      // ✅ FILTRAR pedidos válidos antes de procesarlos
      const pedidosValidos = pedidosResponse.data.filter((pedido: any) => {
        if (!pedido) {
          console.warn("Pedido nulo encontrado");
          return false;
        }
        if (!pedido.id_pedido) {
          console.warn("Pedido sin ID encontrado:", pedido);
          return false;
        }
        // Permitir pedidos sin cliente, pero loggearlo
        if (!pedido.cliente) {
          console.warn("Pedido sin cliente:", pedido.id_pedido);
          // Asignar un cliente por defecto
          pedido.cliente = {
            id_cliente: 0,
            nombre: "Cliente",
            apellidos: "No Especificado",
            email: "",
            activo: true
          };
        }
        return true;
      });

      const pedidosConTotalNumerico = pedidosValidos.map((pedido: any) => ({
        ...pedido,
        total: typeof pedido.total === "string" ? parseFloat(pedido.total) : pedido.total,
        // ✅ Asegurar que detalles siempre sea un array
        detalles: Array.isArray(pedido.detalles) ? pedido.detalles : []
      }));

      setOrders(pedidosConTotalNumerico);

      // Obtener clientes y productos con validación
      try {
        const clientesResponse = await api.get("/clientes");
        const clientesValidos = clientesResponse.data.filter((cliente: any) => {
          if (!cliente || typeof cliente !== 'object') {
            console.warn("Cliente inválido encontrado:", cliente);
            return false;
          }
          return true;
        });
        setClientes(clientesValidos);
      } catch (clientesError) {
        console.error("Error cargando clientes:", clientesError);
        setClientes([]);
      }

      try {
        const productosResponse = await api.get("/productos");
        const productosValidos = productosResponse.data.filter((producto: any) => {
          if (!producto || typeof producto !== 'object') {
            console.warn("Producto inválido encontrado:", producto);
            return false;
          }
          return true;
        });
        setProductos(productosValidos);
      } catch (productosError) {
        console.error("Error cargando productos:", productosError);
        setProductos([]);
      }

      setError(null);
    } catch (err) {
      console.error('Error al cargar datos:', err);
      setError("Error al cargar los datos iniciales. Por favor, intenta recargar la página.");
    } finally {
      setLoading(false);
    }
  };

  fetchInitialData();
}, [isAdmin, userBranchId]);

const fetchPedidos = async () => {
  try {
    setLoading(true);

    let pedidosUrl = "/pedidos";
    if (!isAdmin && userBranchId) {
      pedidosUrl = `/pedidos?sucursal=${userBranchId}`;
    }

    const response = await api.get(pedidosUrl);

    // ✅ Aplicar la misma validación que en fetchInitialData
    const pedidosValidos = response.data.filter((pedido: any) => {
      if (!pedido || !pedido.id_pedido) return false;
      
      if (!pedido.cliente) {
        pedido.cliente = {
          id_cliente: 0,
          nombre: "Cliente",
          apellidos: "No Especificado",
          email: "",
          activo: true
        };
      }
      
      return true;
    });


    const pedidosConTotalNumerico = pedidosValidos.map((pedido: any) => ({
      ...pedido,
      total: typeof pedido.total === "string" ? parseFloat(pedido.total) : pedido.total,
      detalles: Array.isArray(pedido.detalles) ? pedido.detalles : []
    }));

    setOrders(pedidosConTotalNumerico);
    setError(null);
  } catch (err) {
    console.error('Error al recargar pedidos:', err);
    setError("Error al cargar los pedidos");
  } finally {
    setLoading(false);
  }
};

  const handleModalSuccess = async () => {
    await fetchPedidos();
  };

  const handleModalError = (errorMessage: string) => {
    setError(errorMessage);
  };

  const handleUpdateClientes = (nuevosClientes: Cliente[]) => {
    setClientes(nuevosClientes);
  };

  const handleMarkAsPaid = async (order: Pedido) => {
    // ✅ Validar order y cliente antes de continuar
    if (!order || !order.cliente) {
      await showError("Información del pedido o cliente no válida");
      return;
    }

    if (
      await showConfirm(
        "¿Estás seguro de que deseas marcar este crédito como cobrado? Se registrará automáticamente como una venta."
      )
    ) {
      try {
        setLoading(true);

        const orderDetails =
          order.detalles && order.detalles.length > 0
            ? order
            : await api
              .get(`/pedidos/${order.id_pedido}`)
              .then((res) => res.data);

        const updateData = {
          ...orderDetails,
          estado: "entregado",
        };

        await api.put(`/pedidos/${order.id_pedido}`, updateData);

        // ✅ Mejorar validación del cliente
        let clienteInfo: Cliente | undefined;

        if (typeof order.cliente === "string") {
          clienteInfo = clientes.find((c) => formatClientName(c) === String(order.cliente));
        } else if (order.cliente && typeof order.cliente === "object") {
          clienteInfo = order.cliente;
        }

        if (!clienteInfo || !clienteInfo.id_cliente) {
          throw new Error(
            "No se pudo identificar al cliente para crear la venta."
          );
        }

        const ventaData = {
          id_cliente: clienteInfo.id_cliente,
          fecha: new Date().toISOString().split("T")[0],
          estado: "completada" as "completada",
          detalles: orderDetails.detalles.map((detalle: any) => ({
            id_producto: detalle.id_producto,
            cantidad: detalle.cantidad,
            precio_unitario: detalle.precio_unitario || 0,
          })),
          total: orderDetails.total,
          observaciones: `Venta generada automáticamente a partir del crédito #${order.id_pedido}`,
          id_tipo_pago: 1,
          id_sucursal: userBranchId ? parseInt(userBranchId) : (order.id_sucursal || 1),
        };

        const ventaResponse = await createVenta(ventaData);

        await fetchPedidos();

        setError(null);
        await showSuccess(
          `Crédito marcado como cobrado y registrado como venta correctamente. ID de venta: ${ventaResponse.id_venta}`
        );
      } catch (err: any) {
        console.error("Error al marcar crédito como cobrado:", err);
        let errorMessage = "Error al procesar el cobro del crédito.";

        if (err.response && err.response.data) {
          errorMessage = err.response.data.message || errorMessage;
        } else if (err.message) {
          errorMessage = err.message;
        }

        setError(errorMessage);
        await showError(`Error: ${errorMessage}`);
      } finally {
        setLoading(false);
      }
    }
  };

  const handleEdit = (order: Pedido) => {
    setSelectedOrder(order);
    setIsModalOpen(true);
  };

  const handleDelete = async (order: Pedido) => {
    if (await showConfirm("¿Estás seguro de que deseas eliminar este pedido?")) {
      try {
        setLoading(true);
        await api.delete(`/pedidos/${order.id_pedido}`);

        await fetchPedidos();

        setError(null);
        await showSuccess("Pedido eliminado correctamente");
      } catch (err: any) {
        console.error("Error al eliminar pedido:", err);
        let errorMessage = "Error al eliminar el pedido";
        if (err.response && err.response.data && err.response.data.message) {
          errorMessage = err.response.data.message;
        }
        setError(errorMessage);
        await showError(`Error: ${errorMessage}`);
      } finally {
        setLoading(false);
      }
    }
  };

  const formatClientName = (cliente: Cliente | undefined | null): string => {
    if (!cliente) {
      return "Cliente no especificado";
    }

    const nombre = cliente.nombre || "";
    const apellidos = cliente.apellidos || "";

    if (!nombre && !apellidos) {
      return "Cliente sin nombre";
    }

    return `${nombre} ${apellidos}`.trim();
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "entregado":
        return "bg-green-100 text-green-800";
      case "en_transito":
        return "bg-blue-100 text-blue-800";
      case "pendiente":
        return "bg-yellow-100 text-yellow-800";
      case "cancelado":
        return "bg-red-100 text-red-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case "entregado":
        return "Cobrado";
      case "en_transito":
        return "En Tránsito";
      case "pendiente":
        return "Pendiente";
      case "cancelado":
        return "Cancelado";
      default:
        return status;
    }
  };

  const filteredOrders = orders.filter((order) => {
    try {
      // ✅ Validar que order existe
      if (!order) {
        return false;
      }

      // ✅ Validar cliente antes de formatear
      const clienteName = order.cliente ? formatClientName(order.cliente) : "Cliente no especificado";

      // ✅ Validar searchTerm antes de toLowerCase
      const searchTermSafe = (searchTerm || "").toLowerCase();
      const clienteNameSafe = (clienteName || "").toLowerCase();

      const matchesSearch =
        clienteNameSafe.includes(searchTermSafe) ||
        (order.numero_seguimiento &&
          order.numero_seguimiento
            ?.toLowerCase()
            .includes(searchTermSafe));

      const matchesStatus =
        statusFilter === "all" || order.estado === statusFilter;

      return matchesSearch && matchesStatus;
    } catch (error) {
      console.error("Error filtrando order:", error, order);
      return false;
    }
  });

  const renderMobileCards = () => (
    <div className="grid grid-cols-1 gap-3 sm:gap-4 sm:hidden">
      {filteredOrders.map((order) => {
        // ✅ Validar order antes de renderizar
        if (!order || !order.id_pedido) {
          return null;
        }

        return (
          <div key={order.id_pedido} className="bg-white dark:bg-dark-elevated rounded-lg shadow dark:shadow-black/30 p-3">
            <div className="flex justify-between items-start mb-3">
              <div className="flex-1 min-w-0">
                <h3 className="text-base font-medium text-gray-900 dark:text-dark-text truncate">
                  {formatClientName(order.cliente)}
                </h3>
                <p className="text-xs text-gray-500 dark:text-dark-muted mt-1 truncate">
                  {order.numero_seguimiento
                    ? `Seg: ${order.numero_seguimiento}`
                    : "Sin seguimiento"}
                </p>
              </div>
              <div className="ml-2 flex-shrink-0">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(
                    order.estado
                  )}`}
                >
                  {getStatusText(order.estado)}
                </span>
              </div>
            </div>
            <div className="space-y-2 mb-3">
              <div>
                <span className="text-gray-500 dark:text-dark-muted text-xs font-medium">Productos:</span>
                <ul className="mt-1 space-y-1">
                  {/* ✅ Validar detalles antes de mapear */}
                  {order.detalles && Array.isArray(order.detalles) ? (
                    order.detalles.map((detalle, index) => (
                      <li key={index} className="text-xs">
                        {detalle?.producto?.nombre ||
                          `Producto ${detalle?.id_producto || 'desconocido'}`}{" "}
                        (x{detalle?.cantidad || 0})
                      </li>
                    ))
                  ) : (
                    <li className="text-xs text-gray-500 dark:text-dark-muted">Sin productos</li>
                  )}
                </ul>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-gray-500 dark:text-dark-muted text-xs block">Fecha:</span>
                  <span className="font-medium text-xs dark:text-dark-text">
                    {order.fecha ? new Date(order.fecha).toLocaleDateString('es-MX', {  }) : "Sin fecha"}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500 dark:text-dark-muted text-xs block">Total:</span>
                  <div className="space-y-1">
                    <span className="font-medium text-xs block dark:text-dark-text">
                      ${formatTotal(order.total)}
                    </span>
                    {order.anticipo && order.anticipo > 0 && (
                      <>
                        <span className="text-xs text-green-600 block">
                          Anticipo: -${formatTotal(order.anticipo)}
                        </span>
                        <span className="text-xs font-semibold text-blue-600 block">
                          Pendiente: ${formatTotal(order.total_pendiente || (Number(order.total) - Number(order.anticipo)))}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
            {isAdmin && (
              <div className="flex flex-col gap-2 pt-3 border-t dark:border-dark-border">
                <div className="flex gap-2">
                  <button
                    onClick={() => handleEdit(order)}
                    className="flex-1 inline-flex items-center justify-center min-h-[44px] px-2 sm:px-3 py-2 border border-gray-300 dark:border-dark-border text-xs font-medium rounded-md text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                    title="Editar pedido"
                  >
                    Editar
                  </button>
                  <button
                    onClick={() => handleDelete(order)}
                    className="flex-1 inline-flex items-center justify-center min-h-[44px] px-2 sm:px-3 py-2 border border-red-300 text-xs font-medium rounded-md text-red-700 bg-white dark:bg-dark-elevated hover:bg-red-50 dark:hover:bg-red-900/20 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                    title="Eliminar pedido"
                  >
                    Eliminar
                  </button>
                </div>
                <button
                  onClick={() => handleMarkAsPaid(order)}
                  className={`w-full inline-flex items-center justify-center min-h-[44px] px-2 sm:px-3 py-2 border ${order.estado === "entregado"
                      ? "border-gray-300 dark:border-dark-border text-gray-500 dark:text-dark-muted"
                      : "border-green-300 text-green-700 hover:bg-green-50 dark:hover:bg-green-900/20"
                    } text-xs font-medium rounded-md bg-white dark:bg-dark-elevated focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500`}
                  disabled={order.estado === "entregado"}
                >
                  {order.estado === "entregado"
                    ? "Cobrado"
                    : "Marcar como Cobrado"}
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 dark:bg-red-900/20 p-4 rounded-md">
        <div className="flex">
          <div className="flex-shrink-0">
            <svg
              className="h-5 w-5 text-red-400 dark:text-red-500"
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
            <h3 className="text-sm font-medium text-red-800 dark:text-red-400">Error</h3>
            <div className="mt-2 text-sm text-red-700 dark:text-red-400">
              <p>{error}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }
  const safeClientes = clientes.filter(cliente => {
    if (!cliente || typeof cliente !== 'object') {
      console.warn("Cliente inválido filtrado:", cliente);
      return false;
    }
    if (!cliente.nombre && !cliente.apellidos) {
      console.warn("Cliente sin nombre filtrado:", cliente);
      return false;
    }
    return true;
  });

  const safeProductos = productos.filter(producto => {
    if (!producto || typeof producto !== 'object') {
      console.warn("Producto inválido filtrado:", producto);
      return false;
    }
    if (!producto.nombre) {
      console.warn("Producto sin nombre filtrado:", producto);
      return false;
    }
    return true;
  });
  return (
    <div className="space-y-4 sm:space-y-6 p-3 sm:p-4 md:p-6">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-gray-900 dark:text-dark-text">Créditos</h1>
          <p className="mt-1 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
            Gestión y seguimiento de Créditos
            {!isAdmin && userBranchId && (
              <span className="text-primary-600"> - Sucursal {userBranchId}</span>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => {
              setSelectedOrder(null);
              setIsModalOpen(true);
            }}
            className="inline-flex items-center justify-center px-3 sm:px-4 py-2 border border-transparent text-xs sm:text-sm font-medium rounded-md shadow-sm text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 w-full sm:w-auto"
          >
            <span className="hidden sm:inline">Nuevo Credito</span>
            <span className="sm:hidden">+ Credito</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
        <div className="relative flex-1">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="block w-full pl-9 sm:pl-10 pr-3 py-2 border border-gray-300 dark:border-dark-border rounded-md leading-5 bg-white dark:bg-dark-input placeholder-gray-500 dark:placeholder-dark-muted focus:outline-none focus:placeholder-gray-400 focus:ring-1 focus:ring-primary-500 focus:border-primary-500 text-xs sm:text-sm dark:text-dark-text"
            placeholder="Buscar cliente o seguimiento..."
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
          className="block w-full sm:w-48 pl-3 pr-8 sm:pr-10 py-2 text-xs sm:text-sm border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text focus:outline-none focus:ring-primary-500 focus:border-primary-500 rounded-md"
        >
          <option value="all">Todos los estados</option>
          <option value="pendiente">Pendientes</option>
          <option value="en_transito">En Tránsito</option>
          <option value="entregado">Entregados</option>
          <option value="cancelado">Cancelados</option>
        </select>
      </div>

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
                      Cliente
                    </th>
                    <th
                      scope="col"
                      className="px-2 sm:px-3 py-2 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text"
                    >
                      Productos
                    </th>
                    <th
                      scope="col"
                      className="px-2 sm:px-3 py-2 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text hidden md:table-cell"
                    >
                      Cantidad
                    </th>
                    <th
                      scope="col"
                      className="px-2 sm:px-3 py-2 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text hidden lg:table-cell"
                    >
                      Seguimiento
                    </th>
                    <th
                      scope="col"
                      className="px-2 sm:px-3 py-2 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text hidden lg:table-cell"
                    >
                      Fecha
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
                      Total
                    </th>
                    {isAdmin && (
                      <th
                        scope="col"
                        className="relative py-2 sm:py-3.5 pl-2 sm:pl-3 pr-3 sm:pr-4"
                      >
                        <span className="sr-only">Acciones</span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-dark-border bg-white dark:bg-dark-elevated">
                  {filteredOrders.map((order) => {
                    // ✅ Validar order antes de renderizar
                    if (!order || !order.id_pedido) {
                      return null;
                    }

                    return (
                      <tr key={order.id_pedido} className="hover:bg-gray-50 dark:hover:bg-dark-hover">
                        <td className="whitespace-nowrap py-3 sm:py-4 pl-3 sm:pl-4 pr-2 sm:pr-3 text-xs sm:text-sm font-medium text-gray-900 dark:text-dark-text">
                          {formatClientName(order.cliente)}
                        </td>
                        <td className="px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
                          <div className="max-w-[150px] sm:max-w-xs truncate">
                            {/* ✅ Validar detalles antes de mapear */}
                            {order.detalles && Array.isArray(order.detalles) ? (
                              order.detalles
                                .map(
                                  (d) =>
                                    d?.producto?.nombre ||
                                    `Producto ${d?.id_producto || 'desconocido'}`
                                )
                                .join(", ")
                            ) : (
                              "Sin productos"
                            )}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted hidden md:table-cell">
                          {/* ✅ Validar detalles antes de reduce */}
                          {order.detalles && Array.isArray(order.detalles) ? (
                            order.detalles.reduce(
                              (sum, detalle) =>
                                sum + parseInt((detalle?.cantidad || 0).toString()),
                              0
                            )
                          ) : (
                            0
                          )}
                        </td>
                        <td className="whitespace-nowrap px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted hidden lg:table-cell">
                          {order.numero_seguimiento || "-"}
                        </td>
                        <td className="whitespace-nowrap px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted hidden lg:table-cell">
                          {order.fecha ? new Date(order.fecha).toLocaleDateString('es-MX', {  }) : "Sin fecha"}
                        </td>
                        <td className="whitespace-nowrap px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(
                              order.estado
                            )}`}
                          >
                            {getStatusText(order.estado)}
                          </span>
                        </td>
                        <td className="px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm">
                          <div className="space-y-1">
                            <div className="font-medium text-gray-900 dark:text-dark-text">
                              ${formatTotal(order.total)}
                            </div>
                            {order.anticipo && order.anticipo > 0 && (
                              <>
                                <div className="text-xs text-green-600">
                                  Ant: -${formatTotal(order.anticipo)}
                                </div>
                                <div className="text-xs font-semibold text-blue-600">
                                  Pend: ${formatTotal(order.total_pendiente || (Number(order.total) - Number(order.anticipo)))}
                                </div>
                              </>
                            )}
                          </div>
                        </td>
                        {isAdmin && (
                          <td className="relative whitespace-nowrap py-3 sm:py-4 pl-2 sm:pl-3 pr-3 sm:pr-4 text-right text-xs sm:text-sm font-medium">
                            <div className="flex flex-col sm:flex-row justify-end gap-1 sm:gap-2">
                              <button
                                onClick={() => handleEdit(order)}
                                className="text-primary-600 hover:text-primary-900"
                              >
                                <span className="hidden lg:inline">Editar</span>
                                <span className="lg:hidden">Edit</span>
                              </button>
                              <button
                                onClick={() => handleDelete(order)}
                                className="text-red-600 hover:text-red-900"
                              >
                                <span className="hidden lg:inline">Eliminar</span>
                                <span className="lg:hidden">Elim</span>
                              </button>
                              <button
                                onClick={() => handleMarkAsPaid(order)}
                                className="text-green-600 hover:text-green-900 disabled:text-gray-400"
                                disabled={order.estado === "entregado"}
                              >
                                {order.estado === "entregado"
                                  ? <span className="hidden lg:inline">Cobrado</span>
                                  : <span className="hidden lg:inline">Marcar Cobrado</span>}
                                {order.estado === "entregado"
                                  ? <span className="lg:hidden">Cobr</span>
                                  : <span className="lg:hidden">Cobr</span>}
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>





      <PedidoModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedOrder(null);
        }}
        onSuccess={handleModalSuccess}
        onError={handleModalError}
        selectedOrder={selectedOrder}
        clientes={safeClientes} 
        productos={safeProductos} 
        onUpdateClientes={handleUpdateClientes}
      />

      {/* Modal de Cascos Pendientes eliminado - funcionalidad removida del backend */}
    </div>
  );
}
