import { useState } from 'react'

interface PagoCredito {
  id: number
  monto: number
  metodo_pago: string
  fecha_pago: string
  referencia: string | null
  rep_uuid: string | null
  rep_uid: string | null
  rep_status: 'timbrado' | 'error' | 'cancelado' | null
  rep_fecha_timbrado: string | null
}

interface CreditoFacturado {
  id: number
  total: number
  saldo: number
  estado: 'pendiente' | 'parcial' | 'vencido' | 'liquidado' | 'cancelado'
  fecha_credito: string
  fecha_vencimiento: string
  cliente: {
    id_cliente: number
    nombre: string
    apellidos: string
    rfc: string
    email?: string
  }
  venta: {
    id_venta: number
    folio: string
    fecha: string
    total: number
    cfdi_uuid: string | null
    cfdi_status: string | null
    cfdi_folio_serie: string | null
    sucursal?: { id_sucursal: number; nombre: string }
  }
  pagos: PagoCredito[]
}

interface ListaVentasCreditoProps {
  creditos: CreditoFacturado[]
  loading: boolean
  onVerFactura?: (cfdiUuid: string) => void
  onVerAbono?: (repUuid: string) => void
}

const ListaVentasCredito = ({ creditos, loading, onVerFactura, onVerAbono }: ListaVentasCreditoProps) => {
  const [expandedId, setExpandedId] = useState<number | null>(null)

  const toggleExpand = (id: number) => {
    setExpandedId(expandedId === id ? null : id)
  }

  const formatearFecha = (fecha: string) => {
    return new Date(fecha).toLocaleDateString('es-MX', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  }

  const formatearMonto = (monto: number) => {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
    }).format(monto)
  }

  const getEstadoBadge = (estado: string) => {
    switch (estado) {
      case 'pendiente':
        return 'bg-amber-100 text-amber-800'
      case 'parcial':
        return 'bg-blue-100 text-blue-800'
      case 'vencido':
        return 'bg-red-100 text-red-800'
      case 'liquidado':
        return 'bg-green-100 text-green-800'
      case 'cancelado':
        return 'bg-gray-100 text-gray-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  const getRepBadge = (pago: PagoCredito) => {
    if (pago.rep_status === 'timbrado') {
      return 'bg-green-100 text-green-800'
    }
    if (pago.rep_status === 'error') {
      return 'bg-red-100 text-red-800'
    }
    if (pago.rep_status === 'cancelado') {
      return 'bg-gray-100 text-gray-800'
    }
    return 'bg-slate-100 text-slate-500'
  }

  const getRepLabel = (pago: PagoCredito) => {
    if (pago.rep_status === 'timbrado') return 'Timbrado'
    if (pago.rep_status === 'error') return 'Error'
    if (pago.rep_status === 'cancelado') return 'Cancelado'
    return 'Sin timbrar'
  }

  if (loading) {
    return (
      <div className="flex justify-center items-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-slate-600"></div>
      </div>
    )
  }

  if (creditos.length === 0) {
    return (
      <div className="text-center py-12">
        <svg
          className="mx-auto h-12 w-12 text-gray-400"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"
          />
        </svg>
        <h3 className="mt-2 text-sm font-medium text-gray-900 dark:text-dark-text">
          No hay ventas a crédito facturadas
        </h3>
        <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted">
          Las ventas a crédito con CFDI timbrado aparecerán aquí.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="bg-blue-50 dark:bg-blue-900/20 border-l-4 border-blue-400 dark:border-blue-700 p-4 mb-4">
        <div className="flex">
          <div className="flex-shrink-0">
            <svg className="h-5 w-5 text-blue-400 dark:text-blue-400" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
            </svg>
          </div>
          <div className="ml-3">
            <p className="text-sm text-blue-700 dark:text-blue-300">
              Ventas facturadas con método de pago PPD (Pago en Parcialidades o Diferido).
              Expande cada venta para ver los abonos y sus complementos de pago (REP).
              Total: <strong>{creditos.length}</strong>
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-dark-elevated shadow overflow-hidden sm:rounded-md">
        <ul className="divide-y divide-gray-200 dark:divide-dark-border">
          {creditos.map((credito) => {
            const pagosConTimbrado = credito.pagos.filter(p => p.rep_status === 'timbrado').length
            const totalAbonado = Number(credito.total) - Number(credito.saldo)

            return (
              <li key={credito.id}>
                <div className="px-4 py-4 sm:px-6">
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <p className="text-sm font-medium text-primary-600 truncate">
                            {credito.venta.cfdi_folio_serie || `Venta #${credito.venta.folio}`}
                          </p>
                          <div className="mt-2 flex items-center text-sm text-gray-500 dark:text-dark-muted">
                            <svg className="flex-shrink-0 mr-1.5 h-5 w-5 text-gray-400 dark:text-dark-muted" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" />
                            </svg>
                            Vence: {formatearFecha(credito.fecha_vencimiento)}
                          </div>
                        </div>
                        <div className="ml-2 flex flex-col items-end">
                          <div className="flex items-center space-x-2">
                            <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getEstadoBadge(credito.estado)}`}>
                              {credito.estado.charAt(0).toUpperCase() + credito.estado.slice(1)}
                            </span>
                            <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-blue-100 text-blue-800">
                              {credito.pagos.length} abono(s)
                            </span>
                          </div>
                          <p className="mt-2 text-lg font-bold text-gray-900 dark:text-dark-text">
                            {formatearMonto(Number(credito.total))}
                          </p>
                          {Number(credito.saldo) > 0 && (
                            <p className="text-xs text-red-600">
                              Saldo: {formatearMonto(Number(credito.saldo))}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mt-2 sm:flex sm:justify-between">
                        <div className="sm:flex">
                          <p className="flex items-center text-sm text-gray-500 dark:text-dark-muted">
                            <svg className="flex-shrink-0 mr-1.5 h-5 w-5 text-gray-400 dark:text-dark-muted" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                            </svg>
                            {credito.cliente.nombre} {credito.cliente.apellidos}
                            <span className="ml-2 text-gray-400 dark:text-dark-muted">({credito.cliente.rfc})</span>
                          </p>
                          {credito.venta.sucursal && (
                            <p className="mt-2 flex items-center text-sm text-gray-500 dark:text-dark-muted sm:mt-0 sm:ml-6">
                              <svg className="flex-shrink-0 mr-1.5 h-5 w-5 text-gray-400 dark:text-dark-muted" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                              </svg>
                              {credito.venta.sucursal.nombre}
                            </p>
                          )}
                        </div>
                        <div className="mt-2 sm:mt-0 text-sm text-gray-500 dark:text-dark-muted">
                          Abonado: {formatearMonto(totalAbonado)} ({pagosConTimbrado}/{credito.pagos.length} timbrados)
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Botones de acción */}
                  <div className="mt-4 flex items-center justify-between">
                    <button
                      onClick={() => toggleExpand(credito.id)}
                      className="text-sm text-primary-600 hover:text-primary-800 font-medium flex items-center"
                    >
                      {expandedId === credito.id ? (
                        <>
                          <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                          </svg>
                          Ocultar abonos
                        </>
                      ) : (
                        <>
                          <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                          Ver {credito.pagos.length} abono(s)
                        </>
                      )}
                    </button>

                    {onVerFactura && credito.venta.cfdi_uuid && (
                      <button
                        onClick={() => onVerFactura(credito.venta.cfdi_uuid!)}
                        className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-medium hover:bg-slate-800 transition-colors inline-flex items-center"
                      >
                        <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                        Ver Factura PPD
                      </button>
                    )}
                  </div>

                  {/* Detalles expandibles - Abonos */}
                  {expandedId === credito.id && (
                    <div className="mt-4 bg-gray-50 dark:bg-dark-surface rounded-lg p-4">
                      <h4 className="text-sm font-medium text-gray-900 dark:text-dark-text mb-3">
                        Abonos registrados:
                      </h4>
                      {credito.pagos.length === 0 ? (
                        <p className="text-sm text-gray-500 dark:text-dark-muted">No hay abonos registrados.</p>
                      ) : (
                        <div className="space-y-2">
                          {credito.pagos.map((pago) => (
                            <div
                              key={pago.id}
                              className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 p-3 bg-white dark:bg-dark-elevated rounded border border-gray-200 dark:border-dark-border"
                            >
                              <div className="flex-1">
                                <div className="flex items-center gap-2">
                                  <p className="text-sm font-semibold text-gray-900 dark:text-dark-text">
                                    {formatearMonto(Number(pago.monto))}
                                  </p>
                                  <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getRepBadge(pago)}`}>
                                    {getRepLabel(pago)}
                                  </span>
                                </div>
                                <p className="text-xs text-gray-500 dark:text-dark-muted mt-1">
                                  {formatearFecha(pago.fecha_pago)} &middot; {pago.metodo_pago}
                                  {pago.referencia && ` \u00b7 Ref: ${pago.referencia}`}
                                </p>
                                {pago.rep_uuid && (
                                  <p className="text-xs text-gray-400 dark:text-dark-muted font-mono mt-0.5 truncate">
                                    UUID: {pago.rep_uuid}
                                  </p>
                                )}
                              </div>
                              {onVerAbono && pago.rep_status === 'timbrado' && pago.rep_uuid && (
                                <button
                                  onClick={() => onVerAbono(pago.rep_uuid!)}
                                  className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-medium hover:bg-slate-800 transition-colors inline-flex items-center flex-shrink-0"
                                >
                                  <svg className="w-3.5 h-3.5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                  </svg>
                                  Ver Factura
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

export default ListaVentasCredito
