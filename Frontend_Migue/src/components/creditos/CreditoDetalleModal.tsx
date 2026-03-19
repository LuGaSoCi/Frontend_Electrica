import { useState, useEffect } from 'react';
import {
  Credito,
  PagoCredito,
  AjusteCredito,
  ESTADO_COLORS,
  ESTADO_LABELS,
  EstadoCredito,
  TipoAjuste
} from '../../types/credito';
import {
  getCreditoById,
  getPagosByCredito,
  getAjustesByCredito,
  getElegibilidadComplementoPago,
  timbrarComplementoPago,
  formatCurrency,
  formatDate,
  formatDateShort,
  getTextoVencimiento
} from '../../services/creditosService';
import Swal from 'sweetalert2';

interface CreditoDetalleModalProps {
  isOpen: boolean;
  onClose: () => void;
  creditoId: number;
  onRegistrarPago?: () => void;
}

function CreditoDetalleModal({ isOpen, onClose, creditoId, onRegistrarPago }: CreditoDetalleModalProps) {
  const [credito, setCredito] = useState<Credito | null>(null);
  const [pagos, setPagos] = useState<PagoCredito[]>([]);
  const [ajustes, setAjustes] = useState<AjusteCredito[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'info' | 'pagos' | 'ajustes'>('info');
  const [eligibilidadComplemento, setEligibilidadComplemento] = useState<{ eligible: boolean; reason: string | null } | null>(null);
  const [timbrandoPagoId, setTimbrandoPagoId] = useState<number | null>(null);

  useEffect(() => {
    if (isOpen && creditoId) {
      cargarDatos();
    }
  }, [isOpen, creditoId]);

  const cargarDatos = async () => {
    try {
      setLoading(true);
      const [creditoData, pagosData, ajustesData, elegibilidad] = await Promise.all([
        getCreditoById(creditoId),
        getPagosByCredito(creditoId),
        getAjustesByCredito(creditoId),
        getElegibilidadComplementoPago(creditoId).catch(() => ({ eligible: false, reason: 'No disponible' }))
      ]);

      setCredito(creditoData);
      setPagos(pagosData);
      setAjustes(ajustesData);
      setEligibilidadComplemento(elegibilidad);
    } catch (error) {
      console.error('Error al cargar datos:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleTimbrarComplemento = async (pago: PagoCredito) => {
    if (!credito) return;
    try {
      if (!eligibilidadComplemento?.eligible) {
        await Swal.fire({
          icon: 'info',
          title: 'No disponible',
          text: eligibilidadComplemento?.reason || 'Este crédito no permite complemento de pago.'
        });
        return;
      }

      if (pago.rep_uuid) {
        await Swal.fire({
          icon: 'info',
          title: 'Ya timbrado',
          text: `Este pago ya tiene complemento: ${pago.rep_uuid}`
        });
        return;
      }

      const confirm = await Swal.fire({
        icon: 'question',
        title: '¿Timbrar complemento?',
        html: `
          <p>Se timbrará un CFDI de <strong>Recepción de Pagos (REP)</strong> para este abono.</p>
          <p class="mt-2 text-sm text-gray-600">Monto: <strong>${formatCurrency(Number(pago.monto))}</strong></p>
          <p class="text-sm text-gray-600">Fecha: <strong>${formatDateShort(pago.fecha_pago)}</strong></p>
        `,
        showCancelButton: true,
        confirmButtonText: 'Timbrar',
        cancelButtonText: 'Cancelar',
        confirmButtonColor: '#4f46e5'
      });

      if (!confirm.isConfirmed) return;

      setTimbrandoPagoId(pago.id);
      const result = await timbrarComplementoPago(credito.id, pago.id);

      await Swal.fire({
        icon: 'success',
        title: 'Complemento timbrado',
        html: `<p>UUID: <strong>${result.rep_uuid}</strong></p>`
      });

      await cargarDatos();
    } catch (error: any) {
      await Swal.fire({
        icon: 'error',
        title: 'Error al timbrar',
        text: error?.response?.data?.message || error?.message || 'Error desconocido'
      });
    } finally {
      setTimbrandoPagoId(null);
    }
  };

  const getEstadoBadge = (estado: EstadoCredito) => {
    const colors = ESTADO_COLORS[estado];
    return (
      <span className={`px-3 py-1 text-sm font-semibold rounded-full ${colors.bg} ${colors.text}`}>
        {ESTADO_LABELS[estado]}
      </span>
    );
  };

  const getTipoAjusteLabel = (tipo: TipoAjuste) => {
    const labels = {
      [TipoAjuste.INCREMENTO]: { text: 'Incremento', color: 'text-red-600', icon: '+' },
      [TipoAjuste.DECREMENTO]: { text: 'Decremento', color: 'text-green-600', icon: '-' },
      [TipoAjuste.CONDONACION]: { text: 'Condonación', color: 'text-orange-600', icon: '-' }
    };
    return labels[tipo] || { text: tipo, color: 'text-gray-600', icon: '' };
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
        <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-3xl sm:w-full">
          {/* Header */}
          <div className="bg-white dark:bg-dark-elevated px-4 pt-5 pb-4 sm:p-6 sm:pb-4 border-b dark:border-dark-border">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-medium text-gray-900 dark:text-dark-text">
                  Detalle del Crédito #{creditoId}
                </h3>
                {credito && (
                  <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted">
                    {credito.cliente?.nombre} {credito.cliente?.apellidos}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="text-gray-400 dark:text-dark-muted hover:text-gray-500 dark:hover:text-dark-subtle"
              >
                <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          {/* Content */}
          {loading ? (
            <div className="flex justify-center items-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
            </div>
          ) : credito ? (
            <>
              {/* Tabs */}
              <div className="border-b border-gray-200 dark:border-dark-border">
                <nav className="flex -mb-px">
                  <button
                    onClick={() => setActiveTab('info')}
                    className={`px-6 py-3 text-sm font-medium border-b-2 ${
                      activeTab === 'info'
                        ? 'border-indigo-500 text-indigo-600'
                        : 'border-transparent text-gray-500 dark:text-dark-muted hover:text-gray-700 dark:hover:text-dark-subtle hover:border-gray-300 dark:hover:border-dark-border'
                    }`}
                  >
                    Información
                  </button>
                  <button
                    onClick={() => setActiveTab('pagos')}
                    className={`px-6 py-3 text-sm font-medium border-b-2 ${
                      activeTab === 'pagos'
                        ? 'border-indigo-500 text-indigo-600'
                        : 'border-transparent text-gray-500 dark:text-dark-muted hover:text-gray-700 dark:hover:text-dark-subtle hover:border-gray-300 dark:hover:border-dark-border'
                    }`}
                  >
                    Pagos ({pagos.length})
                  </button>
                  <button
                    onClick={() => setActiveTab('ajustes')}
                    className={`px-6 py-3 text-sm font-medium border-b-2 ${
                      activeTab === 'ajustes'
                        ? 'border-indigo-500 text-indigo-600'
                        : 'border-transparent text-gray-500 dark:text-dark-muted hover:text-gray-700 dark:hover:text-dark-subtle hover:border-gray-300 dark:hover:border-dark-border'
                    }`}
                  >
                    Ajustes ({ajustes.length})
                  </button>
                </nav>
              </div>

              <div className="p-6 max-h-96 overflow-y-auto bg-white dark:bg-dark-elevated">
                {/* Tab Info */}
                {activeTab === 'info' && (
                  <div className="space-y-6">
                    {/* Estado y resumen */}
                    <div className="flex items-center justify-between">
                      {getEstadoBadge(credito.estado)}
                      <span className="text-sm text-gray-500 dark:text-dark-muted">
                        {getTextoVencimiento(credito.fecha_vencimiento)}
                      </span>
                    </div>

                    {/* Montos */}
                    <div className="grid grid-cols-3 gap-4">
                      <div className="bg-gray-50 dark:bg-dark-surface rounded-lg p-4 text-center">
                        <dt className="text-sm text-gray-500 dark:text-dark-muted">Total</dt>
                        <dd className="mt-1 text-xl font-semibold text-gray-900 dark:text-dark-text">
                          {formatCurrency(Number(credito.total))}
                        </dd>
                      </div>
                      <div className="bg-green-50 dark:bg-green-900/30 rounded-lg p-4 text-center">
                        <dt className="text-sm text-gray-500 dark:text-dark-muted">Pagado</dt>
                        <dd className="mt-1 text-xl font-semibold text-green-600">
                          {formatCurrency(Number(credito.total) - Number(credito.saldo))}
                        </dd>
                      </div>
                      <div className="bg-red-50 dark:bg-red-900/30 rounded-lg p-4 text-center">
                        <dt className="text-sm text-gray-500 dark:text-dark-muted">Saldo</dt>
                        <dd className="mt-1 text-xl font-semibold text-red-600">
                          {formatCurrency(Number(credito.saldo))}
                        </dd>
                      </div>
                    </div>

                    {/* Detalles */}
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <dt className="text-gray-500 dark:text-dark-muted">Cliente</dt>
                        <dd className="mt-1 font-medium">
                          {credito.cliente?.nombre} {credito.cliente?.apellidos}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-gray-500 dark:text-dark-muted">RFC</dt>
                        <dd className="mt-1 font-medium">{credito.cliente?.rfc || 'Sin RFC'}</dd>
                      </div>
                      <div>
                        <dt className="text-gray-500 dark:text-dark-muted">Ticket</dt>
                        <dd className="mt-1 font-medium">#{credito.ticket_id}</dd>
                      </div>
                      <div>
                        <dt className="text-gray-500 dark:text-dark-muted">Fecha del crédito</dt>
                        <dd className="mt-1 font-medium">{formatDate(credito.fecha_credito)}</dd>
                      </div>
                      <div>
                        <dt className="text-gray-500 dark:text-dark-muted">Fecha de vencimiento</dt>
                        <dd className="mt-1 font-medium">{formatDate(credito.fecha_vencimiento)}</dd>
                      </div>
                      <div>
                        <dt className="text-gray-500 dark:text-dark-muted">Creado</dt>
                        <dd className="mt-1 font-medium">{formatDate(credito.created_at)}</dd>
                      </div>
                    </div>

                    {/* Motivo de cancelación */}
                    {credito.estado === EstadoCredito.CANCELADO && credito.motivo_cancelacion && (
                      <div className="bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-lg p-4">
                        <dt className="text-sm font-medium text-red-800 dark:text-red-400">Motivo de cancelación</dt>
                        <dd className="mt-1 text-sm text-red-700 dark:text-red-400">{credito.motivo_cancelacion}</dd>
                      </div>
                    )}
                  </div>
                )}

                {/* Tab Pagos */}
                {activeTab === 'pagos' && (
                  <div>
                    {pagos.length === 0 ? (
                      <div className="text-center py-8">
                        <svg className="mx-auto h-12 w-12 text-gray-400 dark:text-dark-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <p className="mt-2 text-sm text-gray-500 dark:text-dark-muted">No hay pagos registrados</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {pagos.map((pago) => (
                          <div
                            key={pago.id}
                            className="flex items-center justify-between p-4 bg-gray-50 dark:bg-dark-surface rounded-lg"
                          >
                            <div>
                              <p className="font-medium text-gray-900 dark:text-dark-text">
                                {formatCurrency(Number(pago.monto))}
                              </p>
                              <p className="text-sm text-gray-500 dark:text-dark-muted">
                                {pago.metodo_pago.charAt(0).toUpperCase() + pago.metodo_pago.slice(1).replace('_', ' ')}
                                {pago.referencia && ` - Ref: ${pago.referencia}`}
                              </p>
                              {pago.rep_uuid && (
                                <p className="text-xs text-green-700 mt-1">
                                  Complemento timbrado: <span className="font-mono">{pago.rep_uuid}</span>
                                </p>
                              )}
                              {pago.rep_status === 'error' && pago.rep_error_message && (
                                <p className="text-xs text-red-700 mt-1">
                                  Error REP: {pago.rep_error_message}
                                </p>
                              )}
                            </div>
                            <div className="text-right">
                              <p className="text-sm text-gray-900 dark:text-dark-text">{formatDateShort(pago.fecha_pago)}</p>
                              {pago.usuario && (
                                <p className="text-xs text-gray-500 dark:text-dark-muted">Por: {pago.usuario.nombre}</p>
                              )}

                              {eligibilidadComplemento?.eligible && !pago.rep_uuid && (
                                <button
                                  type="button"
                                  onClick={() => handleTimbrarComplemento(pago)}
                                  disabled={timbrandoPagoId === pago.id}
                                  className="mt-2 inline-flex items-center px-3 py-1.5 rounded-md bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  {timbrandoPagoId === pago.id ? 'Timbrando...' : 'Timbrar complemento'}
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Tab Ajustes */}
                {activeTab === 'ajustes' && (
                  <div>
                    {ajustes.length === 0 ? (
                      <div className="text-center py-8">
                        <svg className="mx-auto h-12 w-12 text-gray-400 dark:text-dark-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                        <p className="mt-2 text-sm text-gray-500 dark:text-dark-muted">No hay ajustes registrados</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {ajustes.map((ajuste) => {
                          const tipoInfo = getTipoAjusteLabel(ajuste.tipo_ajuste);
                          return (
                            <div
                              key={ajuste.id}
                              className="p-4 bg-gray-50 dark:bg-dark-surface rounded-lg"
                            >
                              <div className="flex items-center justify-between mb-2">
                                <span className={`font-medium ${tipoInfo.color}`}>
                                  {tipoInfo.icon}{formatCurrency(Number(ajuste.monto))} ({tipoInfo.text})
                                </span>
                                <span className="text-sm text-gray-500 dark:text-dark-muted">
                                  {formatDateShort(ajuste.created_at)}
                                </span>
                              </div>
                              <p className="text-sm text-gray-600 dark:text-dark-subtle mb-2">{ajuste.motivo}</p>
                              <div className="flex justify-between text-xs text-gray-500 dark:text-dark-muted">
                                <span>
                                  {formatCurrency(Number(ajuste.saldo_anterior))} → {formatCurrency(Number(ajuste.saldo_nuevo))}
                                </span>
                                {ajuste.usuario && <span>Por: {ajuste.usuario.nombre}</span>}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="p-6 text-center text-gray-500 dark:text-dark-muted bg-white dark:bg-dark-elevated">
              No se pudo cargar la información del crédito
            </div>
          )}

          {/* Footer */}
          <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
            {credito && credito.estado !== EstadoCredito.LIQUIDADO && credito.estado !== EstadoCredito.CANCELADO && onRegistrarPago && (
              <button
                type="button"
                onClick={onRegistrarPago}
                className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-green-600 text-base font-medium text-white hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 sm:ml-3 sm:w-auto sm:text-sm"
              >
                <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Registrar Pago
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 dark:border-dark-border shadow-sm px-4 py-2 bg-white dark:bg-dark-elevated text-base font-medium text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:mt-0 sm:w-auto sm:text-sm"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CreditoDetalleModal;
