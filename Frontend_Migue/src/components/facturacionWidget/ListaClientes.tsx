import { useState } from 'react'
import type { ClienteResponse, ClienteCombinado } from '../../types/facturaWidget'
import FacturaBackendService from '../../services/facturaBackendService'
import { showSuccess, showError, showWarning, showConfirm, showInfo } from '../../utils/sweetAlert'

interface ListaClientesProps {
  clientes: ClienteCombinado[]
  apiService: FacturaBackendService | null
  onEditar: (cliente: ClienteCombinado) => void
  onEliminar: (uid: string) => void
  onCrearFactura?: (cliente: ClienteCombinado) => void
  onSincronizar?: (cliente: ClienteCombinado) => void
  loading?: boolean
}

const ListaClientes = ({ clientes, apiService, onEditar, onEliminar, onCrearFactura, onSincronizar, loading }: ListaClientesProps) => {
  const [eliminandoId, setEliminandoId] = useState<string | null>(null)
  const [sincronizandoId, setSincronizandoId] = useState<number | null>(null)
  const [filtro, setFiltro] = useState('')
  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'sincronizados' | 'locales'>('todos')

  const handleEliminar = async (uid: string, razonSocial: string) => {
    if (!apiService) {
      await showError('Servicio de API no disponible')
      return
    }

    if (!await showConfirm(`¿Estás seguro de eliminar al cliente "${razonSocial}"?\n\nNota: Solo se pueden eliminar clientes que no tengan CFDIs creados.`)) {
      return
    }

    setEliminandoId(uid)
    try {
      const response = await apiService.eliminarCliente(uid)
      if (response.success) {
        await showSuccess(response.message || 'Cliente eliminado exitosamente')
        onEliminar(uid)
      } else {
        await showError(response.error || 'Error al eliminar el cliente')
      }
    } catch (err) {
      await showError(err instanceof Error ? err.message : 'Error desconocido')
    } finally {
      setEliminandoId(null)
    }
  }

  if (loading) {
    return (
      <div className="bg-white dark:bg-dark-elevated rounded-xl border border-slate-200 dark:border-dark-border shadow-sm p-8">
        <div className="flex items-center justify-center py-12">
          <svg className="animate-spin h-8 w-8 text-slate-400 dark:text-dark-muted" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        </div>
      </div>
    )
  }

  const handleSincronizar = async (cliente: ClienteCombinado) => {
    if (!onSincronizar || !cliente.id_cliente_local) {
      return
    }

    setSincronizandoId(cliente.id_cliente_local)
    try {
      await onSincronizar(cliente)
    } finally {
      setSincronizandoId(null)
    }
  }

  const clientesFiltrados = clientes.filter((cliente) => {
    // Filtro por estado (todos/sincronizados/locales)
    if (filtroEstado === 'sincronizados' && !cliente.sincronizado) return false
    if (filtroEstado === 'locales' && cliente.sincronizado) return false

    // Filtro por texto
    if (!filtro.trim()) return true
    const term = filtro.trim().toLowerCase()
    const razon = cliente.RazonSocial?.toLowerCase() || ''
    const rfc = cliente.RFC?.toLowerCase() || ''
    return razon.includes(term) || rfc.includes(term)
  })

  const totalSincronizados = clientes.filter(c => c.sincronizado).length
  const totalLocales = clientes.filter(c => !c.sincronizado).length

  if (clientes.length === 0) {
    return (
      <div className="bg-white dark:bg-dark-elevated rounded-xl border border-slate-200 dark:border-dark-border shadow-sm p-8">
        <h3 className="text-lg font-light text-slate-900 dark:text-dark-text mb-4">Clientes</h3>
        <div className="text-center py-12">
          <svg className="mx-auto h-12 w-12 text-slate-400 dark:text-dark-muted mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
          <p className="text-sm text-slate-500 dark:text-dark-muted mb-2">No hay clientes registrados</p>
          <p className="text-xs text-slate-400 dark:text-dark-muted">Los clientes que crees aparecerán aquí</p>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white dark:bg-dark-elevated rounded-xl border border-slate-200 dark:border-dark-border shadow-sm p-8">
      <div className="flex flex-col gap-3 sm:gap-4 mb-4 sm:mb-6">
        <div className="flex items-center justify-between">
          <h3 className="text-base sm:text-lg font-light text-slate-900 dark:text-dark-text">
            Clientes <span className="text-slate-400 dark:text-dark-muted font-normal">({clientes.length})</span>
          </h3>
          <div className="flex gap-2 text-xs">
            <span className="px-2 py-1 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 rounded">
              ✓ {totalSincronizados} Sync
            </span>
            
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="w-full">
            <label className="block text-xs font-medium text-slate-600 dark:text-dark-subtle mb-2">
              Buscar
            </label>
            <input
              type="text"
              value={filtro}
              onChange={(e) => setFiltro(e.target.value)}
              placeholder="Nombre o RFC"
              className="w-full px-3 py-2 border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text bg-white dark:bg-dark-input placeholder:text-slate-400 dark:placeholder:text-dark-muted focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent"
            />
          </div>
        </div>
      </div>
      <div className="space-y-2 sm:space-y-3 md:space-y-4">
        {clientesFiltrados.map((cliente) => (
          <div
            key={cliente.UID}
            className="border border-slate-200 dark:border-dark-border rounded-lg p-3 sm:p-4 md:p-5 hover:border-slate-300 dark:hover:border-dark-border transition-colors"
          >
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-start gap-3 mb-2 sm:mb-3">
                  <div className="w-8 sm:w-10 h-8 sm:h-10 rounded-full bg-slate-100 dark:bg-dark-hover flex items-center justify-center flex-shrink-0">
                    <span className="text-xs sm:text-sm font-medium text-slate-600 dark:text-dark-subtle">
                      {cliente.RazonSocial.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h4 className="text-sm sm:text-base font-medium text-slate-900 dark:text-dark-text truncate">
                        {cliente.RazonSocial}
                      </h4>
                      {cliente.sincronizado ? (
                        <span className="px-2 py-0.5 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 text-xs rounded flex-shrink-0" title="Cliente sincronizado con Factura.com">
                          ✓ Sync
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-xs rounded flex-shrink-0" title="Cliente solo en base de datos local">
                          ⚠ Local
                        </span>
                      )}
                    </div>
                    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 sm:gap-3 text-xs text-slate-500 dark:text-dark-muted">
                      <span className="font-mono">{cliente.RFC}</span>
                      {cliente.Contacto?.Email && (
                        <span className="truncate" title={
                          [cliente.Contacto.Email, cliente.Contacto.Email2, cliente.Contacto.Email3]
                            .filter(Boolean)
                            .join(', ')
                        }>
                          {cliente.Contacto.Email}
                          {(cliente.Contacto.Email2 || cliente.Contacto.Email3) && (
                            <span className="ml-1 px-1 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px]">
                              +{[cliente.Contacto.Email2, cliente.Contacto.Email3].filter(Boolean).length}
                            </span>
                          )}
                        </span>
                      )}
                      {cliente.cfdis > 0 && (
                        <span className="text-blue-600">
                          {cliente.cfdis} CFDI{cliente.cfdis !== 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                {(cliente.Calle || cliente.Ciudad || cliente.Estado) && (
                  <div className="text-xs text-slate-500 mb-1 sm:mb-2">
                    {[cliente.Calle, cliente.Ciudad, cliente.Estado].filter(Boolean).join(', ')}
                  </div>
                )}
                {cliente.Contacto && (cliente.Contacto.Nombre || cliente.Contacto.Telefono) && (
                  <div className="text-xs text-slate-500">
                    {cliente.Contacto.Nombre && (
                      <span className="mr-2 sm:mr-3">{cliente.Contacto.Nombre} {cliente.Contacto.Apellidos || ''}</span>
                    )}
                    {cliente.Contacto.Telefono && <span>{cliente.Contacto.Telefono}</span>}
                  </div>
                )}
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 sm:gap-2 flex-shrink-0">
                {/* Botón de sincronización para clientes locales */}
                {!cliente.sincronizado && onSincronizar && (
                  <button
                    onClick={() => handleSincronizar(cliente)}
                    disabled={sincronizandoId === cliente.id_cliente_local}
                    className="w-full sm:w-auto px-2 sm:px-3 py-1.5 text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 hover:border-amber-300 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Sincronizar con Factura.com"
                  >
                    {sincronizandoId === cliente.id_cliente_local ? (
                      <span className="flex items-center justify-center gap-1">
                        <svg className="animate-spin h-3 w-3" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        <span>Sync...</span>
                      </span>
                    ) : (
                      '↻ Sincronizar'
                    )}
                  </button>
                )}

                {onCrearFactura && (
                  <button
                    onClick={() => onCrearFactura(cliente)}
                    className="w-full sm:w-auto px-2 sm:px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
                    title="Crear factura"
                  >
                    Factura
                  </button>
                )}
                <button
                  onClick={() => onEditar(cliente)}
                  className="w-full sm:w-auto px-2 sm:px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:border-slate-300 transition-colors"
                >
                  Editar
                </button>
                <button
                  onClick={() => handleEliminar(cliente.UID, cliente.RazonSocial)}
                  disabled={eliminandoId === cliente.UID || cliente.cfdis > 0}
                  className="w-full sm:w-auto px-2 sm:px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 hover:border-red-300 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  title={cliente.cfdis > 0 ? 'No se puede eliminar: tiene CFDIs' : 'Eliminar'}
                >
                  {eliminandoId === cliente.UID ? (
                    <span className="flex items-center justify-center gap-1">
                      <svg className="animate-spin h-3 w-3" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      <span>Elim...</span>
                    </span>
                  ) : (
                    'Eliminar'
                  )}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default ListaClientes

