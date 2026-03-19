import { useState, useEffect } from 'react';
import {
  AgingCarteraResult,
  AgingRange,
  getAgingCartera,
  formatCurrency
} from '../../services/creditosService';

interface AgingCarteraReportProps {
  isOpen: boolean;
  onClose: () => void;
}

// Colores para cada rango
const RANGE_COLORS = [
  { bg: 'bg-green-100', text: 'text-green-800', bar: 'bg-green-500' },
  { bg: 'bg-yellow-100', text: 'text-yellow-800', bar: 'bg-yellow-500' },
  { bg: 'bg-orange-100', text: 'text-orange-800', bar: 'bg-orange-500' },
  { bg: 'bg-red-100', text: 'text-red-800', bar: 'bg-red-500' },
  { bg: 'bg-red-200', text: 'text-red-900', bar: 'bg-red-600' },
  { bg: 'bg-red-300', text: 'text-red-900', bar: 'bg-red-700' }
];

function AgingCarteraReport({ isOpen, onClose }: AgingCarteraReportProps) {
  const [data, setData] = useState<AgingCarteraResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedRange, setExpandedRange] = useState<number | null>(null);

  useEffect(() => {
    if (isOpen) {
      cargarDatos();
    }
  }, [isOpen]);

  const cargarDatos = async () => {
    try {
      setLoading(true);
      const result = await getAgingCartera();
      setData(result);
    } catch (error) {
      console.error('Error al cargar aging:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleExpand = (index: number) => {
    setExpandedRange(expandedRange === index ? null : index);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
        {/* Overlay */}
        <div
          className="fixed inset-0 bg-gray-500 bg-opacity-75 dark:bg-black dark:opacity-60 transition-opacity"
          onClick={onClose}
        />

        {/* Modal */}
        <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-4xl sm:w-full">
          {/* Header */}
          <div className="bg-gradient-to-r from-indigo-600 to-indigo-800 px-6 py-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-semibold text-white">
                  Antigüedad de saldos
                </h3>
                <p className="text-indigo-200 text-sm">
                  Cuentas por cobrar por tiempo de atraso
                </p>
              </div>
              <button
                onClick={onClose}
                className="text-white hover:text-indigo-200"
              >
                <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          {/* Content */}
          <div className="px-6 py-4 max-h-[70vh] overflow-y-auto bg-white dark:bg-dark-elevated">
            {loading ? (
              <div className="flex justify-center items-center py-12">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
              </div>
            ) : data ? (
              <>
                {/* Fecha de corte */}
                <div className="text-sm text-gray-500 dark:text-dark-muted mb-4">
                  Fecha de corte: <span className="font-medium">{data.fecha_corte}</span>
                </div>

                {/* Resumen */}
                <div className="grid grid-cols-3 gap-4 mb-6">
                  <div className="bg-gray-50 dark:bg-dark-surface rounded-lg p-4 text-center">
                    <dt className="text-sm text-gray-500 dark:text-dark-muted">Total Cartera</dt>
                    <dd className="mt-1 text-2xl font-bold text-gray-900 dark:text-dark-text">
                      {formatCurrency(data.total_cartera)}
                    </dd>
                  </div>
                  <div className="bg-green-50 dark:bg-green-900/30 rounded-lg p-4 text-center">
                    <dt className="text-sm text-gray-500 dark:text-dark-muted">Cartera Corriente</dt>
                    <dd className="mt-1 text-2xl font-bold text-green-600">
                      {formatCurrency(data.total_corriente)}
                    </dd>
                    <dd className="text-xs text-green-500">
                      {data.total_cartera > 0
                        ? `${((data.total_corriente / data.total_cartera) * 100).toFixed(1)}%`
                        : '0%'}
                    </dd>
                  </div>
                  <div className="bg-red-50 dark:bg-red-900/30 rounded-lg p-4 text-center">
                    <dt className="text-sm text-gray-500 dark:text-dark-muted">Cartera Vencida</dt>
                    <dd className="mt-1 text-2xl font-bold text-red-600">
                      {formatCurrency(data.total_vencida)}
                    </dd>
                    <dd className="text-xs text-red-500">
                      {data.total_cartera > 0
                        ? `${((data.total_vencida / data.total_cartera) * 100).toFixed(1)}%`
                        : '0%'}
                    </dd>
                  </div>
                </div>

                {/* Gráfico de barras */}
                <div className="mb-6">
                  <h4 className="text-sm font-medium text-gray-700 dark:text-dark-subtle mb-3">Distribución por antigüedad</h4>
                  <div className="h-8 flex rounded-lg overflow-hidden">
                    {data.rangos.map((rango, index) => (
                      rango.porcentaje > 0 && (
                        <div
                          key={index}
                          className={`${RANGE_COLORS[index]?.bar || 'bg-gray-400'} relative group cursor-pointer`}
                          style={{ width: `${rango.porcentaje}%` }}
                          title={`${rango.rango}: ${formatCurrency(rango.monto_total)} (${rango.porcentaje}%)`}
                        >
                          <div className="absolute inset-0 flex items-center justify-center">
                            {rango.porcentaje >= 10 && (
                              <span className="text-xs font-medium text-white">
                                {rango.porcentaje.toFixed(0)}%
                              </span>
                            )}
                          </div>
                        </div>
                      )
                    ))}
                  </div>
                </div>

                {/* Tabla de rangos */}
                <div className="space-y-3">
                  {data.rangos.map((rango: AgingRange, index: number) => (
                    <div key={index} className="border dark:border-dark-border rounded-lg overflow-hidden">
                      {/* Header del rango */}
                      <button
                        onClick={() => toggleExpand(index)}
                        className={`w-full px-4 py-3 flex items-center justify-between ${RANGE_COLORS[index]?.bg || 'bg-gray-100'} hover:opacity-90 transition-opacity`}
                      >
                        <div className="flex items-center gap-4">
                          <span className={`font-medium ${RANGE_COLORS[index]?.text || 'text-gray-800'}`}>
                            {rango.rango}
                          </span>
                          <span className="text-sm text-gray-600 dark:text-dark-subtle">
                            {rango.cantidad} crédito{rango.cantidad !== 1 ? 's' : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-4">
                          <span className={`font-bold ${RANGE_COLORS[index]?.text || 'text-gray-800'}`}>
                            {formatCurrency(rango.monto_total)}
                          </span>
                          <span className="text-sm text-gray-500 dark:text-dark-muted">
                            ({rango.porcentaje.toFixed(1)}%)
                          </span>
                          <svg
                            className={`w-5 h-5 text-gray-500 dark:text-dark-muted transform transition-transform ${expandedRange === index ? 'rotate-180' : ''}`}
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        </div>
                      </button>

                      {/* Detalle de créditos */}
                      {expandedRange === index && rango.creditos.length > 0 && (
                        <div className="border-t">
                          <table className="min-w-full divide-y divide-gray-200 dark:divide-dark-border">
                            <thead className="bg-gray-50 dark:bg-dark-surface">
                              <tr>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase">
                                  ID
                                </th>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase">
                                  Cliente
                                </th>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase">
                                  RFC
                                </th>
                                <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 dark:text-dark-muted uppercase">
                                  Saldo
                                </th>
                                <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 dark:text-dark-muted uppercase">
                                  Días Vencido
                                </th>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase">
                                  Vencimiento
                                </th>
                              </tr>
                            </thead>
                            <tbody className="bg-white dark:bg-dark-elevated divide-y divide-gray-200 dark:divide-dark-border">
                              {rango.creditos.map((credito) => (
                                <tr key={credito.id} className="hover:bg-gray-50 dark:hover:bg-dark-hover">
                                  <td className="px-4 py-2 text-sm font-medium text-gray-900 dark:text-dark-text">
                                    #{credito.id}
                                  </td>
                                  <td className="px-4 py-2 text-sm text-gray-900 dark:text-dark-text">
                                    {credito.cliente_nombre}
                                  </td>
                                  <td className="px-4 py-2 text-sm text-gray-500 dark:text-dark-muted">
                                    {credito.cliente_rfc || '-'}
                                  </td>
                                  <td className="px-4 py-2 text-sm text-right font-medium text-gray-900 dark:text-dark-text">
                                    {formatCurrency(credito.saldo)}
                                  </td>
                                  <td className="px-4 py-2 text-sm text-center">
                                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                                      credito.dias_vencido === 0
                                        ? 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-400'
                                        : credito.dias_vencido <= 30
                                        ? 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-400'
                                        : credito.dias_vencido <= 60
                                        ? 'bg-orange-100 dark:bg-orange-900/30 text-orange-800 dark:text-orange-400'
                                        : 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-400'
                                    }`}>
                                      {credito.dias_vencido} días
                                    </span>
                                  </td>
                                  <td className="px-4 py-2 text-sm text-gray-500 dark:text-dark-muted">
                                    {credito.fecha_vencimiento}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {expandedRange === index && rango.creditos.length === 0 && (
                        <div className="px-4 py-6 text-center text-sm text-gray-500 dark:text-dark-muted bg-white dark:bg-dark-elevated">
                          No hay créditos en este rango
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="text-center py-12 text-gray-500 dark:text-dark-muted">
                No se pudo cargar el reporte
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="bg-gray-50 dark:bg-dark-surface px-6 py-4 flex justify-between items-center">
            <button
              onClick={cargarDatos}
              disabled={loading}
              className="inline-flex items-center px-4 py-2 border border-gray-300 dark:border-dark-border text-sm font-medium rounded-md text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover disabled:opacity-50"
            >
              <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              Actualizar
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated border border-gray-300 dark:border-dark-border rounded-md hover:bg-gray-50 dark:hover:bg-dark-hover"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default AgingCarteraReport;
