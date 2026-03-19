import React, { useEffect, useState, forwardRef, useImperativeHandle } from "react";
import {
  getProductos,
  deleteProducto,
  deleteProductoPermanente,
  reactivarProducto,
  getExistenciasProducto,
  Producto,
} from "../../services/productosService";
import { getSucursales, Sucursal } from "../../services/sucursalesService";
import ActionButtons from "../common/ActionButtons";
import ConfirmDialog from "../common/ConfirmDialog";
import Pagination from "../common/Pagination";
import { usePagination } from "../../hooks/usePagination";
import { useAuth } from "../../hooks/useAuth";

interface ProductosListProps {
  onEdit: (producto: Producto, sucursalFiltrada?: string) => void;
  onInventario: (producto: Producto, sucursales: Sucursal[]) => void;
  onMessage?: (message: {
    type: "success" | "error" | "info";
    text: string;
  }) => void;
  reloadTrigger?: number;
}

// Interface para los datos que se exponen via ref
export interface ProductosListRef {
  getCurrentData: () => {
    productos: Producto[];
    sucursales: Sucursal[];
    filtros: {
      categoria: string;
      sucursal: string;
      busqueda: string;
    };
  };
}

type ActiveFilter = "all" | "active" | "inactive";

// Modal para ver existencias en otras sucursales
interface ExistenciasModalProps {
  isOpen: boolean;
  onClose: () => void;
  producto: Producto | null;
  sucursales: Sucursal[];
  getSucursalNombre: (id: number) => string;
  userSucursalId?: number;
}

const ExistenciasModal: React.FC<ExistenciasModalProps> = ({
  isOpen,
  onClose,
  producto,
  sucursales,
  getSucursalNombre,
  userSucursalId
}) => {
  const [existencias, setExistencias] = useState<Array<{ id_sucursal: number; stock: number; sucursal?: { nombre: string } }>>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen && producto?.id_producto) {
      setLoading(true);
      getExistenciasProducto(producto.id_producto)
        .then((data) => setExistencias(data))
        .catch(() => setExistencias([]))
        .finally(() => setLoading(false));
    }
  }, [isOpen, producto?.id_producto]);

  if (!isOpen || !producto) return null;

  // Consolidar inventarios por sucursal (excluyendo la del usuario)
  const inventarioPorSucursal: { [nombre: string]: number } = {};
  existencias.forEach((inv) => {
    // Excluir la sucursal del usuario actual (comparar como números)
    const invSucursalId = Number(inv.id_sucursal);
    const userSucId = userSucursalId ? Number(userSucursalId) : null;

    if (userSucId && invSucursalId === userSucId) return;

    const nombre = inv.sucursal?.nombre || getSucursalNombre(inv.id_sucursal);
    const stock = parseFloat(String(inv.stock || 0)) || 0;
    inventarioPorSucursal[nombre] = (inventarioPorSucursal[nombre] || 0) + stock;
  });

  const sucursalesConStock = Object.entries(inventarioPorSucursal);
  const stockTotal = sucursalesConStock.reduce((sum, [, stock]) => sum + stock, 0);

  return (
    <div className="fixed inset-0 bg-black bg-opacity-40 overflow-y-auto h-full w-full z-50 flex items-center justify-center p-4">
      <div className="relative bg-white dark:bg-dark-elevated rounded-xl shadow-2xl max-w-sm w-full animate-in fade-in zoom-in duration-200">
        {/* Header con gradiente */}
        <div className="bg-gradient-to-r from-blue-600 to-blue-700 rounded-t-xl p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="bg-white/20 p-2 rounded-lg">
                <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                </svg>
              </div>
              <div>
                <h3 className="text-white font-semibold text-base">Stock por Sucursal</h3>
                <p className="text-blue-100 text-xs truncate max-w-[180px]">{producto.nombre}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="text-white/80 hover:text-white hover:bg-white/20 rounded-lg p-1.5 transition-colors"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Contenido */}
        <div className="p-4">
          {loading ? (
            <div className="flex justify-center items-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          ) : sucursalesConStock.length === 0 ? (
            <div className="text-center py-8">
              <div className="bg-gray-100 dark:bg-dark-surface rounded-full w-12 h-12 flex items-center justify-center mx-auto mb-3">
                <svg className="w-6 h-6 text-gray-400 dark:text-dark-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
                </svg>
              </div>
              <p className="text-gray-500 dark:text-dark-muted text-sm">Sin existencias registradas</p>
            </div>
          ) : (
            <div className="space-y-2">
              {sucursalesConStock.map(([nombre, stock]) => (
                <div
                  key={nombre}
                  className="flex items-center justify-between p-3 bg-gray-50 dark:bg-dark-surface hover:bg-gray-100 dark:hover:bg-dark-hover rounded-lg transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <div className={`w-2 h-2 rounded-full ${stock > 0 ? 'bg-green-500' : 'bg-red-500'}`}></div>
                    <span className="text-sm text-gray-700 dark:text-dark-subtle font-medium">{nombre}</span>
                  </div>
                  <span className={`text-sm font-bold ${
                    stock <= (producto.stock_minimo || 0) ? 'text-red-600' : 'text-green-600'
                  }`}>
                    {stock}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        {sucursalesConStock.length > 0 && (
          <div className="border-t border-gray-100 dark:border-dark-border p-4 bg-gray-50 dark:bg-dark-surface rounded-b-xl">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600 dark:text-dark-subtle">Total General</span>
              <span className="text-xl font-bold text-gray-900 dark:text-dark-text">{stockTotal}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const ProductosList = forwardRef<ProductosListRef, ProductosListProps>(({
  onEdit,
  onInventario,
  onMessage,
  reloadTrigger,
}, ref) => {
  const { isAdmin, user } = useAuth();
  const [productos, setProductos] = useState<Producto[]>([]);
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [forceUpdate, setForceUpdate] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [productoToDelete, setProductoToDelete] = useState<Producto | null>(
    null
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sucursalFilter, setSucursalFilter] = useState("all");
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>("active");

  // Estado para el modal de existencias
  const [showExistenciasModal, setShowExistenciasModal] = useState(false);
  const [productoExistencias, setProductoExistencias] = useState<Producto | null>(null);

  // Exponer datos via ref para el PDF
  useImperativeHandle(ref, () => ({
    getCurrentData: () => {
      return {
        productos: filteredProductos,
        sucursales: sucursales,
        filtros: {
          categoria: categoryFilter,
          sucursal: sucursalFilter,
          busqueda: searchTerm
        }
      };
    }
  }));

  const ConsolidacionInventarios = ({ productos, getSucursalNombre }: any) => {
    const consolidado: any = {};

    productos.forEach((prod: any) => {
      (prod.inventarios || []).forEach((inv: any) => {
        const nombre = getSucursalNombre(inv.id_sucursal);
        const stock = parseFloat(String(inv.stock || inv.cantidad || 0)) || 0;

        if (!consolidado[nombre]) {
          consolidado[nombre] = 0;
        }
        consolidado[nombre] += stock;
      });
    });

    return (
      <>
        {Object.keys(consolidado).map((nombre: string) => (
          <div
            key={`${nombre}-${consolidado[nombre]}-${Date.now()}`}
            className="flex items-center justify-between"
          >
            <span className="text-gray-600 dark:text-dark-subtle text-xs">{nombre}:</span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ml-2 bg-green-100 text-green-800">
              {consolidado[nombre]}
            </span>
          </div>
        ))}
      </>
    );
  };

  const isUserMatriz = () => {
    if (!user?.sucursal) return false;
    const sucursalUsuario = sucursales.find(
      (s) => s.id_sucursal === parseInt(user.sucursal)
    );
    if (!sucursalUsuario?.nombre) return false;
    const sucursalNombre = sucursalUsuario.nombre.toLowerCase().trim();
    return sucursalNombre === "matriz";
  };

  const getStockParaMostrar = (producto: Producto) => {
    // Si el admin/matriz tiene un filtro de sucursal activo, mostrar solo el stock de esa sucursal
    if ((isAdmin || isUserMatriz()) && sucursalFilter !== "all") {
      const sucursalFiltrada = sucursales.find(s => s.nombre === sucursalFilter);
      if (sucursalFiltrada) {
        const inventarioSucursal = producto.inventarios?.find(
          (inv) => inv.id_sucursal === sucursalFiltrada.id_sucursal
        );
        const stockCalculado =
          parseFloat(
            String(inventarioSucursal?.stock || inventarioSucursal?.cantidad || 0)
          ) || 0;
        return stockCalculado;
      }
    }

    // Si es admin/matriz sin filtro de sucursal, mostrar stock total
    if (isAdmin || isUserMatriz()) {
      // Convertir explícitamente a número para evitar problemas de tipo
      return Number(producto.stock_total) || 0;
    }

    // Si es vendedor, mostrar solo el stock de su sucursal
    if (user?.sucursal) {
      const userSucursalId = parseInt(user.sucursal);
      const inventarioSucursal = producto.inventarios?.find(
        (inv) => inv.id_sucursal === userSucursalId
      );

      const stockCalculado =
        parseFloat(
          String(inventarioSucursal?.stock || inventarioSucursal?.cantidad || 0)
        ) || 0;
      return stockCalculado;
    }

    return 0;
  };

  const fetchData = async () => {
    try {
      setLoading(true);

      const [productosData, sucursalesData] = await Promise.all([
        getProductos(),
        getSucursales(),
      ]);

      let productosFiltradosPorSucursal = productosData;

      if (!isAdmin && !isUserMatriz() && user?.sucursal) {
        const userSucursalId = parseInt(user.sucursal);

        productosFiltradosPorSucursal = productosData.filter((producto) => {
          const tieneInventarioEnSucursal = producto.inventarios?.some(
            (inventario) => inventario.id_sucursal === userSucursalId
          );

          return tieneInventarioEnSucursal;
        });
      }

      let filteredProductos;
      if (activeFilter === "active") {
        filteredProductos = productosFiltradosPorSucursal.filter(
          (p) => p.activo
        );
      } else if (activeFilter === "inactive") {
        filteredProductos = productosFiltradosPorSucursal.filter(
          (p) => !p.activo
        );
      } else {
        filteredProductos = productosFiltradosPorSucursal;
      }

      setProductos(filteredProductos);
      setSucursales(sucursalesData);

      // Log para detectar duplicados
      const nombresDuplicados = productosData.reduce((acc: any, producto) => {
        const nombre = producto.nombre.toLowerCase().trim();
        if (!acc[nombre]) {
          acc[nombre] = [];
        }
        acc[nombre].push({
          id: producto.id_producto,
          nombre: producto.nombre,
          activo: producto.activo
        });
        return acc;
      }, {});

      Object.entries(nombresDuplicados).forEach(([nombre, productos]: [string, any]) => {
        if (productos.length > 1) {
          console.warn(`⚠️ Producto duplicado: "${nombre}"`, productos);
        }
      });

      setTimeout(() => {
        setForceUpdate((prev) => prev + 1);
      }, 100);

      setError(null);
    } catch (err: any) {
      const errorMessage =
        err.response?.data?.message || "Error al cargar los datos";
      setError(errorMessage);
      onMessage?.({ type: "error", text: errorMessage });
      console.error("Error fetching data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFilter, reloadTrigger, user?.sucursal]);

  const getSucursalNombre = (id_sucursal: number) => {
    if (sucursales.length === 0) return `Cargando...`;
    const sucursal = sucursales.find((s) => s.id_sucursal == id_sucursal);
    return sucursal?.nombre?.trim() || `Sucursal ${id_sucursal}`;
  };

  const handleDelete = async (producto: Producto) => {
    setProductoToDelete(producto);
    setShowDeleteDialog(true);
  };

  const confirmDelete = async () => {
    if (productoToDelete?.id_producto) {
      try {
        setLoading(true);
        setError(null);

        if (productoToDelete.activo) {
          await deleteProducto(productoToDelete.id_producto);
          onMessage?.({
            type: "success",
            text: `El producto "${productoToDelete.nombre}" ha sido desactivado. Ahora puedes eliminarlo definitivamente si lo deseas.`,
          });
        } else {
          await deleteProductoPermanente(productoToDelete.id_producto);
          onMessage?.({
            type: "success",
            text: `El producto "${productoToDelete.nombre}" ha sido eliminado definitivamente de la base de datos.`,
          });
        }

        await fetchData();
        setShowDeleteDialog(false);
      } catch (err: any) {
        const errorMessage =
          err.response?.data?.message ||
          err.message ||
          "Error al procesar la solicitud";
        setError(errorMessage);
        onMessage?.({
          type: "error",
          text: errorMessage,
        });
        console.error("Error processing producto:", err);

        if (!err.message?.includes("Error interno del servidor")) {
          setShowDeleteDialog(false);
        }
      } finally {
        setLoading(false);
      }
    }
  };

  const handleReactivar = async (producto: Producto) => {
    if (producto.id_producto) {
      try {
        setLoading(true);
        setError(null);

        await reactivarProducto(producto.id_producto);

        // Pequeño delay para asegurar que el backend actualice completamente
        await new Promise(resolve => setTimeout(resolve, 300));

        await fetchData();

        onMessage?.({
          type: "success",
          text: `El producto "${producto.nombre}" ha sido reactivado exitosamente. Su inventario se ha reiniciado a 0 en todas las sucursales.`,
        });
      } catch (err: any) {
        const errorMessage =
          err.response?.data?.message ||
          err.message ||
          "Error al reactivar el producto";
        setError(errorMessage);
        onMessage?.({
          type: "error",
          text: errorMessage,
        });
        console.error("Error reactivating producto:", err);
      } finally {
        setLoading(false);
      }
    }
  };

  // Obtener categorías de productos existentes (dinámicas desde BD)
  const categories = [
    ...new Set(productos.map((p) => p.categoria?.nombre).filter(Boolean)),
  ].sort() as string[];

  const sucursalOptions =
    isAdmin || isUserMatriz()
      ? [...new Set(sucursales.map((s) => s.nombre).filter(Boolean))]
      : user?.sucursal
      ? [getSucursalNombre(parseInt(user.sucursal))]
      : [];

  const filteredProductos = productos.filter((producto) => {
    const matchesSearch =
      producto.nombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
      producto.numero_factura?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesCategory =
      categoryFilter === "all" || producto.categoria?.nombre === categoryFilter;

    let matchesSucursal = true;

    if ((isAdmin || isUserMatriz()) && sucursalFilter !== "all") {
      matchesSucursal =
        producto.inventarios?.some((inv) => {
          const sucursalNombre = getSucursalNombre(inv.id_sucursal);

          return (
            sucursalNombre.toLowerCase().trim() ===
            sucursalFilter.toLowerCase().trim()
          );
        }) ?? false;
    }

    return matchesSearch && matchesCategory && matchesSucursal;
  });

  const calcularResumen = (productosUnicos: Producto[]) => {
    const totalProductos = productosUnicos.length;

    const porCategoria: { nombre: string; cantidad: number }[] = [];
    const mapa: Record<string, number> = {};
    for (const p of productosUnicos) {
      const cat = (p as any).categoria?.nombre || 'Sin categoría';
      mapa[cat] = (mapa[cat] || 0) + 1;
    }
    for (const [nombre, cantidad] of Object.entries(mapa)) {
      porCategoria.push({ nombre, cantidad });
    }
    porCategoria.sort((a, b) => b.cantidad - a.cantidad);

    return { totalProductos, porCategoria };
  };

  const gruposVisuales: { [nombre: string]: Producto[] } = {};
  const productosUnicos: Producto[] = [];

  filteredProductos.forEach((producto) => {
    const nombreKey = producto.nombre.toLowerCase().trim();
    if (!gruposVisuales[nombreKey]) {
      gruposVisuales[nombreKey] = [];
      productosUnicos.push(producto);
    }
    gruposVisuales[nombreKey].push(producto);
  });
  
  productosUnicos.sort((a, b) => {
    const nombreA = a.nombre.toLowerCase().trim();
    const nombreB = b.nombre.toLowerCase().trim();

    // Función para determinar la prioridad según el patrón
    const getPrioridad = (nombre: string): number => {
      if (nombre.endsWith('agm')) return 1;           // Primero: terminan en AGM
      if (nombre.startsWith('h')) return 2;           // Segundo: empiezan con H
      if (nombre.startsWith('ltx')) return 3;         // Tercero: empiezan con LTX
      if (nombre.startsWith('l') && nombre.endsWith('hd')) return 4; // Cuarto: empiezan con L y terminan en HD
      if (nombre.startsWith('l')) return 5;           // Quinto: empiezan con L (resto)
      if (nombre.startsWith('am')) return 6;          // Sexto: empiezan con AM
      if (nombre.startsWith('gpp')) return 7;         // Séptimo: empiezan con GPP
      if (nombre.startsWith('gp')) return 8;          // Octavo: empiezan con GP
      if (nombre.startsWith('cro')) return 9;         // Noveno: empiezan con CRO
      return 10; // Resto de productos al final en orden alfabético
    };

    const prioridadA = getPrioridad(nombreA);
    const prioridadB = getPrioridad(nombreB);

    // Si tienen diferente prioridad, ordenar por prioridad
    if (prioridadA !== prioridadB) {
      return prioridadA - prioridadB;
    }

    // Si tienen la misma prioridad, ordenar alfabéticamente
    return nombreA.localeCompare(nombreB);
  });

  // Calcular resumen con productos únicos
  const resumen = calcularResumen(productosUnicos);

  // Paginación
  const {
    currentPage,
    totalPages,
    paginatedItems: productosPaginados,
    goToPage,
    resetPage
  } = usePagination({
    items: productosUnicos,
    itemsPerPage: 15
  });

  // Resetear a la página 1 cuando cambian los filtros
  React.useEffect(() => {
    resetPage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm, categoryFilter, sucursalFilter, activeFilter]);

  if (loading)
    return (
      <div className="flex justify-center items-center h-32">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500"></div>
      </div>
    );
  if (error)
    return <div className="text-red-500 dark:text-red-400 p-4 bg-red-50 dark:bg-red-900/20 rounded-md">{error}</div>;

  const renderMobileCards = () => (
    <div className="grid grid-cols-1 gap-3 sm:hidden p-2">
      {productosPaginados.map((producto) => {
        const grupoProductos =
          gruposVisuales[producto.nombre.toLowerCase().trim()];

        const inventarioMostrar =
          !isAdmin && !isUserMatriz() && user?.sucursal
            ? producto.inventarios?.find(
                (inv) => inv.id_sucursal === parseInt(user.sucursal)
              )
            : producto.inventarios?.[producto.inventarios.length - 1];

        const stockMobile = getStockParaMostrar(producto);

        return (
          <div
            key={producto.id_producto}
            className={`bg-white dark:bg-dark-elevated rounded-lg shadow-sm border p-3 ${
              !producto.activo
                ? "border-l-4 border-yellow-500"
                : "border-gray-200 dark:border-dark-border"
            }`}
          >
            <div className="flex justify-between items-start mb-3">
              <div className="flex-1 min-w-0">
                <h3
                  className="text-sm font-medium text-blue-600 hover:text-blue-800 cursor-pointer truncate"
                  onClick={() => {
                    setProductoExistencias(producto);
                    setShowExistenciasModal(true);
                  }}
                >
                  {producto.nombre}
                </h3>
                <p className="text-xs text-gray-500 dark:text-dark-muted mt-1">
                  {grupoProductos.length > 1
                    ? `${grupoProductos.length} productos`
                    : `Factura: ${producto.numero_factura || "-"}`}
                </p>
                <p className="text-xs text-gray-500 dark:text-dark-muted">
                  Sucursal:{" "}
                  {inventarioMostrar
                    ? getSucursalNombre(inventarioMostrar.id_sucursal)
                    : "-"}
                </p>
                {!producto.activo && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800 mt-1">
                    Inactivo
                  </span>
                )}
              </div>
              <div className="ml-3 flex-shrink-0">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                    stockMobile <= (producto.stock_minimo || 0)
                      ? "bg-red-100 text-red-800"
                      : "bg-green-100 text-green-800"
                  }`}
                >
                  Stock: {stockMobile}
                </span>
              </div>
            </div>

            {grupoProductos.length > 1 && (
              <div className="mb-3 p-2 bg-gray-50 dark:bg-dark-surface rounded text-xs">
                <span className="font-medium text-gray-700 dark:text-dark-subtle block mb-1">
                  Inventario por sucursal:
                </span>
                <div className="space-y-1">
                  {(() => {
                    const sucursales: { [nombre: string]: number } = {};

                    grupoProductos.forEach((prod) => {
                      (prod.inventarios || []).forEach((inv) => {
                        const nombreSucursal = getSucursalNombre(
                          inv.id_sucursal
                        );
                        const stock =
                          parseFloat(String(inv.stock || inv.cantidad || 0)) ||
                          0;

                        if (!sucursales[nombreSucursal]) {
                          sucursales[nombreSucursal] = 0;
                        }
                        sucursales[nombreSucursal] += stock;
                      });
                    });

                    let sucursalesAMostrarMovil;

                    if (
                      sucursalFilter !== "all" &&
                      (isAdmin || isUserMatriz())
                    ) {
                      sucursalesAMostrarMovil = Object.entries(
                        sucursales
                      ).filter(
                        ([nombre]) =>
                          nombre.toLowerCase().trim() ===
                          sucursalFilter.toLowerCase().trim()
                      );
                    } else if (isAdmin || isUserMatriz()) {
                      sucursalesAMostrarMovil = Object.entries(sucursales);
                    } else {
                      sucursalesAMostrarMovil = Object.entries(
                        sucursales
                      ).slice(0, 3);
                    }

                    return sucursalesAMostrarMovil.map(([nombre, total]) => (
                      <div key={nombre} className="flex justify-between">
                        <span className="text-gray-600 dark:text-dark-subtle">{nombre}:</span>
                        <span
                          className={`font-medium ${
                            total <= (producto.stock_minimo || 0)
                              ? "text-red-600"
                              : "text-green-600"
                          }`}
                        >
                          {total}
                        </span>
                      </div>
                    ));
                  })()}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 mb-3 text-xs">
              <div>
                <span className="text-gray-500 dark:text-dark-muted block">Precio:</span>
                <span className="font-medium">${producto.precio_venta}</span>
              </div>
              <div>
                <span className="text-gray-500 dark:text-dark-muted block">Costo :</span>
                <span className="font-medium">${producto.costo}</span>
              </div>
              <div>
                <span className="text-gray-500 dark:text-dark-muted block">Unidad:</span>
                <span className="font-medium">
                  {producto.unidadMedida?.unidad || "-"}
                </span>
              </div>
              <div>
                <span className="text-gray-500 dark:text-dark-muted block">Stock Mín:</span>
                <span className="font-medium">
                  {producto.stock_minimo || 0}
                </span>
              </div>
            </div>

            <div className="flex justify-end space-x-2">
              {isAdmin && producto.activo && (
                <button
                  onClick={() => {
                    onEdit(
                      producto,
                      sucursalFilter !== "all" ? sucursalFilter : undefined
                    );
                  }}
                  className="px-3 py-1 text-xs font-medium text-blue-700 bg-blue-50 rounded-md hover:bg-blue-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  Editar
                </button>
              )}
              {producto.activo && (
                <button
                  onClick={() => onInventario(producto, sucursales)}
                  className="px-3 py-1 text-xs font-medium text-green-700 bg-green-50 rounded-md hover:bg-green-100 focus:outline-none focus:ring-2 focus:ring-green-500"
                >
                  Inventario
                </button>
              )}
              {isAdmin && !producto.activo && (
                <button
                  onClick={() => handleReactivar(producto)}
                  className="px-3 py-1 text-xs font-medium text-green-700 bg-green-50 rounded-md hover:bg-green-100 focus:outline-none focus:ring-2 focus:ring-green-500"
                >
                  Reactivar
                </button>
              )}
              {isAdmin && (
                <button
                  onClick={() => handleDelete(producto)}
                  className="px-3 py-1 text-xs font-medium text-red-700 bg-red-50 rounded-md hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-500"
                >
                  {producto.activo ? "Desactivar" : "Eliminar"}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Filtros Responsivos */}
      <div className="bg-white dark:bg-dark-elevated p-4 rounded-lg shadow-sm border border-gray-200 dark:border-dark-border">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
              }}
              onFocus={(e) => {
                e.stopPropagation();
              }}
              onClick={(e) => {
                e.stopPropagation();
              }}
              onKeyDown={(e) => {
              }}
              autoComplete="off"
              tabIndex={0}
              className="block w-full pl-10 pr-3 py-2 border border-gray-300 dark:border-dark-border rounded-md text-sm bg-white dark:bg-dark-input placeholder-gray-500 dark:placeholder-dark-muted text-gray-900 dark:text-dark-text focus:outline-none focus:ring-1 focus:ring-primary-500 focus:border-primary-500"
              placeholder="Buscar producto..."
            />
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <svg
                className="h-4 w-4 text-gray-400 dark:text-dark-muted"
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
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="block w-full pl-3 pr-10 py-2 text-sm border border-gray-300 dark:border-dark-border focus:outline-none focus:ring-primary-500 focus:border-primary-500 rounded-md bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
          >
            <option value="all">Todas las categorías</option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>

          {(isAdmin || isUserMatriz()) && (
            <select
              value={sucursalFilter}
              onChange={(e) => setSucursalFilter(e.target.value)}
              className="block w-full pl-3 pr-10 py-2 text-sm border border-gray-300 dark:border-dark-border focus:outline-none focus:ring-primary-500 focus:border-primary-500 rounded-md bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
            >
              <option value="all">Todas las sucursales</option>
              {sucursalOptions.map((sucursal) => (
                <option key={sucursal} value={sucursal}>
                  {sucursal}
                </option>
              ))}
            </select>
          )}

          <select
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value as ActiveFilter)}
            className="block w-full pl-3 pr-10 py-2 text-sm border border-gray-300 dark:border-dark-border focus:outline-none focus:ring-primary-500 focus:border-primary-500 rounded-md bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
          >
            <option value="active">Productos Activos</option>
            <option value="inactive">Productos Inactivos</option>
            <option value="all">Todos los Productos</option>
          </select>
        </div>
      </div>

      {/* Counter Cards - Resumen por categoría */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-3 mb-4">
        <div className="bg-gradient-to-r from-blue-500 to-blue-600 text-white shadow rounded-lg p-3 sm:p-4">
          <h3 className="text-xs sm:text-sm font-medium opacity-90">Total Productos</h3>
          <p className="mt-1 text-lg sm:text-xl md:text-2xl font-semibold">{resumen.totalProductos}</p>
        </div>
        {resumen.porCategoria.map((cat) => (
          <div
            key={cat.nombre}
            className={`shadow rounded-lg p-3 sm:p-4 cursor-pointer transition-all ${
              categoryFilter === cat.nombre
                ? 'bg-gradient-to-r from-primary-600 to-primary-700 text-white ring-2 ring-primary-300'
                : 'bg-white dark:bg-dark-surface text-gray-800 dark:text-dark-text border border-gray-200 dark:border-dark-border hover:shadow-md'
            }`}
            onClick={() => setCategoryFilter(categoryFilter === cat.nombre ? '' : cat.nombre)}
          >
            <h3 className={`text-xs sm:text-sm font-medium truncate ${categoryFilter === cat.nombre ? 'opacity-90' : 'text-gray-500 dark:text-dark-subtle'}`}>
              {cat.nombre}
            </h3>
            <p className="mt-1 text-lg sm:text-xl md:text-2xl font-semibold">{cat.cantidad}</p>
          </div>
        ))}
      </div>

      {productosUnicos.length === 0 || sucursales.length === 0 ? (
        <div className="bg-white dark:bg-dark-elevated rounded-lg shadow-sm border border-gray-200 dark:border-dark-border p-6 text-center">
          <p className="text-gray-500 dark:text-dark-muted">
            {sucursales.length === 0
              ? "Cargando sucursales..."
              : !isAdmin && !isUserMatriz() && user?.sucursal
              ? `No se encontraron productos para la sucursal ${getSucursalNombre(
                  parseInt(user.sucursal)
                )} con los filtros seleccionados.`
              : "No se encontraron productos con los filtros seleccionados."}
          </p>
        </div>
      ) : (
        <>
          {/* Cards para móviles */}
          {renderMobileCards()}

          {/* Tabla optimizada para desktop - especialmente para 1366x768 */}
          <div className="hidden sm:block bg-white dark:bg-dark-elevated rounded-lg shadow-sm border border-gray-200 dark:border-dark-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-dark-border">
                <thead className="bg-gray-50 dark:bg-dark-surface">
                  <tr>
                    <th
                      scope="col"
                      className="px-3 py-2 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider min-w-[200px]"
                    >
                      código
                    </th>

                    <th
                      scope="col"
                      className="px-3 py-2 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider min-w-[140px]"
                    >
                      Inventario
                    </th>

                    <th
                      scope="col"
                      className="px-3 py-2 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider min-w-[80px]"
                    >
                      Precio
                    </th>

                    <th
                      scope="col"
                      className="px-3 py-2 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider min-w-[100px] hidden xl:table-cell"
                    >
                      Costo
                    </th>

                    <th
                      scope="col"
                      className="px-3 py-2 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider min-w-[120px] hidden lg:table-cell"
                    >
                      Categoría
                    </th>

                    <th
                      scope="col"
                      className="px-3 py-2 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider min-w-[80px]"
                    >
                      Estado
                    </th>

                    <th
                      scope="col"
                      className="px-3 py-2 text-right text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider min-w-[140px]"
                    >
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-dark-elevated divide-y divide-gray-200 dark:divide-dark-border">
                  {productosPaginados.map((producto) => {
                    const grupoProductos =
                      gruposVisuales[producto.nombre.toLowerCase().trim()];

                    const stockMostrar = getStockParaMostrar(producto);

                    const inventarioMostrar =
                      !isAdmin && !isUserMatriz() && user?.sucursal
                        ? producto.inventarios?.find(
                            (inv) => inv.id_sucursal === parseInt(user.sucursal)
                          )
                        : producto.inventarios?.[
                            producto.inventarios.length - 1
                          ];

                    return (
                      <tr
                        key={producto.id_producto}
                        className={`hover:bg-gray-50 dark:hover:bg-dark-hover ${
                          !producto.activo ? "bg-yellow-50 dark:bg-yellow-900/10" : ""
                        }`}
                      >
                        <td className="px-3 py-2 text-sm">
                          <div>
                            <div
                              className="font-medium text-blue-600 hover:text-blue-800 cursor-pointer truncate max-w-[180px]"
                              title={`${producto.nombre} - Click para ver existencias`}
                              onClick={() => {
                                setProductoExistencias(producto);
                                setShowExistenciasModal(true);
                              }}
                            >
                              {producto.nombre}
                            </div>
                            <div className="text-xs text-gray-500 dark:text-dark-muted">
                              {grupoProductos.length > 1
                                ? `${grupoProductos.length} productos`
                                : `Min: ${producto.stock_minimo || 0}`}
                            </div>
                            <div className="text-xs text-gray-400 dark:text-dark-muted xl:hidden">
                              {producto.unidadMedida?.unidad || "-"}
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-2 text-sm">
                          {grupoProductos.length > 1 ||
                          isAdmin ||
                          isUserMatriz() ? (
                            <div className="space-y-1">
                              {(() => {
                                const consolidado: { [key: string]: number } =
                                  {};

                                grupoProductos.forEach((prod) => {
                                  (prod.inventarios || []).forEach((inv) => {
                                    const nombre = getSucursalNombre(
                                      inv.id_sucursal
                                    );
                                    const stock =
                                      parseFloat(
                                        String(inv.stock || inv.cantidad || 0)
                                      ) || 0;
                                    if (!consolidado[nombre])
                                      consolidado[nombre] = 0;
                                    consolidado[nombre] += stock;
                                  });
                                });

                                let sucursalesAMostrar;

                                if (
                                  sucursalFilter !== "all" &&
                                  (isAdmin || isUserMatriz())
                                ) {
                                  sucursalesAMostrar = Object.entries(
                                    consolidado
                                  ).filter(
                                    ([nombre]) =>
                                      nombre.toLowerCase().trim() ===
                                      sucursalFilter.toLowerCase().trim()
                                  );
                                } else if (isAdmin || isUserMatriz()) {
                                  sucursalesAMostrar =
                                    Object.entries(consolidado);
                                } else {
                                  sucursalesAMostrar = Object.entries(
                                    consolidado
                                  ).slice(0, 2);
                                }

                                return sucursalesAMostrar.map(
                                  ([nombre, total]) => (
                                    <div
                                      key={nombre}
                                      className="flex items-start justify-between text-xs mb-1"
                                    >
                                      <span className="text-gray-600 dark:text-dark-subtle max-w-[100px] text-xs leading-tight mr-1">
                                        {(() => {
                                          if (nombre.length > 12) {
                                            const palabras = nombre.split(" ");
                                            if (palabras.length >= 2) {
                                              return (
                                                <>
                                                  {palabras[0]}
                                                  <br />
                                                  {palabras.slice(1).join(" ")}:
                                                </>
                                              );
                                            }
                                          }
                                          return `${nombre}:`;
                                        })()}
                                      </span>
                                      <span
                                        className={`font-medium px-1 py-0.5 rounded text-xs ml-1 flex-shrink-0 ${
                                          total <= (producto.stock_minimo || 0)
                                            ? "text-red-700 bg-red-100"
                                            : "text-green-700 bg-green-100"
                                        }`}
                                      >
                                        {total}
                                      </span>
                                    </div>
                                  )
                                );
                              })()}
                            </div>
                          ) : (
                            <span
                              className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                                stockMostrar <= (producto.stock_minimo || 0)
                                  ? "bg-red-100 text-red-800"
                                  : "bg-green-100 text-green-800"
                              }`}
                            >
                              {stockMostrar}
                            </span>
                          )}
                        </td>

                        <td className="px-3 py-2 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-dark-text">
                          ${producto.precio_venta}
                        </td>

                        <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-500 dark:text-dark-muted hidden xl:table-cell">
                          ${producto.costo}
                        </td>

                        <td className="px-3 py-2 text-sm text-gray-500 dark:text-dark-muted hidden lg:table-cell">
                          <div
                            className="truncate max-w-[100px]"
                            title={producto.categoria?.nombre || "-"}
                          >
                            {producto.categoria?.nombre || "-"}
                          </div>
                        </td>

                        <td className="px-3 py-2 whitespace-nowrap text-sm">
                          <span
                            className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                              producto.activo
                                ? "bg-green-100 text-green-800"
                                : "bg-yellow-100 text-yellow-800"
                            }`}
                          >
                            {producto.activo ? "Activo" : "Inactivo"}
                          </span>
                        </td>

                        {/* Acciones compactas */}
                        <td className="px-3 py-2 text-right text-sm">
                          <div className="flex justify-end space-x-1">
                            {isAdmin && producto.activo && (
                              <button
                                onClick={() => {
                                  onEdit(
                                    producto,
                                    sucursalFilter !== "all"
                                      ? sucursalFilter
                                      : undefined
                                  );
                                }}
                                className="px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                                title="Editar producto"
                              >
                                Editar
                              </button>
                            )}
                            {producto.activo && (
                              <button
                                onClick={() => onInventario(producto, sucursales)}
                                className="px-2 py-1 text-xs font-medium text-green-700 hover:bg-green-50 rounded focus:outline-none focus:ring-1 focus:ring-green-500"
                                title="Gestionar inventario"
                              >
                                Stock
                              </button>
                            )}
                            {isAdmin && !producto.activo && (
                              <button
                                onClick={() => handleReactivar(producto)}
                                className="px-2 py-1 text-xs font-medium text-green-700 hover:bg-green-50 rounded focus:outline-none focus:ring-1 focus:ring-green-500"
                                title="Reactivar producto"
                              >
                                Reactivar
                              </button>
                            )}
                            {isAdmin && (
                              <button
                                onClick={() => handleDelete(producto)}
                                className="px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 rounded focus:outline-none focus:ring-1 focus:ring-red-500"
                                title={
                                  producto.activo
                                    ? "Desactivar producto"
                                    : "Eliminar producto"
                                }
                              >
                                {producto.activo ? "Desact." : "Elim."}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Componente de paginación */}
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={goToPage}
            itemsPerPage={15}
            totalItems={productosUnicos.length}
          />
        </>
      )}

      <ConfirmDialog
        isOpen={showDeleteDialog}
        title={
          productoToDelete?.activo
            ? "Desactivar Producto"
            : "Eliminar Producto Definitivamente"
        }
        message={
          productoToDelete?.activo
            ? `¿Está seguro que desea desactivar el producto "${productoToDelete?.nombre}"? El producto se marcará como inactivo y podrá eliminarlo definitivamente después.`
            : `¿Está seguro que desea eliminar DEFINITIVAMENTE el producto "${productoToDelete?.nombre}" de la base de datos? Esta acción NO se puede deshacer.`
        }
        onConfirm={confirmDelete}
        onCancel={() => setShowDeleteDialog(false)}
        confirmText={
          productoToDelete?.activo ? "Desactivar" : "Eliminar Definitivamente"
        }
        cancelText="Cancelar"
      />

      {/* Modal de existencias en otras sucursales */}
      <ExistenciasModal
        isOpen={showExistenciasModal}
        onClose={() => {
          setShowExistenciasModal(false);
          setProductoExistencias(null);
        }}
        producto={productoExistencias}
        sucursales={sucursales}
        getSucursalNombre={getSucursalNombre}
        userSucursalId={user?.sucursal ? parseInt(user.sucursal) : undefined}
      />
    </div>
  );
});

ProductosList.displayName = 'ProductosList';

export default ProductosList;