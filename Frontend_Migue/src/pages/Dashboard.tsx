import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import {
  CurrencyDollarIcon,
  ShoppingCartIcon,
  ExclamationCircleIcon,
  UserGroupIcon,
  UserPlusIcon,
  XMarkIcon,
  AdjustmentsHorizontalIcon,
  ArrowDownTrayIcon,
  ChartBarIcon,
  DocumentChartBarIcon,
  CubeIcon,
  ClipboardDocumentListIcon,
  DocumentTextIcon,
} from "@heroicons/react/24/outline";
import { useAuth } from "../hooks/useAuth";
import api from "../config/api";
import { formatInteger } from "../utils/numberFormatter";
import { showSuccess, showError, showWarning, showConfirm, showInfo } from '../utils/sweetAlert';

// Interfaces
interface Cliente {
  id_cliente: number;
  nombre: string;
  apellido?: string;
  apellidos?: string;
}

interface Sucursal {
  id_sucursal: number;
  nombre: string;
}

interface TipoPago {
  id_tipo_pago: number;
  tipo: string;
}

interface DetalleVenta {
  id_detalle_venta: number;
  id_producto: number;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
  producto?: {
    id_producto: number;
    nombre: string;
    descripcion?: string;
  };
}

interface Venta {
  id_venta: number;
  id_cliente: number;
  id_sucursal: number;
  fecha: string;
  total: number;
  id_tipo_pago: number;
  observaciones: string | null;
  estado: "pendiente" | "completada" | "cancelada" | "cotizacion";
  cliente_frecuente: boolean;
  descuento: number | null;
  total_manual: number | null;

  // Relaciones
  cliente: Cliente;
  sucursal: Sucursal;
  tipoPago: TipoPago;
  detalles: DetalleVenta[];
}

// Servicios para cada endpoint
const servicios = {
  ventas: {
    getAll: () => api.get("/ventas").then((res) => res.data),
    getPorMes: () => api.get("/ventas/por-mes").then((res) => res.data),
    getPorCategoria: () =>
      api.get("/ventas/por-categoria").then((res) => res.data),
    deleteVenta: (id) => api.delete(`/ventas/${id}`).then((res) => res.data),
  },
  productos: {
    getAll: () => api.get("/productos").then((res) => res.data),
    getBajoStock: () =>
      api.get("/productos/bajo-stock").then((res) => res.data),
  },
  pedidos: {
    getAll: () => api.get("/pedidos").then((res) => res.data),
    getPendientes: () => api.get("/pedidos/pendientes").then((res) => res.data),
  },
  clientes: {
    getAll: () => api.get("/clientes").then((res) => res.data),
    getActivos: () => api.get("/clientes/activos").then((res) => res.data),
  },
  inventario: {
    getMovimientos: () =>
      api.get("/movimientos-inventario").then((res) => res.data),
  },
  sucursales: {
    getAll: () => api.get("/sucursales").then((res) => res.data),
  },
  tiposPago: {
    getAll: () => api.get("/tipos-pago").then((res) => res.data),
  },
};

// Ya no usamos datos ficticios - solo datos reales de ventas

// Constante para definir la longitud mínima de la contraseña
const MIN_PASSWORD_LENGTH = 8;

export default function CombinedAdminDashboard() {
  const { isAdmin, user } = useAuth();
  const queryClient = useQueryClient();

  // Estado para cambiar entre vistas
  const [currentView, setCurrentView] = useState("dashboard"); // 'dashboard' o 'sales-report'

  // Estados del Dashboard
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    nombre: "",
    email: "",
    password: "",
    rol: "vendedor",
    sucursal: "",
    activo: true,
  });
  const [validationErrors, setValidationErrors] = useState({});
  const [message, setMessage] = useState({ type: "", text: "" });

  // Estado para la pestaña de ventas (completadas o pendientes)
  const [ventasTab, setVentasTab] = useState<'completadas' | 'pendientes'>('completadas');

  // Estados del Reporte de Ventas
  const [filteredVentas, setFilteredVentas] = useState<Venta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);


  // Filtros del reporte
  const [searchTerm, setSearchTerm] = useState("");
  const [dateRange, setDateRange] = useState({
    startDate: "",
    endDate: "",
  });
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sucursalFilter, setSucursalFilter] = useState<number | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  // Estado para ordenamiento
  const [sortConfig, setSortConfig] = useState<{
    key: string;
    direction: "ascending" | "descending";
  } | null>(null);

  // Consultas para obtener datos de la API
  const { data: ventasData, isLoading: loadingVentas } = useQuery({
    queryKey: ["ventas"],
    queryFn: servicios.ventas.getAll,
  });

  const { data: productosData, isLoading: loadingProductos } = useQuery({
    queryKey: ["productos"],
    queryFn: servicios.productos.getAll,
  });

  const { data: pedidosData, isLoading: loadingPedidos } = useQuery({
    queryKey: ["pedidos"],
    queryFn: servicios.pedidos.getAll,
  });

  const { data: clientesData, isLoading: loadingClientes } = useQuery({
    queryKey: ["clientes"],
    queryFn: servicios.clientes.getAll,
  });

  const { data: movimientosData, isLoading: loadingMovimientos } = useQuery({
    queryKey: ["movimientos-inventario"],
    queryFn: servicios.inventario.getMovimientos,
  });

  const { data: sucursalesData, isLoading: loadingSucursales } = useQuery({
    queryKey: ["sucursales"],
    queryFn: servicios.sucursales.getAll,
  });

  const { data: tiposPagoData, isLoading: loadingTiposPago } = useQuery({
    queryKey: ["tipos-pago"],
    queryFn: servicios.tiposPago.getAll,
  });

  // Función para cargar datos del reporte
  useEffect(() => {
    if (!isAdmin) {
      setError("No tienes permisos para acceder a esta sección");
      setLoading(false);
      return;
    }

    if (ventasData && sucursalesData && tiposPagoData) {
      setFilteredVentas(ventasData);
      setLoading(false);
    }
  }, [isAdmin, ventasData, sucursalesData, tiposPagoData]);


  // Aplicar filtros para el reporte
  useEffect(() => {
    if (!ventasData) return;

    let result = [...ventasData];

    // Filtrar por búsqueda
    if (searchTerm) {
      const termLower = searchTerm.toLowerCase();
      result = result.filter(
        (venta) =>
          venta.cliente.nombre.toLowerCase().includes(termLower) ||
          (venta.cliente.apellidos || venta.cliente.apellido || '').toLowerCase().includes(termLower) ||
          venta.id_venta.toString().includes(termLower) ||
          venta.detalles.some((detalle) =>
            detalle.producto?.nombre.toLowerCase().includes(termLower)
          )
      );
    }

    // Filtrar por rango de fechas
    if (dateRange.startDate && dateRange.endDate) {
      const start = new Date(dateRange.startDate);
      const end = new Date(dateRange.endDate);
      end.setHours(23, 59, 59);

      result = result.filter((venta) => {
        const ventaDate = new Date(venta.fecha);
        return ventaDate >= start && ventaDate <= end;
      });
    }

    // Filtrar por estado
    if (statusFilter !== "all") {
      result = result.filter((venta) => venta.estado === statusFilter);
    }

    // Filtrar por sucursal
    if (sucursalFilter) {
      result = result.filter((venta) => venta.id_sucursal === sucursalFilter);
    }

    // Aplicar ordenamiento
    if (sortConfig) {
      // Si hay configuración de ordenamiento manual, usarla
      result.sort((a, b) => {
        let aValue;
        let bValue;

        switch (sortConfig.key) {
          case "fecha":
            aValue = new Date(a.fecha).getTime();
            bValue = new Date(b.fecha).getTime();
            break;
          case "cliente":
            aValue = `${a.cliente.nombre} ${a.cliente.apellidos || a.cliente.apellido || ''}`.toLowerCase();
            bValue = `${b.cliente.nombre} ${b.cliente.apellidos || b.cliente.apellido || ''}`.toLowerCase();
            break;
          case "sucursal":
            aValue = a.sucursal.nombre.toLowerCase();
            bValue = b.sucursal.nombre.toLowerCase();
            break;
          case "total":
            aValue = a.total;
            bValue = b.total;
            break;
          default:
            aValue = a[sortConfig.key as keyof Venta];
            bValue = b[sortConfig.key as keyof Venta];
        }

        if (aValue < bValue) {
          return sortConfig.direction === "ascending" ? -1 : 1;
        }
        if (aValue > bValue) {
          return sortConfig.direction === "ascending" ? 1 : -1;
        }
        return 0;
      });
    } else {
      // ORDENAMIENTO POR DEFECTO: más recientes primero
      result.sort((a, b) => {
        const fechaA = new Date(a.fecha).getTime();
        const fechaB = new Date(b.fecha).getTime();
        return fechaB - fechaA; // Orden descendente (más recientes primero)
      });
    }

    setFilteredVentas(result);
  }, [
    ventasData,
    searchTerm,
    dateRange,
    statusFilter,
    sucursalFilter,
    sortConfig,
  ]);

  // Función para generar HTML del reporte
const generateReportHTML = (ventasData: Venta[]) => {
  const estadisticas = calcularEstadisticas(ventasData);

  return `
    <!DOCTYPE html>
    <html>
    <head>
        <title>Reporte de Ventas - PROVEEDORA ELÉCTRICA - ${new Date().toLocaleDateString()}</title>
        <style>
            body { 
                font-family: Arial, sans-serif; 
                margin: 15px; 
                font-size: 10px; 
                background: linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%);
                line-height: 1.2;
            }
            .header { 
                position: relative;
                text-align: center; 
                margin-bottom: 15px; 
                border: 2px solid #e74c3c;
                border-radius: 8px;
                padding: 12px 10px 8px 10px;
                background: linear-gradient(135deg, #ffffff 0%, #f8f9fa 100%);
                box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
            }
            .company-name {
                font-size: 18px;
                font-weight: bold;
                color: #e74c3c;
                text-transform: uppercase;
                letter-spacing: 0.5px;
                margin: 0 0 3px 0;
                text-shadow: 1px 1px 2px rgba(0,0,0,0.1);
            }
            .company-subtitle {
                font-size: 10px;
                color: #27ae60;
                font-weight: bold;
                margin: 0 0 5px 0;
            }
            .header h1 { 
                margin: 5px 0 3px 0; 
                font-size: 14px; 
                color: #2c3e50;
                border-bottom: 1px solid #3498db;
                padding-bottom: 3px;
                display: inline-block;
            }
            .date-highlight {
                font-size: 11px;
                color: #2980b9;
                font-weight: bold;
                margin: 2px 0;
            }
            .stats-grid { 
                display: grid; 
                grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); 
                gap: 8px; 
                margin-bottom: 12px; 
            }
            .stat-card { 
                background: linear-gradient(135deg, #3498db 0%, #2980b9 100%); 
                color: white;
                padding: 8px; 
                border-radius: 6px; 
                text-align: center;
                box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            }
            .stat-value { 
                font-size: 14px; 
                font-weight: bold; 
                margin-bottom: 1px;
            }
            .stat-label { 
                font-size: 8px; 
                opacity: 0.9;
            }
            .tickets-table { 
                width: 100%; 
                border-collapse: collapse; 
                margin-bottom: 12px; 
                font-size: 8px;
                background: white;
                border-radius: 6px;
                overflow: hidden;
                box-shadow: 0 1px 3px rgba(0,0,0,0.05);
            }
            .tickets-table th, .tickets-table td { 
                border: 1px solid #ecf0f1; 
                padding: 4px; 
                text-align: left; 
                vertical-align: top;
            }
            .tickets-table th { 
                background: linear-gradient(135deg, #34495e 0%, #2c3e50 100%); 
                color: white;
                font-weight: bold; 
                font-size: 7px; 
                text-transform: uppercase;
                padding: 6px 4px;
            }
            .total-row { 
                background: linear-gradient(135deg, #e8f4fd 0%, #d6eaf8 100%); 
                font-weight: bold; 
            }
            .comparison { 
                background: linear-gradient(135deg, #fff3cd 0%, #ffeaa7 100%); 
                padding: 8px; 
                border-radius: 6px; 
                margin: 10px 0; 
                font-size: 9px;
                border-left: 3px solid #f39c12;
                box-shadow: 0 1px 3px rgba(0,0,0,0.05);
            }
            .comparison h3 {
                margin: 0 0 5px 0; 
                font-size: 11px; 
                color: #d68910;
            }
            .comparison-grid {
                display: grid; 
                grid-template-columns: 1fr 1fr; 
                gap: 15px;
            }
            .comparison p {
                margin: 1px 0;
            }
            .positive { color: #27ae60; font-weight: bold; }
            .negative { color: #e74c3c; font-weight: bold; }
            .bottom-stats {
                display: grid; 
                grid-template-columns: 1fr 1fr; 
                gap: 12px; 
                margin-bottom: 12px;
            }
            .bottom-stats > div {
                border: 1px solid #bdc3c7; 
                padding: 8px; 
                border-radius: 6px; 
                background: white;
            }
            .bottom-stats h4 {
                margin: 0 0 5px 0; 
                font-size: 10px; 
                color: #2c3e50;
            }
            .bottom-stats p {
                margin: 2px 0; 
                font-size: 9px;
            }
            .footer {
                margin-top: 15px;
                text-align: center;
                padding: 8px;
                border-top: 1px solid #e74c3c;
                background: linear-gradient(135deg, #f8f9fa 0%, #ffffff 100%);
                border-radius: 0 0 8px 8px;
                font-size: 8px;
                color: #7f8c8d;
            }
            .footer p {
                margin: 1px 0;
            }
            @media print {
                body { 
                    margin: 0; 
                    font-size: 8px; 
                    background: white; 
                }
                .header { 
                    margin-bottom: 10px; 
                    padding: 8px;
                }
                .company-name { font-size: 16px; }
                .header h1 { font-size: 12px; }
                .stat-value { font-size: 12px; }
                .stats-grid { gap: 6px; margin-bottom: 8px; }
                .comparison { margin: 8px 0; padding: 6px; }
                .tickets-table { margin-bottom: 8px; }
                .bottom-stats { gap: 8px; margin-bottom: 8px; }
                .footer { margin-top: 10px; padding: 6px; }
            }
        </style>
    </head>
    <body>
        <div class="header">
            <div class="company-name">PROVEEDORA ELÉCTRICA</div>
            <div class="company-subtitle">Material Eléctrico</div>
            <h1>Reporte de Ventas</h1>
            <p class="date-highlight">
                ${new Date().toLocaleDateString("es-ES", {
                  weekday: "long",
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
            </p>
            <p style="font-size: 9px; margin: 2px 0;">Periodo: ${dateRange.startDate || "Inicio"} - ${
    dateRange.endDate || "Fin"
  }</p>
        </div>

        <div class="stats-grid">
            <div class="stat-card">
                <div class="stat-value">${estadisticas.cantidadVentas}</div>
                <div class="stat-label">Ventas Realizadas</div>
            </div>
            <div class="stat-card">
                <div class="stat-value">${
                  estadisticas.cantidadCotizaciones
                }</div>
                <div class="stat-label">Cotizaciones</div>
            </div>
            <div class="stat-card">
                <div class="stat-value">$${estadisticas.totalVentasReal.toFixed(
                  2
                )}</div>
                <div class="stat-label">Total Real</div>
            </div>
        </div>

        <div class="comparison">
            <h3> Comparación de Ventas</h3>
            <div class="comparison-grid">
                <div>
                    <p><strong>Total Esperado:</strong> $${estadisticas.totalVentasEsperado.toFixed(
                      2
                    )}</p>
                    <p><strong>Total Real:</strong> $${estadisticas.totalVentasReal.toFixed(
                      2
                    )}</p>
                </div>
                <div>
                    <p><strong>Descuentos:</strong> <span class="negative">-$${estadisticas.totalDescuentos.toFixed(
                      2
                    )}</span></p>
                    <p><strong>% Descuento:</strong> <span class="negative">${estadisticas.porcentajeDescuento.toFixed(
                      2
                    )}%</span></p>
                </div>
            </div>
        </div>

        <h3 style="margin: 8px 0 5px 0; font-size: 12px; color: #2c3e50;"> Detalle de Tickets</h3>
        <table class="tickets-table">
            <thead>
                <tr>
                    <th>Ticket</th>
                    <th>Cliente</th>
                    <th>Productos</th>
                    <th>Cant.</th>
                    <th>Pago</th>
                    <th>Estado</th>
                    <th>Subtotal</th>
                    <th>Desc.</th>
                    <th>Total</th>
                </tr>
            </thead>
            <tbody>
                ${ventasData
                  .map((venta) => {
                    const cliente = `${venta.cliente.nombre} ${venta.cliente.apellidos || venta.cliente.apellido || ''}`;

                    let subtotal = 0;
                    let cantidadTotal = 0;
                    if (venta.detalles && Array.isArray(venta.detalles)) {
                      subtotal = venta.detalles.reduce(
                        (sum, d) =>
                          sum + d.cantidad * Number(d.precio_unitario),
                        0
                      );
                      cantidadTotal = venta.detalles.reduce(
                        (sum, d) => sum + d.cantidad,
                        0
                      );
                    } else {
                      subtotal = Number(venta.total);
                    }

                    const descuentoVenta = subtotal - Number(venta.total);
                    const productos = venta.detalles
                      .map(
                        (d) =>
                          d.producto?.nombre || `Prod ${d.id_producto}`
                      )
                      .join(", ");

                    return `
                    <tr>
                        <td style="font-weight: bold; color: #2980b9;">#${
                          venta.id_venta
                        }</td>
                        <td style="max-width: 60px; font-size: 7px;">${cliente}</td>
                        <td style="max-width: 80px; font-size: 7px;">${productos}</td>
                        <td style="text-align: center;">${cantidadTotal}</td>
                        <td style="font-size: 7px;">${venta.tipoPago?.tipo.substring(0, 8) || "N/E"}</td>
                        <td>
                            <span style="padding: 1px 3px; border-radius: 2px; font-size: 6px; 
                                  background: ${
                                    venta.estado === "completada"
                                      ? "#d5f4e6"
                                      : venta.estado === "pendiente"
                                      ? "#fff3cd"
                                      : venta.estado === "cotizacion"
                                      ? "#cce5ff"
                                      : "#f8d7da"
                                  };
                                  color: ${
                                    venta.estado === "completada"
                                      ? "#155724"
                                      : venta.estado === "pendiente"
                                      ? "#856404"
                                      : venta.estado === "cotizacion"
                                      ? "#004085"
                                      : "#721c24"
                                  };">
                                ${venta.estado?.substring(0, 4) || "pend"}
                            </span>
                        </td>
                        <td style="text-align: right;">$${subtotal.toFixed(
                          2
                        )}</td>
                        <td class="${
                          descuentoVenta > 0 ? "negative" : ""
                        }" style="text-align: right; font-size: 7px;">
                          ${
                            descuentoVenta > 0
                              ? `-$${descuentoVenta.toFixed(2)}`
                              : "$0"
                          }
                        </td>
                        <td style="text-align: right; font-weight: bold;">$${Number(
                          venta.total
                        ).toFixed(2)}</td>
                    </tr>
                  `;
                  })
                  .join("")}
                <tr class="total-row">
                    <td colspan="6"><strong> TOTALES</strong></td>
                    <td style="text-align: right;"><strong>$${estadisticas.totalVentasEsperado.toFixed(
                      2
                    )}</strong></td>
                    <td class="negative" style="text-align: right;"><strong>-$${estadisticas.totalDescuentos.toFixed(
                      2
                    )}</strong></td>
                    <td style="text-align: right;"><strong>$${estadisticas.totalVentasReal.toFixed(
                      2
                    )}</strong></td>
                </tr>
            </tbody>
        </table>

        <div class="bottom-stats">
            <div>
                <h4> Ventas por Tipo de Pago</h4>
                ${Object.entries(estadisticas.ventasPorTipoPago)
                  .map(
                    ([tipo, total]) =>
                      `<p><strong>${tipo.substring(0, 12)}:</strong> <span class="positive">$${Number(
                        total
                      ).toFixed(2)}</span></p>`
                  )
                  .join("")}
            </div>
            <div>
                <h4> Ventas por Estado</h4>
                ${Object.entries(estadisticas.ventasPorEstado)
                  .map(
                    ([estado, cantidad]) =>
                      `<p><strong>${
                        estado.charAt(0).toUpperCase() + estado.slice(1, 8)
                      }:</strong> ${cantidad}</p>`
                  )
                  .join("")}
            </div>
        </div>

        <div class="footer">
            <p><strong>PROVEEDORA ELÉCTRICA</strong> - Material Eléctrico</p>
            <p>Reporte generado el ${new Date().toLocaleString(
              "es-ES"
            )} | Sistema de Ventas v2.0</p>
        </div>
    </body>
    </html>
  `;
};

  // Función para calcular estadísticas
  const calcularEstadisticas = (ventasData: Venta[]) => {
    const cantidadVentas = ventasData.filter(
      (v) => v.estado !== "cotizacion"
    ).length;
    const cantidadCotizaciones = ventasData.filter(
      (v) => v.estado === "cotizacion"
    ).length;

    let totalVentasEsperado = 0;
    let totalVentasReal = 0;

    ventasData.forEach((venta) => {
      if (venta.estado !== "cotizacion") {
        const noTieneDetalles = !venta.detalles || venta.detalles.length === 0;

        let subtotal: number;
        if (noTieneDetalles) {
          subtotal = Number(venta.total) || 0;
        } else {
          subtotal = venta.detalles.reduce(
            (sum, d) => sum + d.cantidad * Number(d.precio_unitario),
            0
          );
        }
        totalVentasEsperado += subtotal;
        totalVentasReal += Number(venta.total);
      }
    });

    const totalDescuentos = totalVentasEsperado - totalVentasReal;
    const porcentajeDescuento =
      totalVentasEsperado > 0
        ? (totalDescuentos / totalVentasEsperado) * 100
        : 0;
    const ticketPromedio =
      cantidadVentas > 0 ? totalVentasReal / cantidadVentas : 0;

    // Calcular ventas por tipo de pago
    const ventasPorTipoPago: { [key: string]: number } = {};
    ventasData.forEach((venta) => {
      if (venta.estado !== "cotizacion") {
        const tipo = venta.tipoPago?.tipo || "No especificado";
        ventasPorTipoPago[tipo] =
          (ventasPorTipoPago[tipo] || 0) + Number(venta.total);
      }
    });

    // Calcular ventas por estado
    const ventasPorEstado: { [key: string]: number } = {};
    ventasData.forEach((venta) => {
      ventasPorEstado[venta.estado] = (ventasPorEstado[venta.estado] || 0) + 1;
    });

    return {
      cantidadVentas,
      cantidadCotizaciones,
      totalVentasEsperado,
      totalVentasReal,
      totalDescuentos,
      porcentajeDescuento,
      ticketPromedio,
      ventasPorTipoPago,
      ventasPorEstado,
    };
  };

  // Exportar a PDF con el nuevo estilo
  const exportToPDF = () => {
    const htmlContent = generateReportHTML(filteredVentas);

    const printWindow = window.open("", "_blank");
    if (printWindow) {
      printWindow.document.write(htmlContent);
      printWindow.document.close();

      printWindow.onload = () => {
        setTimeout(() => {
          printWindow.print();
        }, 500);
      };
    }
  };

  // Función para manejar ordenamiento
  const requestSort = (key: string) => {
    let direction: "ascending" | "descending" = "ascending";

    if (
      sortConfig &&
      sortConfig.key === key &&
      sortConfig.direction === "ascending"
    ) {
      direction = "descending";
    }

    setSortConfig({ key, direction });
  };

  // Manejar cambios en el formulario del dashboard
  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData({
      ...formData,
      [name]: type === "checkbox" ? checked : value,
    });

    if (validationErrors[name]) {
      setValidationErrors({
        ...validationErrors,
        [name]: "",
      });
    }
  };

  // Validar formulario
  const validateForm = () => {
    const errors = {};

    if (formData.password.length < MIN_PASSWORD_LENGTH) {
      errors.password = `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres`;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(formData.email)) {
      errors.email = "Formato de email inválido";
    }

    if (!formData.nombre.trim()) {
      errors.nombre = "El nombre es requerido";
    }

    if (!formData.sucursal.trim()) {
      errors.sucursal = "La sucursal es requerida";
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Enviar formulario
  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage({ type: "", text: "" });

    if (!validateForm()) {
      setMessage({
        type: "error",
        text: "Por favor, corrige los errores en el formulario",
      });
      return;
    }

    try {
      const response = await api.post("/usuarios/register", formData);
      setMessage({
        type: "success",
        text: "Usuario creado exitosamente",
      });

      setFormData({
        nombre: "",
        email: "",
        password: "",
        rol: "vendedor",
        sucursal: "",
        activo: true,
      });

      setValidationErrors({});

      setTimeout(() => {
        setIsModalOpen(false);
        setMessage({ type: "", text: "" });
      }, 2000);
    } catch (error) {
      setMessage({
        type: "error",
        text: error.response?.data?.message || "Error al crear usuario",
      });
    }
  };

  // Función para eliminar una venta
  const handleDeleteVenta = async (ventaId) => {
    try {
      if (
        !await showConfirm("¿Estás seguro de que quieres eliminar esta venta?")
      ) {
        return;
      }

      await servicios.ventas.deleteVenta(ventaId);
      queryClient.invalidateQueries({ queryKey: ["ventas"] });
      await showSuccess("Venta eliminada con éxito");
    } catch (error) {

      await showError(
        "Error al eliminar la venta: " +
          (error.response?.data?.message || error.message)
      );
    }
  };

  // Funciones auxiliares
  const formatEstado = (estado: string) => {
    switch (estado) {
      case "completada":
        return "Completada";
      case "pendiente":
        return "Pendiente";
      case "cancelada":
        return "Cancelada";
      case "cotizacion":
        return "Cotización";
      default:
        return estado;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "completada":
        return "bg-green-100 text-green-800";
      case "pendiente":
        return "bg-yellow-100 text-yellow-800";
      case "cancelada":
        return "bg-red-100 text-red-800";
      case "cotizacion":
        return "bg-blue-100 text-blue-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  // Calcular resumen para el reporte
  const calcularResumen = () => {
    const totalVentas = filteredVentas.length;

    const totalMonto = filteredVentas.reduce((sum, venta) => {
      const noTieneDetalles = !venta.detalles || venta.detalles.length === 0;

      if (noTieneDetalles) {
        const total = typeof venta.total === "number"
          ? venta.total
          : parseFloat(String(venta.total)) || 0;
        return sum + total;
      }

      const ventaSubtotal = venta.detalles.reduce((ventaSum, detalle) => {
        const precio =
          typeof detalle.precio_unitario === "number"
            ? detalle.precio_unitario
            : parseFloat(String(detalle.precio_unitario)) || 0;

        const cantidad =
          typeof detalle.cantidad === "number"
            ? detalle.cantidad
            : parseInt(String(detalle.cantidad)) || 0;

        return ventaSum + precio * cantidad;
      }, 0);

      return sum + ventaSubtotal;
    }, 0);

    const ventasCompletadas = filteredVentas.filter(
      (v) => v.estado === "completada"
    ).length;
    const ventasPendientes = filteredVentas.filter(
      (v) => v.estado === "pendiente"
    ).length;
    const ventasCanceladas = filteredVentas.filter(
      (v) => v.estado === "cancelada"
    ).length;
    const cotizaciones = filteredVentas.filter(
      (v) => v.estado === "cotizacion"
    ).length;

    return {
      totalVentas,
      totalMonto,
      ventasCompletadas,
      ventasPendientes,
      ventasCanceladas,
      cotizaciones,
    };
  };

  // Indicador de carga
  if (
    loadingVentas ||
    loadingProductos ||
    loadingPedidos ||
    loadingClientes ||
    loadingMovimientos ||
    loadingSucursales ||
    loadingTiposPago
  ) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-lg font-medium text-gray-500 dark:text-dark-muted">
          Cargando datos...
        </div>
      </div>
    );
  }

  // Mostrar error
  if (error) {
    return (
      <div className="bg-red-50 dark:bg-red-900/20 p-4 rounded-md">
        <div className="flex">
          <div className="flex-shrink-0">
            <svg
              className="h-5 w-5 text-red-400"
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

  // Calcular KPIs para el dashboard
  const ventasTotales = calcularVentasTotales(ventasData || []);
  const pedidosPendientes = contarPedidosPendientes(pedidosData || []);
  const productosBajoStock = contarProductosBajoStock(productosData || []);
  const clientesActivos = contarClientesActivos(clientesData || []);

  const kpis = [
    {
      name: "Ventas Totales",
      value: formatInteger(ventasTotales),
      change: "+5.2%",
      icon: <CurrencyDollarIcon className="h-6 w-6 text-white" />,
      color: "bg-blue-500",
    },
    {
      name: "Pedidos Pendientes",
      value: pedidosPendientes.toString(),
      change: "-2.1%",
      icon: <ShoppingCartIcon className="h-6 w-6 text-white" />,
      color: "bg-yellow-500",
    },
    {
      name: "Stock Bajo",
      value: productosBajoStock.toString(),
      change: "+1.5%",
      icon: <ExclamationCircleIcon className="h-6 w-6 text-white" />,
      color: "bg-red-500",
    },
    {
      name: "Clientes Activos",
      value: clientesActivos.toString(),
      change: "+8.3%",
      icon: <UserGroupIcon className="h-6 w-6 text-white" />,
      color: "bg-green-500",
    },
  ];

  // Preparar datos para gráficos
  const ventasPorCategoria = prepararDatosVentasPorCategoria(
    ventasData || [],
    productosData || [],
    ventasTab
  );
  const actividadReciente = prepararActividadReciente(
    ventasData || [],
    movimientosData || [],
    pedidosData || [],
    clientesData || [],
    productosData || []
  );

  const resumen = calcularResumen();

  // RENDERIZADO PRINCIPAL
  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header con navegación entre vistas */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-gray-900 dark:text-dark-text">
            {currentView === "dashboard"
              ? "Vista de Administración"
              : "Reporte de Ventas"}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
            {currentView === "dashboard"
              ? "Vista general de las operaciones de la empresa"
              : "Análisis detallado de ventas y rendimiento con notas editables"}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {/* Botones de navegación entre vistas */}
          <button
            onClick={() => setCurrentView("dashboard")}
            className={`inline-flex items-center px-3 sm:px-4 py-2 border text-xs sm:text-sm font-medium rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 ${
              currentView === "dashboard"
                ? "border-transparent text-white bg-primary-600 hover:bg-primary-700"
                : "border-gray-300 text-gray-700 bg-white hover:bg-gray-50 dark:border-dark-border dark:text-dark-subtle dark:bg-dark-elevated dark:hover:bg-dark-hover"
            }`}
          >
            <ChartBarIcon className="h-4 w-4 sm:h-5 sm:w-5 sm:mr-2" />
            <span className="hidden sm:inline">Resumen</span>
          </button>

          <button
            onClick={() => setCurrentView("sales-report")}
            className={`inline-flex items-center px-3 sm:px-4 py-2 border text-xs sm:text-sm font-medium rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 ${
              currentView === "sales-report"
                ? "border-transparent text-white bg-primary-600 hover:bg-primary-700"
                : "border-gray-300 text-gray-700 bg-white hover:bg-gray-50 dark:border-dark-border dark:text-dark-subtle dark:bg-dark-elevated dark:hover:bg-dark-hover"
            }`}
          >
            <DocumentChartBarIcon className="h-4 w-4 sm:h-5 sm:w-5 sm:mr-2" />
            <span className="hidden sm:inline">Reporte de Ventas</span>
          </button>

          {/* Botón para añadir usuario - solo visible para administradores en dashboard */}
          {isAdmin && currentView === "dashboard" && (
            <button
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center px-3 sm:px-4 py-2 border border-transparent rounded-md shadow-sm text-xs sm:text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
            >
              <UserPlusIcon className="h-4 w-4 sm:h-5 sm:w-5 sm:mr-2" aria-hidden="true" />
              <span className="hidden sm:inline">Añadir Usuario</span>
            </button>
          )}

          {/* Botones para reporte de ventas */}
          {currentView === "sales-report" && (
            <>
              <button
                onClick={() => setShowFilters(!showFilters)}
                className="inline-flex items-center px-3 sm:px-4 py-2 border border-gray-300 text-xs sm:text-sm font-medium rounded-md shadow-sm text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 dark:border-dark-border dark:text-dark-subtle dark:bg-dark-elevated dark:hover:bg-dark-hover"
              >
                <AdjustmentsHorizontalIcon className="h-4 w-4 sm:h-5 sm:w-5 sm:mr-2" />
                <span className="hidden sm:inline">Filtros</span>
              </button>

              <button
                onClick={exportToPDF}
                className="inline-flex items-center px-3 sm:px-4 py-2 border border-transparent text-xs sm:text-sm font-medium rounded-md shadow-sm text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
              >
                <ArrowDownTrayIcon className="h-4 w-4 sm:h-5 sm:w-5 sm:mr-2" />
                <span className="hidden sm:inline">Exportar PDF</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* VISTA DASHBOARD */}
      {currentView === "dashboard" && (
        <>
          {/* Modal para registro de usuario */}
          {isModalOpen && (
            <div className="fixed inset-0 bg-gray-600 bg-opacity-50 dark:bg-black dark:bg-opacity-60 overflow-y-auto h-full w-full flex items-center justify-center z-50 p-4">
              <div className="relative bg-white dark:bg-dark-elevated rounded-lg shadow-lg p-4 sm:p-6 md:p-8 max-w-md w-full">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-xl font-bold text-gray-900 dark:text-dark-text">
                    Registrar Nuevo Usuario
                  </h2>
                  <button
                    className="text-gray-500 hover:text-gray-700 dark:text-dark-muted dark:hover:text-dark-subtle"
                    onClick={() => setIsModalOpen(false)}
                  >
                    <XMarkIcon className="h-6 w-6" />
                  </button>
                </div>

                {message.text && (
                  <div
                    className={`mb-4 p-3 rounded ${
                      message.type === "success"
                        ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                        : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                    }`}
                  >
                    {message.text}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="nombre"
                      className="block text-sm font-medium text-gray-700 dark:text-dark-subtle"
                    >
                      Nombre
                    </label>
                    <input
                      type="text"
                      id="nombre"
                      name="nombre"
                      value={formData.nombre}
                      onChange={handleInputChange}
                      required
                      className={`mt-1 block w-full rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text ${
                        validationErrors.nombre
                          ? "border-red-300"
                          : "border-gray-300 dark:border-dark-border"
                      }`}
                    />
                    {validationErrors.nombre && (
                      <p className="mt-1 text-sm text-red-600">
                        {validationErrors.nombre}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="email"
                      className="block text-sm font-medium text-gray-700 dark:text-dark-subtle"
                    >
                      Email
                    </label>
                    <input
                      type="email"
                      id="email"
                      name="email"
                      value={formData.email}
                      onChange={handleInputChange}
                      required
                      className={`mt-1 block w-full rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text ${
                        validationErrors.email
                          ? "border-red-300"
                          : "border-gray-300 dark:border-dark-border"
                      }`}
                    />
                    {validationErrors.email && (
                      <p className="mt-1 text-sm text-red-600">
                        {validationErrors.email}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="password"
                      className="block text-sm font-medium text-gray-700 dark:text-dark-subtle"
                    >
                      Contraseña
                    </label>
                    <input
                      type="password"
                      id="password"
                      name="password"
                      value={formData.password}
                      onChange={handleInputChange}
                      required
                      className={`mt-1 block w-full rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text ${
                        validationErrors.password
                          ? "border-red-300"
                          : "border-gray-300 dark:border-dark-border"
                      }`}
                    />
                    {validationErrors.password && (
                      <p className="mt-1 text-sm text-red-600">
                        {validationErrors.password}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-gray-500 dark:text-dark-muted">
                      La contraseña debe tener al menos {MIN_PASSWORD_LENGTH}{" "}
                      caracteres.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="rol"
                      className="block text-sm font-medium text-gray-700 dark:text-dark-subtle"
                    >
                      Rol
                    </label>
                    <select
                      id="rol"
                      name="rol"
                      value={formData.rol}
                      onChange={handleInputChange}
                      required
                      className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 bg-white dark:bg-dark-input dark:border-dark-border text-gray-900 dark:text-dark-text"
                    >
                      <option value="admin">Administrador</option>
                      <option value="vendedor">Vendedor</option>
                      <option value="inventario">Inventario</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="sucursal"
                      className="block text-sm font-medium text-gray-700 dark:text-dark-subtle"
                    >
                      Sucursal
                    </label>
                    <input
                      type="text"
                      id="sucursal"
                      name="sucursal"
                      value={formData.sucursal}
                      onChange={handleInputChange}
                      required
                      className={`mt-1 block w-full rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text ${
                        validationErrors.sucursal
                          ? "border-red-300"
                          : "border-gray-300 dark:border-dark-border"
                      }`}
                    />
                    {validationErrors.sucursal && (
                      <p className="mt-1 text-sm text-red-600">
                        {validationErrors.sucursal}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center">
                    <input
                      type="checkbox"
                      id="activo"
                      name="activo"
                      checked={formData.activo}
                      onChange={handleInputChange}
                      className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-gray-300 dark:border-dark-border rounded"
                    />
                    <label
                      htmlFor="activo"
                      className="ml-2 block text-sm text-gray-700 dark:text-dark-subtle"
                    >
                      Usuario activo
                    </label>
                  </div>

                  <div className="pt-4">
                    <button
                      type="submit"
                      className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-indigo-600 text-base font-medium text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                    >
                      Registrar Usuario
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* KPIs */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {kpis.map((kpi) => (
              <div
                key={kpi.name}
                className="relative overflow-hidden rounded-lg bg-white dark:bg-dark-elevated px-4 pt-5 pb-12 shadow sm:px-6 sm:pt-6"
              >
                <dt>
                  <div className={`absolute rounded-md ${kpi.color} p-3`}>
                    {kpi.icon}
                  </div>
                  <p className="ml-16 truncate text-sm font-medium text-gray-500 dark:text-dark-muted">
                    {kpi.name}
                  </p>
                </dt>
                <dd className="ml-16 flex items-baseline pb-6 sm:pb-7">
                  <p className="text-2xl font-semibold text-gray-900 dark:text-dark-text">
                    {kpi.value}
                  </p>
                  <p
                    className={`ml-2 flex items-baseline text-sm font-semibold ${
                      kpi.change.startsWith("+")
                        ? "text-green-600"
                        : "text-red-600"
                    }`}
                  >
                    {kpi.change}
                    {kpi.change.startsWith("+") ? (
                      <span className="sr-only">Incremento</span>
                    ) : (
                      <span className="sr-only">Decremento</span>
                    )}
                  </p>
                </dd>
              </div>
            ))}
          </div>

          {/* Gráfica de Ventas por Categoría */}
          <div className="bg-white dark:bg-dark-surface shadow rounded-lg p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-4">
              <h2 className="text-base sm:text-lg font-medium text-gray-900 dark:text-dark-text mb-3 sm:mb-0">
                Ventas Totales por Categoría
              </h2>

              {/* Pestañas para cambiar entre completadas y pendientes */}
              <div className="inline-flex rounded-lg border border-gray-200 dark:border-dark-border bg-gray-50 dark:bg-dark-hover p-1">
                <button
                  onClick={() => setVentasTab('completadas')}
                  className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                    ventasTab === 'completadas'
                      ? 'bg-white dark:bg-dark-elevated text-primary-700 shadow-sm'
                      : 'text-gray-500 dark:text-dark-muted hover:text-gray-700 dark:hover:text-dark-subtle'
                  }`}
                >
                  Completadas
                </button>
                <button
                  onClick={() => setVentasTab('pendientes')}
                  className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                    ventasTab === 'pendientes'
                      ? 'bg-white dark:bg-dark-elevated text-primary-700 shadow-sm'
                      : 'text-gray-500 dark:text-dark-muted hover:text-gray-700 dark:hover:text-dark-subtle'
                  }`}
                >
                  Pendientes
                </button>
              </div>
            </div>

            {ventasPorCategoria && ventasPorCategoria.length > 0 ? (
              <div className="h-64 sm:h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={ventasPorCategoria}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis
                      dataKey="name"
                      angle={-45}
                      textAnchor="end"
                      height={80}
                      style={{ fontSize: '12px' }}
                    />
                    <YAxis
                      tickFormatter={(value) => `$${value.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                      style={{ fontSize: '12px' }}
                    />
                    <Tooltip
                      formatter={(value) => [`$${Number(value).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 'Total Ventas']}
                      labelStyle={{ fontWeight: 'bold' }}
                    />
                    <Legend
                      wrapperStyle={{ paddingTop: '10px' }}
                      formatter={() => 'Total de Ventas'}
                    />
                    <Bar
                      dataKey="ventas"
                      fill={ventasTab === 'completadas' ? '#10B981' : '#F59E0B'}
                      radius={[8, 8, 0, 0]}
                      label={{
                        position: 'top',
                        formatter: (value) => `$${Number(value).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                        fontSize: 11
                      }}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-64 sm:h-80 flex items-center justify-center">
                <div className="text-center">
                  <ChartBarIcon className="mx-auto h-12 w-12 text-gray-400 dark:text-dark-muted" />
                  <h3 className="mt-2 text-sm font-medium text-gray-900 dark:text-dark-text">No hay datos de ventas</h3>
                  <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted">
                    {ventasTab === 'completadas'
                      ? 'Las ventas completadas se mostrarán aquí agrupadas por categoría.'
                      : 'Las ventas pendientes se mostrarán aquí agrupadas por categoría.'}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Lista de Ventas con opción para eliminar */}
          {isAdmin && (
            <div className="bg-white dark:bg-dark-surface rounded-lg shadow p-4 sm:p-6">
              <h2 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-dark-text mb-4">
                Ventas Recientes
              </h2>
              {ventasData && ventasData.length > 0 ? (
                <div className="overflow-x-auto -mx-4 sm:mx-0">
                  <table className="min-w-full divide-y divide-gray-200 dark:divide-dark-border">
                    <thead className="bg-gray-50 dark:bg-dark-hover">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                          ID
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                          Cliente
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                          Fecha
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                          Total
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                          Estado
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                          Acciones
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white dark:bg-dark-surface divide-y divide-gray-200 dark:divide-dark-border">
                      {ventasData
                        .sort(
                          (a, b) =>
                            new Date(b.fecha).getTime() -
                            new Date(a.fecha).getTime()
                        )
                        .slice(0, 10)
                        .map((venta) => (
                          <tr key={venta.id_venta} className="hover:bg-gray-50 dark:hover:bg-dark-hover">
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-dark-text">
                              #{venta.id_venta}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-dark-muted">
                              {typeof venta.cliente === "object"
                                ? `${venta.cliente.nombre} ${venta.cliente.apellidos || venta.cliente.apellido || ''}`
                                : venta.cliente}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-dark-muted">
                              {new Date(venta.fecha).toLocaleDateString('es-MX', {  })}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-dark-text">
                              $
                              {typeof venta.total === "number"
                                ? venta.total.toFixed(2)
                                : parseFloat(String(venta.total)).toFixed(2)}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span
                                className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full
                              ${
                                venta.estado === "completada"
                                  ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
                                  : venta.estado === "pendiente"
                                  ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400"
                                  : "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400"
                              }`}
                              >
                                {venta.estado}
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                              <button
                                onClick={() =>
                                  handleDeleteVenta(venta.id_venta)
                                }
                                className="text-red-600 hover:text-red-900"
                              >
                                Eliminar
                              </button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-gray-500 dark:text-dark-muted text-center py-4">
                  No hay ventas para mostrar
                </p>
              )}
            </div>
          )}

          {/* Actividad Reciente */}
          <div className="bg-white dark:bg-dark-surface rounded-lg shadow p-4 sm:p-6">
            <h2 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-dark-text mb-4">
              Actividad Reciente
            </h2>
            {actividadReciente.length === 0 ? (
              <p className="text-gray-500 dark:text-dark-muted text-center py-4">
                No hay actividad reciente para mostrar
              </p>
            ) : (
              <div className="space-y-4">
                {actividadReciente.map((activity, index) => (
                  <div key={index} className="flex items-start space-x-3">
                    <div className="flex-shrink-0">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center ${
                          activity.tipo === "venta"
                            ? "bg-blue-100 dark:bg-blue-900/30"
                            : activity.tipo === "movimiento"
                            ? "bg-purple-100 dark:bg-purple-900/30"
                            : activity.tipo === "pedido"
                            ? "bg-yellow-100 dark:bg-yellow-900/30"
                            : activity.tipo === "cliente"
                            ? "bg-green-100 dark:bg-green-900/30"
                            : activity.tipo === "producto"
                            ? "bg-red-100 dark:bg-red-900/30"
                            : "bg-indigo-100 dark:bg-indigo-900/30"
                        }`}
                      >
                        {activity.tipo === "venta" ? (
                          <ShoppingCartIcon className="h-5 w-5 text-blue-600" />
                        ) : activity.tipo === "movimiento" ? (
                          <DocumentTextIcon className="h-5 w-5 text-purple-600" />
                        ) : activity.tipo === "pedido" ? (
                          <ClipboardDocumentListIcon className="h-5 w-5 text-yellow-600" />
                        ) : activity.tipo === "cliente" ? (
                          <UserGroupIcon className="h-5 w-5 text-green-600" />
                        ) : activity.tipo === "producto" ? (
                          <CubeIcon className="h-5 w-5 text-red-600" />
                        ) : (
                          <ChartBarIcon className="h-5 w-5 text-indigo-600" />
                        )}
                      </div>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-900 dark:text-dark-text">
                        {activity.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* VISTA REPORTE DE VENTAS */}
      {currentView === "sales-report" && (
        <>
          {/* Sección de filtros */}
          {showFilters && (
            <div className="bg-white dark:bg-dark-surface shadow rounded-lg p-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Buscar
                  </label>
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                    placeholder="Cliente, producto, ID..."
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Fecha inicial
                  </label>
                  <input
                    type="date"
                    value={dateRange.startDate}
                    onChange={(e) =>
                      setDateRange({ ...dateRange, startDate: e.target.value })
                    }
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Fecha final
                  </label>
                  <input
                    type="date"
                    value={dateRange.endDate}
                    onChange={(e) =>
                      setDateRange({ ...dateRange, endDate: e.target.value })
                    }
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Estado
                  </label>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  >
                    <option value="all">Todos</option>
                    <option value="pendiente">Pendientes</option>
                    <option value="completada">Completadas</option>
                    <option value="cancelada">Canceladas</option>
                    <option value="cotizacion">Cotizaciones</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Sucursal
                  </label>
                  <select
                    value={sucursalFilter || ""}
                    onChange={(e) =>
                      setSucursalFilter(
                        e.target.value ? Number(e.target.value) : null
                      )
                    }
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  >
                    <option value="">Todas</option>
                    {sucursalesData?.map((sucursal) => (
                      <option
                        key={sucursal.id_sucursal}
                        value={sucursal.id_sucursal}
                      >
                        {sucursal.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-4 flex justify-end">
                  <button
                    onClick={() => {
                      setSearchTerm("");
                      setDateRange({ startDate: "", endDate: "" });
                      setStatusFilter("all");
                      setSucursalFilter(null);
                    }}
                    className="text-sm text-primary-600 hover:text-primary-800"
                  >
                    🧹 Limpiar filtros
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Tarjetas de resumen mejoradas */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 sm:gap-4">
            <div className="bg-gradient-to-r from-blue-500 to-blue-600 text-white shadow rounded-lg p-3 sm:p-4">
              <h3 className="text-xs sm:text-sm font-medium opacity-90">Total Ventas</h3>
              <p className="mt-1 text-lg sm:text-2xl font-semibold">
                {resumen.totalVentas}
              </p>
            </div>

            <div className="bg-gradient-to-r from-green-500 to-green-600 text-white shadow rounded-lg p-3 sm:p-4">
              <h3 className="text-xs sm:text-sm font-medium opacity-90">Monto Total</h3>
              <p className="mt-1 text-lg sm:text-2xl font-semibold">
                ${resumen.totalMonto.toFixed(2)}
              </p>
            </div>

            <div className="bg-gradient-to-r from-emerald-500 to-emerald-600 text-white shadow rounded-lg p-3 sm:p-4">
              <h3 className="text-xs sm:text-sm font-medium opacity-90">Completadas</h3>
              <p className="mt-1 text-lg sm:text-2xl font-semibold">
                {resumen.ventasCompletadas}
              </p>
            </div>

            <div className="bg-gradient-to-r from-yellow-500 to-yellow-600 text-white shadow rounded-lg p-3 sm:p-4">
              <h3 className="text-xs sm:text-sm font-medium opacity-90">Pendientes</h3>
              <p className="mt-1 text-lg sm:text-2xl font-semibold">
                {resumen.ventasPendientes}
              </p>
            </div>

            <div className="bg-gradient-to-r from-red-500 to-red-600 text-white shadow rounded-lg p-3 sm:p-4">
              <h3 className="text-xs sm:text-sm font-medium opacity-90">Canceladas</h3>
              <p className="mt-1 text-lg sm:text-2xl font-semibold">
                {resumen.ventasCanceladas}
              </p>
            </div>

            <div className="bg-gradient-to-r from-purple-500 to-purple-600 text-white shadow rounded-lg p-3 sm:p-4">
              <h3 className="text-xs sm:text-sm font-medium opacity-90">Cotizaciones</h3>
              <p className="mt-1 text-lg sm:text-2xl font-semibold">
                {resumen.cotizaciones}
              </p>
            </div>
          </div>

          {/* Tabla de ventas mejorada */}
          <div className="bg-white dark:bg-dark-surface shadow overflow-hidden rounded-md">
            <div className="px-4 py-3 bg-gray-50 dark:bg-dark-hover border-b border-gray-200 dark:border-dark-border">
              <h3 className="text-base sm:text-lg font-medium text-gray-900 dark:text-dark-text">
                Detalle de Ventas
              </h3>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
                Las notas de venta son editables. Los cambios notifican
                automáticamente al administrador.
              </p>
            </div>
            <div className="overflow-x-auto -mx-4 sm:mx-0">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-dark-border">
                <thead className="bg-gray-50 dark:bg-dark-hover">
                  <tr>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider cursor-pointer"
                      onClick={() => requestSort("cliente")}
                    >
                      Cliente
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider"
                    >
                      Productos
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider"
                    >
                      Cantidad
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider cursor-pointer"
                      onClick={() => requestSort("total")}
                    >
                      Total
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider cursor-pointer"
                      onClick={() => requestSort("fecha")}
                    >
                      Fecha
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider cursor-pointer"
                      onClick={() => requestSort("sucursal")}
                    >
                      Sucursal
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider"
                    >
                      Método de Pago
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider cursor-pointer"
                      onClick={() => requestSort("estado")}
                    >
                      Estado
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-dark-surface divide-y divide-gray-200 dark:divide-dark-border">
                  {filteredVentas.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-6 py-4 text-center text-sm text-gray-500 dark:text-dark-muted"
                      >
                        No hay ventas que coincidan con los filtros
                        seleccionados
                      </td>
                    </tr>
                  ) : (
                    filteredVentas.map((venta) => (
                      <tr key={venta.id_venta} className="hover:bg-gray-50 dark:hover:bg-dark-hover">
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-dark-text">
                          <div className="font-medium">
                            {venta.cliente.nombre} {venta.cliente.apellidos || venta.cliente.apellido || ''}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-500 dark:text-dark-muted">
                          <div className="max-w-xs">
                            {venta.detalles && venta.detalles.length > 0
                              ? venta.detalles.map((detalle) => (
                                  <div
                                    key={detalle.id_detalle_venta}
                                    className="flex justify-between items-center mb-1"
                                  >
                                    <span className="text-xs">
                                      {detalle.producto?.nombre ||
                                        `Producto ${detalle.id_producto}`}
                                    </span>
                                    <span className="text-xs font-medium ml-2">
                                      {detalle.cantidad}x $
                                      {Number(detalle.precio_unitario).toFixed(2)}
                                    </span>
                                  </div>
                                ))
                              : <span className="text-xs text-gray-400">Sin detalles</span>
                            }
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-dark-muted text-center">
                          <span className="px-2 py-1 bg-gray-100 dark:bg-dark-surface rounded-full font-medium">
                            {venta.detalles?.reduce(
                              (sum, detalle) => sum + detalle.cantidad,
                              0
                            ) || 0}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                          <div>
                            <span className="text-gray-900 dark:text-dark-text font-bold text-lg">
                              $
                              {typeof venta.total === "number"
                                ? venta.total.toFixed(2)
                                : parseFloat(String(venta.total || 0)).toFixed(2)
                              }
                            </span>
                            {venta.descuento && (
                              <div className="text-xs text-red-600">
                                Descuento: {venta.descuento}%
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-dark-muted">
                          <div>
                            <div className="font-medium">
                              {new Date(venta.fecha).toLocaleDateString(
                                "es-MX",
                                {  }
                              )}
                            </div>
                            <div className="text-xs text-gray-400 dark:text-dark-muted">
                              {new Date(venta.fecha).toLocaleTimeString(
                                "es-MX",
                                {  }
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-dark-muted">
                          <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-medium">
                            {venta.sucursal.nombre}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-dark-muted">
                          <span className="px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs font-medium">
                            {venta.tipoPago?.tipo || "No especificado"}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span
                            className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusColor(
                              venta.estado
                            )}`}
                          >
                            {formatEstado(venta.estado)}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// Funciones auxiliares para calcular KPIs y preparar datos
function calcularVentasTotales(ventas) {
  if (!ventas || !Array.isArray(ventas)) return 0;

  return ventas.reduce((total, venta) => {
    if (
      !venta ||
      (typeof venta.total !== "number" && typeof venta.total !== "string")
    ) {
      return total;
    }

    const ventaTotal =
      typeof venta.total === "string"
        ? parseFloat(venta.total.replace(/[^\d.-]/g, ""))
        : venta.total;

    return total + (isNaN(ventaTotal) ? 0 : ventaTotal);
  }, 0);
}

function contarPedidosPendientes(pedidos) {
  if (!pedidos || !Array.isArray(pedidos)) return 0;
  return pedidos.filter((pedido) => pedido && pedido.estado === "pendiente")
    .length;
}

function contarProductosBajoStock(productos) {
  if (!productos || !Array.isArray(productos)) return 0;
  return productos.filter(
    (producto) => producto && producto.stock < (producto.stockMinimo || 10)
  ).length;
}

function contarClientesActivos(clientes) {
  if (!clientes || !Array.isArray(clientes)) return 0;
  return clientes.filter((cliente) => cliente && cliente.activo).length;
}

function prepararDatosVentasPorCategoria(ventas, productos, estadoVentas = 'completadas') {
  if (!Array.isArray(ventas) || !Array.isArray(productos)) {
    return [];
  }

  const categoriasMap = new Map();

  // Inicializar todas las categorías con 0
  productos.forEach((producto) => {
    if (producto && producto.categoria) {
      const nombreCategoria = typeof producto.categoria === "object"
        ? producto.categoria.nombre || "Sin categoría"
        : producto.categoria;

      if (!categoriasMap.has(nombreCategoria)) {
        categoriasMap.set(nombreCategoria, 0);
      }
    }
  });

  // Acumular ventas reales por categoría según el estado seleccionado
  if (ventas.length > 0) {
    ventas.forEach((venta) => {
      // Filtrar según el estado seleccionado
      const cumpleEstado = estadoVentas === 'completadas'
        ? venta.estado === 'completada'
        : venta.estado === 'pendiente';

      if (cumpleEstado && !venta.eliminada && venta.detalles && venta.detalles.length > 0) {
        // Calcular el total de subtotales para esta venta
        const totalSubtotales = venta.detalles.reduce((sum, detalle) => {
          const subtotal = Number(detalle.subtotal || detalle.cantidad * detalle.precio_unitario);
          return sum + subtotal;
        }, 0);

        // Usar el total final de la venta (con descuentos aplicados)
        const totalVentaFinal = Number(venta.total_manual || venta.total);

        // Calcular el factor de ajuste por descuentos
        const factorAjuste = totalSubtotales > 0 ? totalVentaFinal / totalSubtotales : 1;

        // Distribuir el total con descuentos proporcionalmente entre las categorías
        venta.detalles.forEach((detalle) => {
          if (detalle.producto && detalle.producto.categoria) {
            const nombreCategoria =
              typeof detalle.producto.categoria === "object"
                ? detalle.producto.categoria.nombre || "Sin categoría"
                : detalle.producto.categoria;

            const ventaActual = Number(categoriasMap.get(nombreCategoria) || 0);
            const subtotal = Number(
              detalle.subtotal || detalle.cantidad * detalle.precio_unitario
            );

            // Aplicar el factor de ajuste para considerar descuentos
            const subtotalConDescuento = subtotal * factorAjuste;

            categoriasMap.set(nombreCategoria, ventaActual + subtotalConDescuento);
          }
        });
      }
    });
  }

  // Convertir a array y ordenar por ventas (mayor a menor)
  const resultado = Array.from(categoriasMap)
    .map(([name, ventas]) => {
      return {
        name,
        ventas: Number(ventas)
      };
    })
    .filter(item => item.ventas > 0) // Solo mostrar categorías con ventas
    .sort((a, b) => b.ventas - a.ventas); // Ordenar de mayor a menor

  return resultado;
}

function prepararActividadReciente(
  ventas,
  movimientos,
  pedidos = [],
  clientes = [],
  productos = []
) {
  const todasLasActividades = [];

  if (ventas && ventas.length > 0) {
    ventas.forEach((venta) => {
      if (venta.fecha) {
        todasLasActividades.push({
          tipo: "venta",
          description: `Venta #${venta.id_venta || "---"} por ${
            typeof venta.total === "number"
              ? venta.total.toFixed(2)
              : venta.total
          }`,
          fecha: new Date(venta.fecha),
          time: formatearFecha(venta.fecha),
          entidad: venta,
        });
      }
    });
  }

  if (movimientos && movimientos.length > 0) {
    movimientos.forEach((movimiento) => {
      if (movimiento.fecha) {
        let descripcion = "Movimiento de inventario";

        if (movimiento.tipo) {
          if (movimiento.tipo === "entrada") {
            descripcion = `Entrada de ${
              movimiento.cantidad || "---"
            } unidades de inventario`;
          } else if (movimiento.tipo === "salida") {
            descripcion = `Salida de ${
              movimiento.cantidad || "---"
            } unidades de inventario`;
          } else if (movimiento.tipo === "ajuste") {
            descripcion = `Ajuste de inventario: ${
              movimiento.cantidad || "---"
            } unidades`;
          } else {
            descripcion = `${movimiento.tipo}: ${
              movimiento.cantidad || "---"
            } unidades`;
          }
        }

        if (movimiento.producto && typeof movimiento.producto === "object") {
          descripcion += ` (${movimiento.producto.nombre || "Producto"})`;
        }

        todasLasActividades.push({
          tipo: "movimiento",
          description: descripcion,
          fecha: new Date(movimiento.fecha),
          time: formatearFecha(movimiento.fecha),
          entidad: movimiento,
        });
      }
    });
  }

  if (pedidos && pedidos.length > 0) {
    pedidos.forEach((pedido) => {
      if (pedido.fecha) {
        let estadoTexto = "";
        switch (pedido.estado) {
          case "pendiente":
            estadoTexto = "registrado";
            break;
          case "en_transito":
            estadoTexto = "en tránsito";
            break;
          case "entregado":
            estadoTexto = "entregado";
            break;
          case "cancelado":
            estadoTexto = "cancelado";
            break;
          default:
            estadoTexto = pedido.estado || "";
        }

        todasLasActividades.push({
          tipo: "pedido",
          description: `Pedido #${pedido.id_pedido || "---"} ${estadoTexto}`,
          fecha: new Date(pedido.fecha),
          time: formatearFecha(pedido.fecha),
          entidad: pedido,
        });
      }
    });
  }

  if (clientes && clientes.length > 0) {
    clientes.forEach((cliente) => {
      if (cliente.fechaCreacion) {
        todasLasActividades.push({
          tipo: "cliente",
          description: `Nuevo cliente registrado: ${cliente.nombre} ${
            cliente.apellidos || cliente.apellido || ""
          }`,
          fecha: new Date(cliente.fechaCreacion),
          time: formatearFecha(cliente.fechaCreacion),
          entidad: cliente,
        });
      }
    });
  }

  if (productos && productos.length > 0) {
    productos.forEach((producto) => {
      if (producto.fechaCreacion) {
        todasLasActividades.push({
          tipo: "producto",
          description: `Nuevo producto añadido: ${producto.nombre}`,
          fecha: new Date(producto.fechaCreacion),
          time: formatearFecha(producto.fechaCreacion),
          entidad: producto,
        });
      }
    });
  }

  todasLasActividades.sort((a, b) => b.fecha - a.fecha);
  return todasLasActividades.slice(0, 5);
}

function formatearFecha(fechaStr) {
  if (!fechaStr) return "Reciente";

  try {
    let fecha;

    // Si la fecha viene sin zona horaria (formato típico del backend)
    if (typeof fechaStr === 'string' && !fechaStr.includes('Z') && !fechaStr.includes('+') && !fechaStr.includes('-', 10)) {
      // Parsear manualmente para evitar problemas de zona horaria
      // Formato esperado: "2024-12-12 10:30:00" o "2024-12-12T10:30:00"
      const partes = fechaStr.replace('T', ' ').split(/[\s:-]/);
      if (partes.length >= 5) {
        const año = parseInt(partes[0]);
        const mes = parseInt(partes[1]) - 1; // Meses en JS son 0-11
        const dia = parseInt(partes[2]);
        const hora = parseInt(partes[3]);
        const minuto = parseInt(partes[4]);
        const segundo = partes[5] ? parseInt(partes[5]) : 0;

        // Crear fecha con componentes locales explícitos
        fecha = new Date(año, mes, dia, hora, minuto, segundo);
      } else {
        fecha = new Date(fechaStr);
      }
    } else {
      fecha = new Date(fechaStr);
    }

    // Formatear la fecha usando la zona horaria de Mexico City (Tuxtla Gutiérrez, Chiapas)
    const opciones = {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    };

    const fechaFormateada = new Intl.DateTimeFormat('es-MX', opciones).format(fecha);

    // El formato será "dd/mm/yyyy, HH:MM" - reorganizar al formato deseado
    const partes = fechaFormateada.replace(',', '').split(' ');
    return `${partes[0]} ${partes[1]}`;
  } catch (e) {
    return "Fecha desconocida";
  }
}
