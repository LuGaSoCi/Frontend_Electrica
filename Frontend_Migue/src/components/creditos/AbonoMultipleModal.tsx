import { useState, useEffect } from 'react';
import Swal from 'sweetalert2';
import { Credito, RegistrarPagoDTO, METODOS_PAGO } from '../../types/credito';
import { registrarPagosMultiples, formatCurrency } from '../../services/creditosService';

interface PagoItem {
  id: string;
  monto: number;
  metodo_pago: string;
  fecha_pago: string;
  referencia: string;
}

interface AbonoMultipleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  credito: Credito;
  usuarioId?: number;
}

function AbonoMultipleModal({ isOpen, onClose, onSuccess, credito, usuarioId }: AbonoMultipleModalProps) {
  const [pagos, setPagos] = useState<PagoItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const fechaHoy = new Date().toISOString().split('T')[0];

  useEffect(() => {
    if (isOpen) {
      // Iniciar con un pago vacío
      setPagos([{
        id: crypto.randomUUID(),
        monto: 0,
        metodo_pago: 'efectivo',
        fecha_pago: fechaHoy,
        referencia: ''
      }]);
      setErrors({});
    }
  }, [isOpen, fechaHoy]);

  const agregarPago = () => {
    setPagos(prev => [...prev, {
      id: crypto.randomUUID(),
      monto: 0,
      metodo_pago: 'efectivo',
      fecha_pago: fechaHoy,
      referencia: ''
    }]);
  };

  const eliminarPago = (id: string) => {
    if (pagos.length === 1) {
      Swal.fire({
        icon: 'warning',
        title: 'Atención',
        text: 'Debe haber al menos un pago',
        timer: 2000,
        showConfirmButton: false
      });
      return;
    }
    setPagos(prev => prev.filter(p => p.id !== id));
  };

  const actualizarPago = (id: string, campo: keyof PagoItem, valor: string | number) => {
    setPagos(prev => prev.map(p =>
      p.id === id ? { ...p, [campo]: valor } : p
    ));

    // Limpiar error si existe
    if (errors[`${id}-${campo}`]) {
      setErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[`${id}-${campo}`];
        return newErrors;
      });
    }
  };

  const totalPagos = pagos.reduce((sum, p) => sum + (p.monto || 0), 0);
  const saldoRestante = Number(credito.saldo) - totalPagos;

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    pagos.forEach((pago, index) => {
      if (!pago.monto || pago.monto <= 0) {
        newErrors[`${pago.id}-monto`] = `Pago ${index + 1}: El monto debe ser mayor a 0`;
      }
      if (!pago.metodo_pago) {
        newErrors[`${pago.id}-metodo_pago`] = `Pago ${index + 1}: Seleccione un método de pago`;
      }
      if (!pago.fecha_pago) {
        newErrors[`${pago.id}-fecha_pago`] = `Pago ${index + 1}: La fecha es requerida`;
      }
    });

    if (totalPagos > Number(credito.saldo)) {
      newErrors.total = `El total de pagos (${formatCurrency(totalPagos)}) excede el saldo (${formatCurrency(Number(credito.saldo))})`;
    }

    if (totalPagos === 0) {
      newErrors.total = 'Debe registrar al menos un pago con monto mayor a 0';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) return;

    // Confirmación
    const confirmResult = await Swal.fire({
      title: 'Confirmar pagos múltiples',
      html: `
        <div class="text-left">
          <p class="mb-2"><strong>Cantidad de pagos:</strong> ${pagos.length}</p>
          <p class="mb-2"><strong>Total a abonar:</strong> ${formatCurrency(totalPagos)}</p>
          <p class="mb-2"><strong>Saldo actual:</strong> ${formatCurrency(Number(credito.saldo))}</p>
          <p class="mb-2"><strong>Saldo restante:</strong> ${formatCurrency(saldoRestante)}</p>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#10b981',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Confirmar pagos',
      cancelButtonText: 'Cancelar'
    });

    if (!confirmResult.isConfirmed) return;

    try {
      setLoading(true);

      const pagosData: RegistrarPagoDTO[] = pagos
        .filter(p => p.monto > 0)
        .map(p => ({
          monto: p.monto,
          metodo_pago: p.metodo_pago,
          fecha_pago: p.fecha_pago,
          referencia: p.referencia || undefined
        }));

      await registrarPagosMultiples(credito.id, {
        pagos: pagosData,
        usuario_id: usuarioId
      });

      await Swal.fire({
        icon: 'success',
        title: 'Pagos registrados',
        text: `Se registraron ${pagos.length} pagos por un total de ${formatCurrency(totalPagos)}`,
        timer: 2500,
        showConfirmButton: false
      });

      onSuccess();
    } catch (error: any) {
      await Swal.fire({
        icon: 'error',
        title: 'Error',
        text: error.message || 'Error al registrar los pagos'
      });
    } finally {
      setLoading(false);
    }
  };

  const distribuirSaldo = () => {
    // Distribuir el saldo equitativamente entre los pagos
    const montoPorPago = Number(credito.saldo) / pagos.length;
    setPagos(prev => prev.map(p => ({
      ...p,
      monto: Math.round(montoPorPago * 100) / 100
    })));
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
        <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-2xl sm:w-full">
          <form onSubmit={handleSubmit}>
            <div className="bg-white dark:bg-dark-elevated px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-medium text-gray-900 dark:text-dark-text">
                  Abono Múltiple
                </h3>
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

              {/* Info del crédito */}
              <div className="bg-gray-50 dark:bg-dark-surface rounded-lg p-4 mb-4">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-500 dark:text-dark-muted">Crédito:</span>
                    <span className="ml-2 font-medium">#{credito.id}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 dark:text-dark-muted">Cliente:</span>
                    <span className="ml-2 font-medium">
                      {credito.cliente?.nombre} {credito.cliente?.apellidos}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-500 dark:text-dark-muted">Total:</span>
                    <span className="ml-2 font-medium">{formatCurrency(Number(credito.total))}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 dark:text-dark-muted">Saldo actual:</span>
                    <span className="ml-2 font-semibold text-red-600">
                      {formatCurrency(Number(credito.saldo))}
                    </span>
                  </div>
                </div>
              </div>

              {/* Lista de pagos */}
              <div className="space-y-4 max-h-64 overflow-y-auto">
                {pagos.map((pago, index) => (
                  <div key={pago.id} className="border dark:border-dark-border rounded-lg p-4 bg-gray-50 dark:bg-dark-surface">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-sm font-medium text-gray-700 dark:text-dark-subtle">
                        Pago #{index + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => eliminarPago(pago.id)}
                        className="text-red-500 hover:text-red-700"
                        title="Eliminar pago"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      {/* Monto */}
                      <div>
                        <label className="block text-xs font-medium text-gray-600 dark:text-dark-subtle mb-1">
                          Monto
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-2 flex items-center pointer-events-none">
                            <span className="text-gray-500 dark:text-dark-muted text-sm">$</span>
                          </div>
                          <input
                            type="number"
                            value={pago.monto || ''}
                            onChange={(e) => actualizarPago(pago.id, 'monto', parseFloat(e.target.value) || 0)}
                            step="0.01"
                            min="0"
                            className={`block w-full pl-6 pr-2 py-1.5 text-sm border rounded-md bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text ${
                              errors[`${pago.id}-monto`] ? 'border-red-300' : 'border-gray-300 dark:border-dark-border'
                            }`}
                            placeholder="0.00"
                          />
                        </div>
                      </div>

                      {/* Método de pago */}
                      <div>
                        <label className="block text-xs font-medium text-gray-600 dark:text-dark-subtle mb-1">
                          Método
                        </label>
                        <select
                          value={pago.metodo_pago}
                          onChange={(e) => actualizarPago(pago.id, 'metodo_pago', e.target.value)}
                          className="block w-full py-1.5 px-2 text-sm border border-gray-300 dark:border-dark-border rounded-md bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                        >
                          {METODOS_PAGO.map(m => (
                            <option key={m.value} value={m.value}>{m.label}</option>
                          ))}
                        </select>
                      </div>

                      {/* Fecha */}
                      <div>
                        <label className="block text-xs font-medium text-gray-600 dark:text-dark-subtle mb-1">
                          Fecha
                        </label>
                        <input
                          type="date"
                          value={pago.fecha_pago}
                          onChange={(e) => actualizarPago(pago.id, 'fecha_pago', e.target.value)}
                          className="block w-full py-1.5 px-2 text-sm border border-gray-300 dark:border-dark-border rounded-md bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                        />
                      </div>

                      {/* Referencia */}
                      <div>
                        <label className="block text-xs font-medium text-gray-600 dark:text-dark-subtle mb-1">
                          Referencia
                        </label>
                        <input
                          type="text"
                          value={pago.referencia}
                          onChange={(e) => actualizarPago(pago.id, 'referencia', e.target.value)}
                          className="block w-full py-1.5 px-2 text-sm border border-gray-300 rounded-md"
                          placeholder="Opcional"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Botones para agregar/distribuir */}
              <div className="flex gap-2 mt-4">
                <button
                  type="button"
                  onClick={agregarPago}
                  className="flex items-center px-3 py-2 text-sm font-medium text-indigo-600 bg-indigo-50 border border-indigo-200 rounded-md hover:bg-indigo-100"
                >
                  <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  Agregar pago
                </button>
                <button
                  type="button"
                  onClick={distribuirSaldo}
                  className="flex items-center px-3 py-2 text-sm font-medium text-green-600 bg-green-50 border border-green-200 rounded-md hover:bg-green-100"
                >
                  <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                  Distribuir saldo
                </button>
              </div>

              {/* Resumen */}
              <div className={`mt-4 p-4 rounded-lg ${saldoRestante < 0 ? 'bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800' : 'bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800'}`}>
                <div className="flex justify-between items-center">
                  <div>
                    <span className="text-sm text-gray-600 dark:text-dark-subtle">Total de pagos:</span>
                    <span className={`ml-2 font-bold ${saldoRestante < 0 ? 'text-red-600' : 'text-blue-600'}`}>
                      {formatCurrency(totalPagos)}
                    </span>
                  </div>
                  <div>
                    <span className="text-sm text-gray-600 dark:text-dark-subtle">Saldo restante:</span>
                    <span className={`ml-2 font-bold ${saldoRestante === 0 ? 'text-green-600 dark:text-green-400' : saldoRestante < 0 ? 'text-red-600 dark:text-red-400' : 'text-gray-700 dark:text-dark-subtle'}`}>
                      {formatCurrency(Math.max(0, saldoRestante))}
                    </span>
                  </div>
                </div>
                {saldoRestante === 0 && (
                  <p className="text-sm text-green-600 mt-2 font-medium">
                    El crédito quedará liquidado
                  </p>
                )}
              </div>

              {/* Errores */}
              {Object.keys(errors).length > 0 && (
                <div className="mt-4 p-3 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-lg">
                  <ul className="text-sm text-red-600 list-disc list-inside">
                    {Object.values(errors).map((error, i) => (
                      <li key={i}>{error}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
              <button
                type="submit"
                disabled={loading || totalPagos === 0}
                className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-green-600 text-base font-medium text-white hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 sm:ml-3 sm:w-auto sm:text-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Registrando...
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    Registrar {pagos.length} Pago{pagos.length !== 1 ? 's' : ''}
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 dark:border-dark-border shadow-sm px-4 py-2 bg-white dark:bg-dark-elevated text-base font-medium text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm disabled:opacity-50"
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default AbonoMultipleModal;
