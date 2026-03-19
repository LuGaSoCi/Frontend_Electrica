import { useState, useEffect } from 'react';
import Swal from 'sweetalert2';
import { Credito } from '../../types/credito';
import { cancelarCredito, formatCurrency } from '../../services/creditosService';

interface CancelarCreditoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  credito: Credito;
}

function CancelarCreditoModal({ isOpen, onClose, onSuccess, credito }: CancelarCreditoModalProps) {
  const [motivo, setMotivo] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setMotivo('');
      setError('');
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!motivo || motivo.trim().length < 10) {
      setError('El motivo debe tener al menos 10 caracteres');
      return;
    }

    // Confirmación crítica
    const confirmResult = await Swal.fire({
      title: '¿Cancelar crédito?',
      html: `
        <div class="text-left">
          <p class="mb-2 text-red-600 font-semibold">Esta acción no se puede deshacer.</p>
          <p class="mb-2"><strong>Crédito:</strong> #${credito.id}</p>
          <p class="mb-2"><strong>Cliente:</strong> ${credito.cliente?.nombre} ${credito.cliente?.apellidos}</p>
          <p class="mb-2"><strong>Saldo pendiente:</strong> ${formatCurrency(Number(credito.saldo))}</p>
          <p class="mb-2"><strong>Motivo:</strong> ${motivo}</p>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Sí, cancelar crédito',
      cancelButtonText: 'No, volver'
    });

    if (!confirmResult.isConfirmed) return;

    try {
      setLoading(true);

      await cancelarCredito(credito.id, { motivo_cancelacion: motivo.trim() });

      await Swal.fire({
        icon: 'success',
        title: 'Crédito cancelado',
        text: 'El crédito ha sido cancelado correctamente',
        timer: 2000,
        showConfirmButton: false
      });

      onSuccess();
    } catch (error: any) {
      await Swal.fire({
        icon: 'error',
        title: 'Error',
        text: error.message || 'Error al cancelar el crédito'
      });
    } finally {
      setLoading(false);
    }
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
        <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
          <form onSubmit={handleSubmit}>
            <div className="bg-white dark:bg-dark-elevated px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-medium text-red-600">
                  Cancelar Crédito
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

              {/* Advertencia */}
              <div className="bg-red-50 dark:bg-red-900/30 border-l-4 border-red-400 dark:border-red-600 p-4 mb-4">
                <div className="flex">
                  <div className="flex-shrink-0">
                    <svg className="h-5 w-5 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                  </div>
                  <div className="ml-3">
                    <p className="text-sm text-red-700">
                      <strong>Atención:</strong> La cancelación de un crédito es una acción irreversible.
                      El saldo pendiente quedará sin cobrar.
                    </p>
                  </div>
                </div>
              </div>

              {/* Info del crédito */}
              <div className="bg-gray-50 dark:bg-dark-surface rounded-lg p-4 mb-4">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-500 dark:text-dark-muted">Crédito:</span>
                    <span className="ml-2 font-medium">#{credito.id}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 dark:text-dark-muted">Ticket:</span>
                    <span className="ml-2 font-medium">#{credito.ticket_id}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 dark:text-dark-muted">Cliente:</span>
                    <span className="ml-2 font-medium">
                      {credito.cliente?.nombre} {credito.cliente?.apellidos}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-500 dark:text-dark-muted">RFC:</span>
                    <span className="ml-2 font-medium">
                      {credito.cliente?.rfc || 'Sin RFC'}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-500 dark:text-dark-muted">Total:</span>
                    <span className="ml-2 font-medium">{formatCurrency(Number(credito.total))}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 dark:text-dark-muted">Saldo a cancelar:</span>
                    <span className="ml-2 font-semibold text-red-600">
                      {formatCurrency(Number(credito.saldo))}
                    </span>
                  </div>
                </div>
              </div>

              {/* Motivo */}
              <div>
                <label htmlFor="motivo" className="block text-sm font-medium text-gray-700 dark:text-dark-subtle">
                  Motivo de cancelación *
                </label>
                <textarea
                  id="motivo"
                  name="motivo"
                  value={motivo}
                  onChange={(e) => {
                    setMotivo(e.target.value);
                    if (error) setError('');
                  }}
                  rows={4}
                  placeholder="Describa el motivo de la cancelación (mínimo 10 caracteres)"
                  className={`mt-1 block w-full py-2 px-3 border rounded-md shadow-sm focus:ring-red-500 focus:border-red-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text ${
                    error ? 'border-red-300' : 'border-gray-300 dark:border-dark-border'
                  }`}
                />
                {error && (
                  <p className="mt-1 text-sm text-red-600">{error}</p>
                )}
                <p className="mt-1 text-xs text-gray-500 dark:text-dark-muted">
                  {motivo.length}/10 caracteres mínimos
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
              <button
                type="submit"
                disabled={loading || motivo.trim().length < 10}
                className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-red-600 text-base font-medium text-white hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 sm:ml-3 sm:w-auto sm:text-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Cancelando...
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                    </svg>
                    Cancelar Crédito
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 dark:border-dark-border shadow-sm px-4 py-2 bg-white dark:bg-dark-elevated text-base font-medium text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm disabled:opacity-50"
              >
                Volver
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default CancelarCreditoModal;
