import { useState } from 'react'
import type { VentaFacturada } from '../../types/facturaWidget'
import { FileText, Eye, Calendar, DollarSign, Building, User, Package } from 'lucide-react'

interface ListaVentasFacturadasProps {
  ventas: VentaFacturada[]
  loading: boolean
  onVerFactura: (venta: VentaFacturada) => void
}

const ListaVentasFacturadas = ({
  ventas,
  loading,
  onVerFactura
}: ListaVentasFacturadasProps) => {
  const [ventaExpandida, setVentaExpandida] = useState<number | null>(null)

  const formatearFecha = (fecha: string | undefined) => {
    if (!fecha) return 'N/A'

    try {
      const d = new Date(fecha)
      return d.toLocaleDateString('es-MX', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      })
    } catch (error) {
      console.error('Error al formatear fecha:', fecha, error)
      return 'Fecha inválida'
    }
  }

  const formatearMoneda = (monto: number) => {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN'
    }).format(monto)
  }

  const toggleExpandir = (idVenta: number) => {
    setVentaExpandida(ventaExpandida === idVenta ? null : idVenta)
  }

  if (loading) {
    return (
      <div className="flex justify-center items-center p-8">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  if (ventas.length === 0) {
    return (
      <div className="text-center p-8 bg-gray-50 dark:bg-dark-surface rounded-lg">
        <FileText className="mx-auto h-12 w-12 text-gray-400 dark:text-dark-muted mb-4" />
        <p className="text-gray-600 dark:text-dark-muted">No se encontraron ventas facturadas</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-700 rounded-lg p-4 mb-4">
        <p className="text-sm text-blue-800 dark:text-blue-300">
          <strong>{ventas.length}</strong> venta{ventas.length !== 1 ? 's' : ''} facturada{ventas.length !== 1 ? 's' : ''} encontrada{ventas.length !== 1 ? 's' : ''}
        </p>
      </div>

      {ventas.map((venta) => (
        <div
          key={venta.id_venta}
          className="bg-white dark:bg-dark-elevated border border-gray-200 dark:border-dark-border rounded-lg shadow-sm hover:shadow-md transition-shadow duration-200"
        >
          {/* Header de la venta */}
          <div className="p-4 border-b border-gray-200 dark:border-dark-border">
            <div className="flex justify-between items-start">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <FileText className="h-5 w-5 text-blue-600" />
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-dark-text">
                    {venta.folio}
                  </h3>
                  <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                    venta.cfdi_status === 'timbrado'
                      ? 'bg-green-100 text-green-800'
                      : venta.cfdi_status === 'cancelado'
                      ? 'bg-red-100 text-red-800'
                      : 'bg-yellow-100 text-yellow-800'
                  }`}>
                    {venta.cfdi_status.toUpperCase()}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                  <div className="flex items-center gap-2 text-gray-600 dark:text-dark-muted">
                    <Building className="h-4 w-4" />
                    <span>{venta.sucursal.nombre}</span>
                  </div>
                  <div className="flex items-center gap-2 text-gray-600 dark:text-dark-muted">
                    <User className="h-4 w-4" />
                    <span>{venta.cliente.nombre} {venta.cliente.apellidos}</span>
                  </div>
                  <div className="flex items-center gap-2 text-gray-600 dark:text-dark-muted">
                    <Calendar className="h-4 w-4" />
                    <span>{formatearFecha(venta.fecha)}</span>
                  </div>
                </div>
              </div>

              <div className="text-right">
                <div className="flex items-center gap-2 text-2xl font-bold text-gray-900 dark:text-dark-text mb-1">
                  <DollarSign className="h-6 w-6" />
                  {formatearMoneda(venta.total)}
                </div>
                <p className="text-xs text-gray-500 dark:text-dark-muted">
                  IVA: {formatearMoneda(venta.monto_iva)}
                </p>
              </div>
            </div>
          </div>

          {/* Información CFDI */}
          <div className="p-4 bg-gray-50 dark:bg-dark-surface">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm mb-3">
              <div>
                <span className="font-medium text-gray-700 dark:text-dark-subtle">UUID:</span>
                <p className="text-gray-600 dark:text-dark-muted font-mono text-xs break-all">{venta.cfdi_uuid}</p>
              </div>
              {venta.cfdi_folio_serie && (
                <div>
                  <span className="font-medium text-gray-700 dark:text-dark-subtle">Folio Fiscal:</span>
                  <p className="text-gray-600 dark:text-dark-muted">{venta.cfdi_folio_serie}</p>
                </div>
              )}
              {venta.cfdi_fecha_timbrado && (
                <div>
                  <span className="font-medium text-gray-700 dark:text-dark-subtle">Fecha Timbrado:</span>
                  <p className="text-gray-600 dark:text-dark-muted">{formatearFecha(venta.cfdi_fecha_timbrado)}</p>
                </div>
              )}
              <div>
                <span className="font-medium text-gray-700 dark:text-dark-subtle">Método de Pago:</span>
                <p className="text-gray-600 dark:text-dark-muted">{venta.tipoPago.tipo}</p>
              </div>
            </div>

            {/* Botones de acción */}
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => toggleExpandir(venta.id_venta)}
                className="flex items-center gap-2 px-3 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
              >
                <Package className="h-4 w-4" />
                {ventaExpandida === venta.id_venta ? 'Ocultar' : 'Ver'} Productos
              </button>

              <button
                onClick={() => onVerFactura(venta)}
                className="flex items-center gap-2 px-3 py-2 text-sm bg-slate-900 text-white rounded hover:bg-slate-800 transition-colors"
              >
                <Eye className="h-4 w-4" />
                Ver/Descargar
              </button>
            </div>
          </div>

          {/* Detalles expandibles */}
          {ventaExpandida === venta.id_venta && venta.detalles.length > 0 && (
            <div className="p-4 border-t border-gray-200 dark:border-dark-border">
              <h4 className="font-semibold text-gray-900 dark:text-dark-text mb-3 flex items-center gap-2">
                <Package className="h-5 w-5 text-blue-600" />
                Productos ({venta.detalles.length})
              </h4>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200 dark:divide-dark-border">
                  <thead className="bg-gray-50 dark:bg-dark-surface">
                    <tr>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase">Producto</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase">Categoría</th>
                      <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 dark:text-dark-muted uppercase">Cantidad</th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 dark:text-dark-muted uppercase">Precio Unit.</th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 dark:text-dark-muted uppercase">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white dark:bg-dark-elevated divide-y divide-gray-200 dark:divide-dark-border">
                    {venta.detalles.map((detalle) => (
                      <tr key={detalle.id_detalle} className="hover:bg-gray-50 dark:hover:bg-dark-hover">
                        <td className="px-4 py-3 text-sm text-gray-900 dark:text-dark-text">{detalle.producto.nombre}</td>
                        <td className="px-4 py-3 text-sm text-gray-600 dark:text-dark-muted">
                          {detalle.producto.categoria?.nombre || 'Sin categoría'}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-900 dark:text-dark-text text-center">{detalle.cantidad}</td>
                        <td className="px-4 py-3 text-sm text-gray-900 dark:text-dark-text text-right">
                          {formatearMoneda(detalle.precio_unitario)}
                        </td>
                        <td className="px-4 py-3 text-sm font-semibold text-gray-900 dark:text-dark-text text-right">
                          {formatearMoneda(detalle.cantidad * detalle.precio_unitario)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-gray-50 dark:bg-dark-surface">
                    <tr>
                      <td colSpan={4} className="px-4 py-3 text-sm font-semibold text-gray-900 dark:text-dark-text text-right">
                        Subtotal sin IVA:
                      </td>
                      <td className="px-4 py-3 text-sm font-semibold text-gray-900 dark:text-dark-text text-right">
                        {formatearMoneda(venta.subtotal_sin_iva)}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={4} className="px-4 py-2 text-sm font-semibold text-gray-900 dark:text-dark-text text-right">
                        IVA (16%):
                      </td>
                      <td className="px-4 py-2 text-sm font-semibold text-gray-900 dark:text-dark-text text-right">
                        {formatearMoneda(venta.monto_iva)}
                      </td>
                    </tr>
                    <tr className="bg-blue-50 dark:bg-blue-900/20">
                      <td colSpan={4} className="px-4 py-3 text-base font-bold text-gray-900 dark:text-dark-text text-right">
                        TOTAL:
                      </td>
                      <td className="px-4 py-3 text-base font-bold text-blue-600 dark:text-blue-400 text-right">
                        {formatearMoneda(venta.total)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

export default ListaVentasFacturadas
