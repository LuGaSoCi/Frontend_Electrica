import type { Factura } from '../../types/facturaWidget'

interface ListaFacturasProps {
  facturas: Factura[]
  onSelect?: (factura: Factura) => void
  selectedId?: string
}

const ListaFacturas = ({ facturas, onSelect, selectedId }: ListaFacturasProps) => {
  const formatearFecha = (fecha: string) => {
    return new Date(fecha).toLocaleDateString('es-MX', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  }

  const formatearMoneda = (cantidad: number, moneda: string = 'MXN') => {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: moneda,
    }).format(cantidad)
  }

  const getEstadoBadge = (estado?: string) => {
    switch (estado) {
      case 'pagada':
        return 'bg-emerald-50 text-emerald-700'
      case 'cancelada':
        return 'bg-red-50 text-red-700'
      default:
        return 'bg-amber-50 text-amber-700'
    }
  }

  if (facturas.length === 0) {
    return (
      <div className="bg-white dark:bg-dark-elevated rounded-xl border border-slate-200 dark:border-dark-border shadow-sm transition-all duration-200 hover:shadow-md p-6">
        <h3 className="text-sm font-medium text-slate-700 dark:text-dark-subtle mb-5 uppercase tracking-wide">
          Facturas
        </h3>
        <div className="text-center py-12">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-slate-100 dark:bg-dark-hover flex items-center justify-center">
            <svg className="w-8 h-8 text-slate-400 dark:text-dark-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <p className="text-sm text-slate-500 dark:text-dark-muted font-light">No hay facturas registradas</p>
          <p className="text-xs text-slate-400 dark:text-dark-muted mt-1">Crea una nueva factura para comenzar</p>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white dark:bg-dark-elevated rounded-xl border border-slate-200 dark:border-dark-border shadow-sm p-6">
      <h3 className="text-sm font-medium text-slate-700 dark:text-dark-subtle mb-5 uppercase tracking-wide">
        Facturas <span className="text-slate-400 dark:text-dark-muted font-normal">({facturas.length})</span>
      </h3>
      <div className="space-y-3 max-h-[600px] overflow-y-auto">
        {facturas.map((factura) => (
          <div
            key={factura.id || Math.random()}
            className={`border rounded-lg p-4 transition-colors bg-white dark:bg-dark-surface cursor-pointer ${
              selectedId && factura.id === selectedId
                ? 'border-slate-900 dark:border-dark-text ring-1 ring-slate-900/10 dark:ring-dark-text/10'
                : 'border-slate-200 dark:border-dark-border hover:border-slate-300 dark:hover:border-dark-hover'
            }`}
            onClick={() => onSelect && onSelect(factura)}
          >
            <div className="flex justify-between items-start mb-3">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-sm font-medium text-slate-900 dark:text-dark-text">
                    {factura.esComplementoPago ? 'Complemento de Pago' : 'Factura'}
                  </span>
                  {factura.estado && (
                    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${getEstadoBadge(factura.estado)}`}>
                      {factura.estado.charAt(0).toUpperCase() + factura.estado.slice(1)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-dark-muted font-light">
                  {factura.cliente?.nombre || 'Cliente no especificado'}
                </p>
              </div>
              <div className="text-right ml-4">
                <p className="text-base font-semibold text-slate-900 dark:text-dark-text">
                  {formatearMoneda(factura.total || 0, factura.moneda || 'MXN')}
                </p>
                <p className="text-xs text-slate-400 dark:text-dark-muted mt-0.5">
                  {factura.fecha ? formatearFecha(factura.fecha) : 'Sin fecha'}
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-slate-100 dark:border-dark-border">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-dark-muted">
                {factura.esComplementoPago ? (
                  <>
                    <span>Complemento de pago</span>
                    <span>Monto del abono: {formatearMoneda(factura.montoPagoReal || factura.total || 0, factura.moneda || 'MXN')}</span>
                  </>
                ) : (
                  <>
                    <span>{factura.conceptos?.length || 0} concepto(s)</span>
                    <div className="flex gap-3">
                      <span>Subtotal: {formatearMoneda(factura.subtotal || 0, factura.moneda || 'MXN')}</span>
                      {(factura.totalImpuestos || 0) > 0 && (
                        <span>IVA: {formatearMoneda(factura.totalImpuestos || 0, factura.moneda || 'MXN')}</span>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default ListaFacturas

