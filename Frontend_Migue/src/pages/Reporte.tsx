import { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import api from '../config/api';
import { AdjustmentsHorizontalIcon, ArrowDownTrayIcon } from '@heroicons/react/24/outline';
import jsPDF from 'jspdf';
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
  estado: 'pendiente' | 'completada' | 'cancelada' | 'cotizacion';
  cliente_frecuente: boolean;
  descuento: number | null;
  total_manual: number | null;
  
  // Relaciones
  cliente: Cliente;
  sucursal: Sucursal;
  tipoPago: TipoPago;
  detalles: DetalleVenta[];
}

export default function SalesReport() {
  const { isAdmin, user } = useAuth();
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [filteredVentas, setFilteredVentas] = useState<Venta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filtros
  const [searchTerm, setSearchTerm] = useState('');
  const [dateRange, setDateRange] = useState({
    startDate: '',
    endDate: ''
  });
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sucursalFilter, setSucursalFilter] = useState<number | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  
  // Listas para filtros
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [tiposPago, setTiposPago] = useState<TipoPago[]>([]);
  
  // Estado para ordenamiento
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'ascending' | 'descending' } | null>(null);
  
  // Función para cargar datos
  useEffect(() => {
    if (!isAdmin) {
      setError('No tienes permisos para acceder a esta sección');
      setLoading(false);
      return;
    }
    
    const fetchData = async () => {
      try {
        setLoading(true);
        
        // Obtener todos los datos en paralelo
        const [ventasResp, sucursalesResp, tiposPagoResp] = await Promise.all([
          api.get('/ventas'),
          api.get('/sucursales'),
          api.get('/tipos-pago')
        ]);
        
        setVentas(ventasResp.data);
        setFilteredVentas(ventasResp.data);
        setSucursales(sucursalesResp.data);
        setTiposPago(tiposPagoResp.data);
        
      } catch (err: any) {
        console.error('Error al cargar datos:', err);
        setError(err.message || 'Error al cargar los datos. Por favor, intenta nuevamente.');
      } finally {
        setLoading(false);
      }
    };
    
    fetchData();
  }, [isAdmin]);

  // Aplicar filtros
  useEffect(() => {
    let result = [...ventas];
    
    // Filtrar por búsqueda
    if (searchTerm) {
      const termLower = searchTerm.toLowerCase();
      result = result.filter(venta =>
        venta.cliente.nombre.toLowerCase().includes(termLower) ||
        (venta.cliente.apellidos || venta.cliente.apellido || '').toLowerCase().includes(termLower) ||
        venta.id_venta.toString().includes(termLower) ||
        venta.detalles.some(detalle =>
          detalle.producto?.nombre.toLowerCase().includes(termLower)
        )
      );
    }
    
    // Filtrar por rango de fechas
    if (dateRange.startDate && dateRange.endDate) {
      const start = new Date(dateRange.startDate);
      const end = new Date(dateRange.endDate);
      end.setHours(23, 59, 59);
      
      result = result.filter(venta => {
        const ventaDate = new Date(venta.fecha);
        return ventaDate >= start && ventaDate <= end;
      });
    }
    
    // Filtrar por estado
    if (statusFilter !== 'all') {
      result = result.filter(venta => venta.estado === statusFilter);
    }
    
    // Filtrar por sucursal
    if (sucursalFilter) {
      result = result.filter(venta => venta.id_sucursal === sucursalFilter);
    }
    
    // Aplicar ordenamiento si existe
    if (sortConfig) {
      result.sort((a, b) => {
        let aValue;
        let bValue;
        
        switch (sortConfig.key) {
          case 'fecha':
            aValue = new Date(a.fecha).getTime();
            bValue = new Date(b.fecha).getTime();
            break;
          case 'cliente':
            aValue = `${a.cliente.nombre} ${a.cliente.apellidos || a.cliente.apellido || ''}`.toLowerCase();
            bValue = `${b.cliente.nombre} ${b.cliente.apellidos || b.cliente.apellido || ''}`.toLowerCase();
            break;
          case 'sucursal':
            aValue = a.sucursal.nombre.toLowerCase();
            bValue = b.sucursal.nombre.toLowerCase();
            break;
          case 'total':
            aValue = a.total;
            bValue = b.total;
            break;
          default:
            aValue = a[sortConfig.key as keyof Venta];
            bValue = b[sortConfig.key as keyof Venta];
        }
        
        if (aValue < bValue) {
          return sortConfig.direction === 'ascending' ? -1 : 1;
        }
        if (aValue > bValue) {
          return sortConfig.direction === 'ascending' ? 1 : -1;
        }
        return 0;
      });
    }
    
    setFilteredVentas(result);
  }, [ventas, searchTerm, dateRange, statusFilter, sucursalFilter, sortConfig]);

  // Función para generar HTML del reporte (estilo del primer código)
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
                  margin: 20px; 
                  font-size: 12px; 
                  background: linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%);
              }
              .header { 
                  position: relative;
                  text-align: center; 
                  margin-bottom: 25px; 
                  border: 2px solid #e74c3c;
                  border-radius: 10px;
                  padding: 20px 15px 15px 15px;
                  background: linear-gradient(135deg, #ffffff 0%, #f8f9fa 100%);
                  box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
              }
              .company-name {
                  font-size: 24px;
                  font-weight: bold;
                  color: #e74c3c;
                  text-transform: uppercase;
                  letter-spacing: 1px;
                  margin: 0 0 5px 0;
                  text-shadow: 1px 1px 2px rgba(0,0,0,0.1);
              }
              .company-subtitle {
                  font-size: 12px;
                  color: #27ae60;
                  font-weight: bold;
                  margin: 0 0 8px 0;
              }
              .header h1 { 
                  margin: 8px 0 5px 0; 
                  font-size: 18px; 
                  color: #2c3e50;
                  border-bottom: 2px solid #3498db;
                  padding-bottom: 5px;
                  display: inline-block;
              }
              .date-highlight {
                  font-size: 13px;
                  color: #2980b9;
                  font-weight: bold;
              }
              .stats-grid { 
                  display: grid; 
                  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); 
                  gap: 12px; 
                  margin-bottom: 20px; 
              }
              .stat-card { 
                  background: linear-gradient(135deg, #3498db 0%, #2980b9 100%); 
                  color: white;
                  padding: 12px; 
                  border-radius: 8px; 
                  text-align: center;
                  box-shadow: 0 3px 6px rgba(0,0,0,0.1);
              }
              .stat-value { 
                  font-size: 18px; 
                  font-weight: bold; 
                  margin-bottom: 2px;
              }
              .stat-label { 
                  font-size: 10px; 
                  opacity: 0.9;
              }
              .tickets-table { 
                  width: 100%; 
                  border-collapse: collapse; 
                  margin-bottom: 20px; 
                  font-size: 10px;
                  background: white;
                  border-radius: 8px;
                  overflow: hidden;
                  box-shadow: 0 2px 4px rgba(0,0,0,0.05);
              }
              .tickets-table th, .tickets-table td { 
                  border: 1px solid #ecf0f1; 
                  padding: 6px; 
                  text-align: left; 
              }
              .tickets-table th { 
                  background: linear-gradient(135deg, #34495e 0%, #2c3e50 100%); 
                  color: white;
                  font-weight: bold; 
                  font-size: 9px; 
                  text-transform: uppercase;
              }
              .total-row { 
                  background: linear-gradient(135deg, #e8f4fd 0%, #d6eaf8 100%); 
                  font-weight: bold; 
              }
              .comparison { 
                  background: linear-gradient(135deg, #fff3cd 0%, #ffeaa7 100%); 
                  padding: 12px; 
                  border-radius: 8px; 
                  margin: 15px 0; 
                  font-size: 11px;
                  border-left: 4px solid #f39c12;
                  box-shadow: 0 2px 4px rgba(0,0,0,0.05);
              }
              .positive { color: #27ae60; font-weight: bold; }
              .negative { color: #e74c3c; font-weight: bold; }
              .footer {
                  margin-top: 30px;
                  text-align: center;
                  padding: 15px;
                  border-top: 2px solid #e74c3c;
                  background: linear-gradient(135deg, #f8f9fa 0%, #ffffff 100%);
                  border-radius: 0 0 10px 10px;
                  font-size: 10px;
                  color: #7f8c8d;
              }
              @media print {
                  body { margin: 0; font-size: 9px; background: white; }
                  .header { margin-bottom: 15px; }
                  .company-name { font-size: 20px; }
                  .header h1 { font-size: 14px; }
                  .stat-value { font-size: 14px; }
              }
          </style>
      </head>
      <body>
          <div class="header">
              <div class="company-name">PROVEEDORA ELÉCTRICA</div>
              <div class="company-subtitle">Material Eléctrico</div>
              <h1>Reporte de Ventas</h1>
              <p class="date-highlight">
                  ${new Date().toLocaleDateString('es-ES', { 
                    weekday: 'long', 
                    year: 'numeric', 
                    month: 'long', 
                    day: 'numeric' 
                  })}
              </p>
              <p>Periodo: ${dateRange.startDate || 'Inicio'} - ${dateRange.endDate || 'Fin'}</p>
          </div>

          <div class="stats-grid">
              <div class="stat-card">
                  <div class="stat-value">${estadisticas.cantidadVentas}</div>
                  <div class="stat-label">Ventas Realizadas</div>
              </div>
              <div class="stat-card">
                  <div class="stat-value">${estadisticas.cantidadCotizaciones}</div>
                  <div class="stat-label">Cotizaciones</div>
              </div>
              <div class="stat-card">
                  <div class="stat-value">$${estadisticas.totalVentasReal.toFixed(2)}</div>
                  <div class="stat-label">Total Real</div>
              </div>

          </div>

          <div class="comparison">
              <h3 style="margin: 0 0 8px 0; font-size: 13px; color: #d68910;"> Comparación de Ventas</h3>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px;">
                  <div>
                      <p style="margin: 2px 0;"><strong>Total Esperado (sin descuentos):</strong> $${estadisticas.totalVentasEsperado.toFixed(2)}</p>
                      <p style="margin: 2px 0;"><strong>Total Real (con descuentos):</strong> $${estadisticas.totalVentasReal.toFixed(2)}</p>
                  </div>
                  <div>
                      <p style="margin: 2px 0;"><strong>Total de Descuentos:</strong> <span class="negative">-$${estadisticas.totalDescuentos.toFixed(2)}</span></p>
                      <p style="margin: 2px 0;"><strong>Porcentaje de Descuento:</strong> <span class="negative">${estadisticas.porcentajeDescuento.toFixed(2)}%</span></p>
                  </div>
              </div>
          </div>

          <h3 style="margin: 15px 0 10px 0; font-size: 14px; color: #2c3e50;"> Detalle de Tickets</h3>
          <table class="tickets-table">
              <thead>
                  <tr>
                      <th>Ticket #</th>
                      <th>Cliente</th>
                      <th>Productos</th>
                      <th>Cantidad</th>
                      <th>Tipo Pago</th>
                      <th>Estado</th>
                      <th>Subtotal</th>
                      <th>Descuento</th>
                      <th>Total</th>
                  </tr>
              </thead>
              <tbody>
                  ${ventasData.map(venta => {
                    const cliente = `${venta.cliente.nombre} ${venta.cliente.apellidos || venta.cliente.apellido || ''}`;
                    
                    let subtotal = 0;
                    let cantidadTotal = 0;
                    if (venta.detalles && Array.isArray(venta.detalles)) {
                      subtotal = venta.detalles.reduce((sum, d) => sum + (d.cantidad * Number(d.precio_unitario)), 0);
                      cantidadTotal = venta.detalles.reduce((sum, d) => sum + d.cantidad, 0);
                    } else {
                      subtotal = Number(venta.total);
                    }
                    
                    const descuentoVenta = subtotal - Number(venta.total);
                    const productos = venta.detalles.map(d => d.producto?.nombre || `Producto ${d.id_producto}`).join(', ');
                    
                    return `
                      <tr>
                          <td style="font-weight: bold; color: #2980b9;">#${venta.id_venta}</td>
                          <td>${cliente}</td>
                          <td style="max-width: 150px; font-size: 9px;">${productos}</td>
                          <td style="text-align: center;">${cantidadTotal}</td>
                          <td>${venta.tipoPago?.tipo || 'No especificado'}</td>
                          <td>
                              <span style="padding: 2px 6px; border-radius: 3px; font-size: 8px; 
                                    background: ${venta.estado === 'completada' ? '#d5f4e6' : 
                                               venta.estado === 'pendiente' ? '#fff3cd' : 
                                               venta.estado === 'cotizacion' ? '#cce5ff' : '#f8d7da'};
                                    color: ${venta.estado === 'completada' ? '#155724' : 
                                            venta.estado === 'pendiente' ? '#856404' : 
                                            venta.estado === 'cotizacion' ? '#004085' : '#721c24'};">
                                  ${venta.estado || 'pendiente'}
                              </span>
                          </td>
                          <td style="text-align: right;">$${subtotal.toFixed(2)}</td>
                          <td class="${descuentoVenta > 0 ? 'negative' : ''}" style="text-align: right;">
                            ${descuentoVenta > 0 ? `-$${descuentoVenta.toFixed(2)}` : '$0.00'}
                          </td>
                          <td style="text-align: right; font-weight: bold;">$${Number(venta.total).toFixed(2)}</td>
                      </tr>
                    `;
                  }).join('')}
                  <tr class="total-row">
                      <td colspan="6"><strong>🧮 TOTALES</strong></td>
                      <td style="text-align: right;"><strong>$${estadisticas.totalVentasEsperado.toFixed(2)}</strong></td>
                      <td class="negative" style="text-align: right;"><strong>-$${estadisticas.totalDescuentos.toFixed(2)}</strong></td>
                      <td style="text-align: right;"><strong>$${estadisticas.totalVentasReal.toFixed(2)}</strong></td>
                      <td></td>
                  </tr>
              </tbody>
          </table>

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 20px;">
              <div style="border: 1px solid #bdc3c7; padding: 12px; border-radius: 8px; background: white;">
                  <h4 style="margin: 0 0 8px 0; font-size: 12px; color: #2c3e50;">💳 Ventas por Tipo de Pago</h4>
                  ${Object.entries(estadisticas.ventasPorTipoPago).map(([tipo, total]) => 
                    `<p style="margin: 3px 0; font-size: 11px;"><strong>${tipo}:</strong> <span class="positive">$${Number(total).toFixed(2)}</span></p>`
                  ).join('')}
              </div>
              <div style="border: 1px solid #bdc3c7; padding: 12px; border-radius: 8px; background: white;">
                  <h4 style="margin: 0 0 8px 0; font-size: 12px; color: #2c3e50;"> Ventas por Estado</h4>
                  ${Object.entries(estadisticas.ventasPorEstado).map(([estado, cantidad]) => 
                    `<p style="margin: 3px 0; font-size: 11px;"><strong>${estado.charAt(0).toUpperCase() + estado.slice(1)}:</strong> ${cantidad}</p>`
                  ).join('')}
              </div>
          </div>

          <div class="footer">
              <p><strong>PROVEEDORA ELÉCTRICA</strong> - Material Eléctrico</p>
              <p>Reporte generado el ${new Date().toLocaleString('es-ES')} | Sistema de Ventas v2.0</p>
          </div>
      </body>
      </html>
    `;
  };

  // Función para calcular estadísticas
  const calcularEstadisticas = (ventasData: Venta[]) => {
    const cantidadVentas = ventasData.filter(v => v.estado !== 'cotizacion').length;
    const cantidadCotizaciones = ventasData.filter(v => v.estado === 'cotizacion').length;
    
    let totalVentasEsperado = 0;
    let totalVentasReal = 0;
    
    ventasData.forEach(venta => {
      if (venta.estado !== 'cotizacion') {
        const subtotal = venta.detalles.reduce((sum, d) => sum + (d.cantidad * Number(d.precio_unitario)), 0);
        totalVentasEsperado += subtotal;
        totalVentasReal += Number(venta.total);
      }
    });
    
    const totalDescuentos = totalVentasEsperado - totalVentasReal;
    const porcentajeDescuento = totalVentasEsperado > 0 ? (totalDescuentos / totalVentasEsperado) * 100 : 0;
    const ticketPromedio = cantidadVentas > 0 ? totalVentasReal / cantidadVentas : 0;
    
    // Calcular ventas por tipo de pago
    const ventasPorTipoPago: { [key: string]: number } = {};
    ventasData.forEach(venta => {
      if (venta.estado !== 'cotizacion') {
        const tipo = venta.tipoPago?.tipo || 'No especificado';
        ventasPorTipoPago[tipo] = (ventasPorTipoPago[tipo] || 0) + Number(venta.total);
      }
    });
    
    // Calcular ventas por estado
    const ventasPorEstado: { [key: string]: number } = {};
    ventasData.forEach(venta => {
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
      ventasPorEstado
    };
  };
  
  // Exportar a PDF con el nuevo estilo
  const exportToPDF = () => {
    const htmlContent = generateReportHTML(filteredVentas);
    
    // Crear una ventana nueva para mostrar el HTML
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(htmlContent);
      printWindow.document.close();
      
      // Esperar a que se cargue y luego imprimir
      printWindow.onload = () => {
        setTimeout(() => {
          printWindow.print();
        }, 500);
      };
    }
  };
  
  // Función para manejar ordenamiento
  const requestSort = (key: string) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    
    setSortConfig({ key, direction });
  };
  
  // Funciones auxiliares
  const formatEstado = (estado: string) => {
    switch (estado) {
      case 'completada':
        return 'Completada';
      case 'pendiente':
        return 'Pendiente';
      case 'cancelada':
        return 'Cancelada';
      case 'cotizacion':
        return 'Cotización';
      default:
        return estado;
    }
  };
  
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completada':
        return 'bg-green-100 text-green-800';
      case 'pendiente':
        return 'bg-yellow-100 text-yellow-800';
      case 'cancelada':
        return 'bg-red-100 text-red-800';
      case 'cotizacion':
        return 'bg-blue-100 text-blue-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };
  
  // Calcular totales para el resumen
  const calcularResumen = () => {
    const totalVentas = filteredVentas.length;
    
    const totalMonto = filteredVentas.reduce((sum, venta) => {
      const ventaSubtotal = venta.detalles.reduce((ventaSum, detalle) => {
        const precio = typeof detalle.precio_unitario === 'number' 
          ? detalle.precio_unitario 
          : parseFloat(String(detalle.precio_unitario)) || 0;
          
        const cantidad = typeof detalle.cantidad === 'number'
          ? detalle.cantidad
          : parseInt(String(detalle.cantidad)) || 0;
          
        return ventaSum + (precio * cantidad);
      }, 0);
      
      return sum + ventaSubtotal;
    }, 0);
    
    const ventasCompletadas = filteredVentas.filter(v => v.estado === 'completada').length;
    const ventasPendientes = filteredVentas.filter(v => v.estado === 'pendiente').length;
    const ventasCanceladas = filteredVentas.filter(v => v.estado === 'cancelada').length;
    const cotizaciones = filteredVentas.filter(v => v.estado === 'cotizacion').length;
    
    return {
      totalVentas,
      totalMonto,
      ventasCompletadas,
      ventasPendientes,
      ventasCanceladas,
      cotizaciones
    };
  };
  
  const resumen = calcularResumen();
  
  // Componente de carga
  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }
  
  // Mostrar error
  if (error) {
    return (
      <div className="bg-red-50 dark:bg-red-900/20 p-4 rounded-md">
        <div className="flex">
          <div className="flex-shrink-0">
            <svg className="h-5 w-5 text-red-400 dark:text-red-500" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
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
  
  // Renderizar componente principal
  return (
    <div className="space-y-4 sm:space-y-6 px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-semibold text-gray-900 dark:text-dark-text">Reporte de Ventas</h1>
          <p className="mt-1 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
            Análisis detallado de ventas y rendimiento con notas editables
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
          <button
            onClick={() => setShowFilters(!showFilters)}
            className="inline-flex items-center justify-center px-3 sm:px-4 py-2 border border-gray-300 dark:border-dark-border text-sm font-medium rounded-md shadow-sm dark:shadow-black/30 text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
          >
            <AdjustmentsHorizontalIcon className="h-5 w-5 sm:mr-2" />
            <span className="hidden sm:inline ml-2">Filtros</span>
          </button>

          <button
            onClick={exportToPDF}
            className="inline-flex items-center justify-center px-3 sm:px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
          >
            <ArrowDownTrayIcon className="h-5 w-5 sm:mr-2" />
            <span className="hidden sm:inline ml-2">Exportar PDF</span>
          </button>
        </div>
      </div>
      
      {/* Sección de filtros */}
      {showFilters && (
        <div className="bg-white dark:bg-dark-elevated shadow dark:shadow-black/30 rounded-lg p-3 sm:p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="sm:col-span-2 lg:col-span-1">
              <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                Buscar
              </label>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-sm bg-white dark:bg-dark-input dark:text-dark-text"
                placeholder="Cliente, producto, ID..."
              />
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                Fecha inicial
              </label>
              <input
                type="date"
                value={dateRange.startDate}
                onChange={(e) => setDateRange({...dateRange, startDate: e.target.value})}
                className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-sm bg-white dark:bg-dark-input dark:text-dark-text"
              />
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                Fecha final
              </label>
              <input
                type="date"
                value={dateRange.endDate}
                onChange={(e) => setDateRange({...dateRange, endDate: e.target.value})}
                className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-sm bg-white dark:bg-dark-input dark:text-dark-text"
              />
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                Estado
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-sm bg-white dark:bg-dark-input dark:text-dark-text"
              >
                <option value="all">Todos</option>
                <option value="pendiente">Pendientes</option>
                <option value="completada">Completadas</option>
                <option value="cancelada">Canceladas</option>
                <option value="cotizacion">Cotizaciones</option>
              </select>
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                Sucursal
              </label>
              <select
                value={sucursalFilter || ''}
                onChange={(e) => setSucursalFilter(e.target.value ? Number(e.target.value) : null)}
                className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-sm bg-white dark:bg-dark-input dark:text-dark-text"
              >
                <option value="">Todas</option>
                {sucursales.map(sucursal => (
                  <option key={sucursal.id_sucursal} value={sucursal.id_sucursal}>
                    {sucursal.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
              <button
                onClick={() => {
                  setSearchTerm('');
                  setDateRange({ startDate: '', endDate: '' });
                  setStatusFilter('all');
                  setSucursalFilter(null);
                }}
                className="text-xs sm:text-sm text-primary-600 hover:text-primary-800 font-medium"
              >
                Limpiar filtros
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* Tarjetas de resumen mejoradas */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        <div className="bg-gradient-to-r from-blue-500 to-blue-600 text-white shadow rounded-lg p-3 sm:p-4">
          <h3 className="text-xs sm:text-sm font-medium opacity-90">Total Ventas</h3>
          <p className="mt-1 text-xl sm:text-2xl font-semibold">{resumen.totalVentas}</p>
        </div>

        <div className="bg-gradient-to-r from-green-500 to-green-600 text-white shadow rounded-lg p-3 sm:p-4">
          <h3 className="text-xs sm:text-sm font-medium opacity-90">Monto Total</h3>
          <p className="mt-1 text-lg sm:text-2xl font-semibold">${resumen.totalMonto.toFixed(2)}</p>
        </div>

        <div className="bg-gradient-to-r from-emerald-500 to-emerald-600 text-white shadow rounded-lg p-3 sm:p-4">
          <h3 className="text-xs sm:text-sm font-medium opacity-90">Completadas</h3>
          <p className="mt-1 text-xl sm:text-2xl font-semibold">{resumen.ventasCompletadas}</p>
        </div>

        <div className="bg-gradient-to-r from-yellow-500 to-yellow-600 text-white shadow rounded-lg p-3 sm:p-4">
          <h3 className="text-xs sm:text-sm font-medium opacity-90">Pendientes</h3>
          <p className="mt-1 text-xl sm:text-2xl font-semibold">{resumen.ventasPendientes}</p>
        </div>

        <div className="bg-gradient-to-r from-red-500 to-red-600 text-white shadow rounded-lg p-3 sm:p-4">
          <h3 className="text-xs sm:text-sm font-medium opacity-90">Canceladas</h3>
          <p className="mt-1 text-xl sm:text-2xl font-semibold">{resumen.ventasCanceladas}</p>
        </div>

        <div className="bg-gradient-to-r from-purple-500 to-purple-600 text-white shadow rounded-lg p-3 sm:p-4">
          <h3 className="text-xs sm:text-sm font-medium opacity-90">Cotizaciones</h3>
          <p className="mt-1 text-xl sm:text-2xl font-semibold">{resumen.cotizaciones}</p>
        </div>
      </div>
      
      {/* Tabla de ventas mejorada */}
      <div className="bg-white dark:bg-dark-elevated shadow dark:shadow-black/30 overflow-hidden sm:rounded-lg">
        <div className="px-3 sm:px-4 py-3 bg-gray-50 dark:bg-dark-surface border-b border-gray-200 dark:border-dark-border">
          <h3 className="text-base sm:text-lg font-medium text-gray-900 dark:text-dark-text">Detalle de Ventas</h3>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-dark-muted">Las notas de venta son editables. Los cambios notifican automáticamente al administrador.</p>
        </div>
        <div className="overflow-x-auto -mx-4 sm:mx-0">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-dark-border">
            <thead className="bg-gray-50 dark:bg-dark-surface">
              <tr>
                <th scope="col" className="px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider cursor-pointer" onClick={() => requestSort('cliente')}>
                  Cliente
                </th>
                <th scope="col" className="hidden lg:table-cell px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                  Productos
                </th>
                <th scope="col" className="hidden md:table-cell px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                  Cantidad
                </th>
                <th scope="col" className="px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider cursor-pointer" onClick={() => requestSort('total')}>
                  Total
                </th>
                <th scope="col" className="hidden xl:table-cell px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider cursor-pointer" onClick={() => requestSort('fecha')}>
                  Fecha
                </th>
                <th scope="col" className="hidden lg:table-cell px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider cursor-pointer" onClick={() => requestSort('sucursal')}>
                  Sucursal
                </th>
                <th scope="col" className="hidden md:table-cell px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                  Método de Pago
                </th>
                <th scope="col" className="px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider cursor-pointer" onClick={() => requestSort('estado')}>
                  Estado
                </th>

              </tr>
            </thead>
            <tbody className="bg-white dark:bg-dark-elevated divide-y divide-gray-200 dark:divide-dark-border">
              {filteredVentas.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 sm:px-6 py-4 text-center text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
                    No hay ventas que coincidan con los filtros seleccionados
                  </td>
                </tr>
              ) : (
                filteredVentas.map((venta) => (
                  <tr key={venta.id_venta} className="hover:bg-gray-50 dark:hover:bg-dark-hover">
                    <td className="px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-gray-900 dark:text-dark-text">
                      <div className="flex items-center">
                        <div>
                          <div className="font-medium">{venta.cliente.nombre} {venta.cliente.apellidos || venta.cliente.apellido || ''}</div>
                          {venta.cliente_frecuente && (
                            <span className="mt-1 px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-blue-100 text-blue-800">
                              Frecuente
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="hidden lg:table-cell px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
                      <div className="max-w-xs">
                        {venta.detalles.map((detalle, index) => (
                          <div key={detalle.id_detalle_venta} className="flex justify-between items-center mb-1">
                            <span className="text-xs truncate">
                              {detalle.producto?.nombre || `Producto ${detalle.id_producto}`}
                            </span>
                            <span className="text-xs font-medium ml-2 whitespace-nowrap">
                              {detalle.cantidad}x ${Number(detalle.precio_unitario).toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="hidden md:table-cell px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted text-center">
                      <span className="px-2 py-1 bg-gray-100 dark:bg-dark-surface rounded-full font-medium dark:text-dark-subtle">
                        {venta.detalles.reduce((sum, detalle) => sum + detalle.cantidad, 0)}
                      </span>
                    </td>
                    <td className="px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm font-medium">
                      <div>
                        <span className="text-gray-900 dark:text-dark-text font-bold text-base sm:text-lg">
                          ${venta.detalles.reduce((sum, detalle) => {
                            const precio = typeof detalle.precio_unitario === 'number'
                              ? detalle.precio_unitario
                              : parseFloat(String(detalle.precio_unitario)) || 0;

                            const cantidad = typeof detalle.cantidad === 'number'
                              ? detalle.cantidad
                              : parseInt(String(detalle.cantidad)) || 0;

                            return sum + (precio * cantidad);
                          }, 0).toFixed(2)}
                        </span>
                        {venta.descuento && (
                          <div className="text-xs text-red-600">
                            Desc: {venta.descuento}%
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="hidden xl:table-cell px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
                      <div>
                        <div className="font-medium">{new Date(venta.fecha).toLocaleDateString('es-MX', {  })}</div>
                        <div className="text-xs text-gray-400 dark:text-dark-muted">{new Date(venta.fecha).toLocaleTimeString('es-MX', {  })}</div>
                      </div>
                    </td>
                    <td className="hidden lg:table-cell px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
                      <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-medium">
                        {venta.sucursal.nombre}
                      </span>
                    </td>
                    <td className="hidden md:table-cell px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
                      <span className="px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs font-medium">
                        {venta.tipoPago.tipo}
                      </span>
                    </td>
                    <td className="px-3 sm:px-6 py-3 sm:py-4">
                      <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusColor(venta.estado)}`}>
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
      

    </div>
  );
}