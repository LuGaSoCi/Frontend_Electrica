import { useState, useEffect } from 'react';
import { showSuccess, showError, showWarning, showConfirm } from '../utils/sweetAlert';

interface VentaGlobal {
  id_venta: number;
  folio: number;
  fecha: string;
  total: number;
  cliente: {
    id_cliente: number;
    nombre: string;
    rfc: string;
  } | null;
  detalles: number;
  cfdi_status: string;
}

interface GrupoVentas {
  formaPagoSAT: string;
  formaPagoNombre: string;
  ventas: VentaGlobal[];
  totalAgrupado: number;
  cantidadVentas: number;
}

interface FacturacionGlobalModalProps {
  isOpen: boolean;
  onClose: () => void;
  fechaInicial?: string;
  onFacturasGeneradas: () => void;
  idSucursal?: number | null;
}

// Función para obtener la fecha de hoy en formato YYYY-MM-DD (hora local del servidor/sistema)
const getFechaMexico = () => {
  return new Date().toLocaleDateString("en-CA");
};

// Función para formatear fecha a texto legible
const formatearFechaTexto = (fechaStr: string) => {
  const [year, month, day] = fechaStr.split('-').map(Number);
  const fecha = new Date(year, month - 1, day);
  return fecha.toLocaleDateString('es-MX', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
};

export const FacturacionGlobalModal = ({
  isOpen,
  onClose,
  fechaInicial,
  onFacturasGeneradas,
  idSucursal
}: FacturacionGlobalModalProps) => {
  const [loading, setLoading] = useState(false);
  const [grupos, setGrupos] = useState<GrupoVentas[]>([]);
  const [totalGeneral, setTotalGeneral] = useState(0);
  const [totalVentas, setTotalVentas] = useState(0);
  const [clienteUID, setClienteUID] = useState<string | null>(null);
  const [ventasSeleccionadas, setVentasSeleccionadas] = useState<Set<number>>(new Set());
  const [generandoFacturas, setGenerandoFacturas] = useState(false);
  const [fechaSeleccionada, setFechaSeleccionada] = useState(fechaInicial || getFechaMexico());

  // Resetear fecha al abrir el modal
  useEffect(() => {
    if (isOpen) {
      setFechaSeleccionada(fechaInicial || getFechaMexico());
    }
  }, [isOpen, fechaInicial]);

  // Cargar datos cuando cambia la fecha seleccionada
  useEffect(() => {
    if (isOpen && fechaSeleccionada) {
      cargarVentasGlobales();
    }
  }, [isOpen, fechaSeleccionada, idSucursal]);

  const cargarVentasGlobales = async () => {
    try {
      setLoading(true);

      // Construir URL con parámetros
      const params = new URLSearchParams({ fecha: fechaSeleccionada });
      if (idSucursal) {
        params.append('id_sucursal', idSucursal.toString());
      }

      const response = await fetch(
        `/api/ventas/facturacion-global/consultar?${params.toString()}`,
        {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Error al consultar ventas');
      }

      setGrupos(data.ventasAgrupadas || []);
      setTotalGeneral(data.totalGeneral || 0);
      setTotalVentas(data.totalVentas || 0);
      setClienteUID(data.clientePublicoUID);

      // Seleccionar todas las ventas por defecto
      const todasLasVentas = new Set<number>();
      data.ventasAgrupadas?.forEach((grupo: GrupoVentas) => {
        grupo.ventas.forEach((venta) => {
          todasLasVentas.add(venta.id_venta);
        });
      });
      setVentasSeleccionadas(todasLasVentas);

      if (data.totalVentas === 0) {
        await showWarning('No hay ventas de público general pendientes de facturar para esta fecha');
      }

    } catch (error: any) {
      console.error('Error al cargar ventas globales:', error);
      await showError(error.message || 'Error al cargar las ventas');
    } finally {
      setLoading(false);
    }
  };

  const toggleVentaSeleccion = (idVenta: number) => {
    const nuevasSeleccionadas = new Set(ventasSeleccionadas);
    if (nuevasSeleccionadas.has(idVenta)) {
      nuevasSeleccionadas.delete(idVenta);
    } else {
      nuevasSeleccionadas.add(idVenta);
    }
    setVentasSeleccionadas(nuevasSeleccionadas);
  };

  const toggleGrupoCompleto = (grupo: GrupoVentas) => {
    const nuevasSeleccionadas = new Set(ventasSeleccionadas);
    const todasSeleccionadas = grupo.ventas.every(v => ventasSeleccionadas.has(v.id_venta));

    if (todasSeleccionadas) {
      // Deseleccionar todas
      grupo.ventas.forEach(v => nuevasSeleccionadas.delete(v.id_venta));
    } else {
      // Seleccionar todas
      grupo.ventas.forEach(v => nuevasSeleccionadas.add(v.id_venta));
    }

    setVentasSeleccionadas(nuevasSeleccionadas);
  };

  const generarFacturas = async () => {
    try {
      if (ventasSeleccionadas.size === 0) {
        await showWarning('Debes seleccionar al menos una venta para facturar');
        return;
      }

      // Confirmar acción
      const confirmar = await showConfirm(
        `¿Estás seguro de generar las facturas globales?`,
        `Se generarán ${calcularGruposSeleccionados().length} facturas para ${ventasSeleccionadas.size} ventas seleccionadas.`
      );

      if (!confirmar) return;

      setGenerandoFacturas(true);

      // Construir grupos a facturar (todos los IDs van en ventasIds, el backend los maneja)
      const gruposFacturar = calcularGruposSeleccionados().map(grupo => {
        const ventasFiltradas = grupo.ventas.filter(v => ventasSeleccionadas.has(v.id_venta));
        return {
          formaPagoSAT: grupo.formaPagoSAT,
          ventasIds: ventasFiltradas.map(v => v.id_venta),
        };
      });

      const response = await fetch('/api/ventas/facturacion-global/generar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({
          gruposFacturar
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Error al generar facturas');
      }

      // Mostrar resultado
      const exitosos = data.resumen?.exitosos || 0;
      const fallidos = data.resumen?.fallidos || 0;

      if (exitosos > 0) {
        await showSuccess(
          `Facturación completada`,
          `${exitosos} facturas generadas correctamente${fallidos > 0 ? `, ${fallidos} errores` : ''}`
        );
        onFacturasGeneradas();
        onClose();
      } else {
        await showError(
          'Error en facturación',
          'No se pudo generar ninguna factura. Revisa los logs para más detalles.'
        );
      }

    } catch (error: any) {
      console.error('Error al generar facturas:', error);
      await showError(error.message || 'Error al generar las facturas');
    } finally {
      setGenerandoFacturas(false);
    }
  };

  const calcularGruposSeleccionados = () => {
    return grupos.filter(grupo =>
      grupo.ventas.some(v => ventasSeleccionadas.has(v.id_venta))
    );
  };

  const calcularTotalSeleccionado = () => {
    return grupos.reduce((total, grupo) => {
      const totalGrupo = grupo.ventas
        .filter(v => ventasSeleccionadas.has(v.id_venta))
        .reduce((sum, v) => sum + v.total, 0);
      return total + totalGrupo;
    }, 0);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-gray-600 dark:bg-black bg-opacity-50 dark:bg-opacity-60 overflow-y-auto h-full w-full z-50 flex items-center justify-center">
      <div className="relative bg-white dark:bg-dark-elevated rounded-lg shadow-xl max-w-5xl w-full mx-4 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="sticky top-0 bg-white dark:bg-dark-elevated border-b border-gray-200 dark:border-dark-border px-6 py-4 rounded-t-lg z-10">
          <div className="flex justify-between items-start">
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-dark-text">
                Facturación Global
              </h3>
              <p className="text-sm text-gray-500 dark:text-dark-muted mt-1">
                Público en General (RFC: XAXX010101000)
              </p>
            </div>

            {/* Selector de fecha */}
            <div className="flex items-center gap-4 mr-4">
              <div className="flex flex-col">
                <label className="text-xs font-medium text-gray-500 dark:text-dark-muted mb-1">
                  Seleccionar fecha
                </label>
                <input
                  type="date"
                  value={fechaSeleccionada}
                  onChange={(e) => setFechaSeleccionada(e.target.value)}
                  max={getFechaMexico()}
                  disabled={loading || generandoFacturas}
                  className="px-3 py-2 border border-gray-300 dark:border-dark-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 disabled:bg-gray-100 dark:disabled:bg-dark-hover disabled:cursor-not-allowed bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                />
                <p className="text-xs text-gray-500 dark:text-dark-muted mt-1 capitalize">
                  {formatearFechaTexto(fechaSeleccionada)}
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 transition-colors"
              disabled={generandoFacturas}
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {loading ? (
            <div className="flex justify-center items-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
            </div>
          ) : grupos.length === 0 ? (
            <div className="text-center py-12">
              <svg
                className="mx-auto h-12 w-12 text-gray-400"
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
              <h3 className="mt-2 text-sm font-medium text-gray-900 dark:text-dark-text">
                No hay ventas para facturar
              </h3>
              <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted">
                No se encontraron ventas de público general pendientes de facturar para esta fecha.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Resumen general */}
              <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-700 rounded-lg p-4">
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div>
                    <p className="text-sm text-blue-600 dark:text-blue-400 font-medium">Total Ventas</p>
                    <p className="text-2xl font-bold text-blue-900 dark:text-blue-300">{totalVentas}</p>
                  </div>
                  <div>
                    <p className="text-sm text-blue-600 dark:text-blue-400 font-medium">Grupos</p>
                    <p className="text-2xl font-bold text-blue-900 dark:text-blue-300">{grupos.length}</p>
                  </div>
                  <div>
                    <p className="text-sm text-blue-600 dark:text-blue-400 font-medium">Total General</p>
                    <p className="text-2xl font-bold text-blue-900 dark:text-blue-300">
                      ${totalGeneral.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                  </div>
                </div>
              </div>

              {/* Grupos de ventas */}
              {grupos.map((grupo, idx) => {
                const todasSeleccionadas = grupo.ventas.every(v => ventasSeleccionadas.has(v.id_venta));
                const algunaSeleccionada = grupo.ventas.some(v => ventasSeleccionadas.has(v.id_venta));
                const ventasSeleccionadasGrupo = grupo.ventas.filter(v => ventasSeleccionadas.has(v.id_venta));

                return (
                  <div key={idx} className="border border-gray-200 dark:border-dark-border rounded-lg overflow-hidden">
                    {/* Header del grupo */}
                    <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3 border-b border-gray-200 dark:border-dark-border">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <input
                            type="checkbox"
                            checked={todasSeleccionadas}
                            ref={input => {
                              if (input) {
                                input.indeterminate = algunaSeleccionada && !todasSeleccionadas;
                              }
                            }}
                            onChange={() => toggleGrupoCompleto(grupo)}
                            className="h-5 w-5 text-primary-600 rounded border-gray-300 focus:ring-primary-500"
                          />
                          <div>
                            <h4 className="text-md font-semibold text-gray-900 dark:text-dark-text">
                              {grupo.formaPagoNombre}
                              <span className="ml-2 text-xs font-normal text-gray-500 dark:text-dark-muted">
                                (Código SAT: {grupo.formaPagoSAT})
                              </span>
                            </h4>
                            <p className="text-sm text-gray-600 dark:text-dark-subtle">
                              {ventasSeleccionadasGrupo.length} de {grupo.cantidadVentas} ventas seleccionadas
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-lg font-bold text-gray-900 dark:text-dark-text">
                            ${grupo.totalAgrupado.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </p>
                          <p className="text-xs text-gray-500 dark:text-dark-muted">Total del grupo</p>
                        </div>
                      </div>
                    </div>

                    {/* Lista de ventas */}
                    <div className="divide-y divide-gray-200 dark:divide-dark-border">
                      {grupo.ventas.map((venta) => (
                        <div
                          key={venta.id_venta}
                          className={`px-4 py-3 hover:bg-gray-50 dark:hover:bg-dark-hover transition-colors ${
                            ventasSeleccionadas.has(venta.id_venta) ? 'bg-blue-50 dark:bg-blue-900/20' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-3">
                              <input
                                type="checkbox"
                                checked={ventasSeleccionadas.has(venta.id_venta)}
                                onChange={() => toggleVentaSeleccion(venta.id_venta)}
                                className="h-4 w-4 text-primary-600 rounded border-gray-300 focus:ring-primary-500"
                              />
                              <div>
                                <p className="text-sm font-medium text-gray-900">
                                  Venta #{venta.folio}
                                </p>
                                <p className="text-xs text-gray-500">
                                  {new Date(venta.fecha).toLocaleString('es-MX')} &bull; {venta.detalles} productos
                                </p>
                              </div>
                            </div>
                            <div className="text-right">
                              <p className="text-sm font-semibold text-gray-900">
                                ${venta.total.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        {grupos.length > 0 && (
          <div className="sticky bottom-0 bg-white border-t border-gray-200 px-6 py-4 rounded-b-lg">
            <div className="flex justify-between items-center mb-4">
              <div>
                <p className="text-sm text-gray-600">
                  {ventasSeleccionadas.size} ventas seleccionadas • {calcularGruposSeleccionados().length} facturas a generar
                </p>
                <p className="text-lg font-bold text-gray-900">
                  Total: ${calcularTotalSeleccionado().toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>
              <div className="flex space-x-3">
                <button
                  onClick={onClose}
                  disabled={generandoFacturas}
                  className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={generarFacturas}
                  disabled={generandoFacturas || ventasSeleccionadas.size === 0}
                  className="px-4 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors inline-flex items-center"
                >
                  {generandoFacturas ? (
                    <>
                      <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Generando...
                    </>
                  ) : (
                    <>
                      <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      Generar {calcularGruposSeleccionados().length} {calcularGruposSeleccionados().length === 1 ? 'Factura' : 'Facturas'}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
