import { useState, useEffect } from 'react';
import Swal from 'sweetalert2';
import { Credito, TipoAjuste, RegistrarAjusteDTO, TIPOS_AJUSTE } from '../../types/credito';
import { registrarAjuste, formatCurrency } from '../../services/creditosService';

interface AjusteCreditoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  credito: Credito;
  usuarioId: number;
}

function AjusteCreditoModal({ isOpen, onClose, onSuccess, credito, usuarioId }: AjusteCreditoModalProps) {
  const [formData, setFormData] = useState<RegistrarAjusteDTO>({
    tipo_ajuste: TipoAjuste.DECREMENTO,
    monto: 0,
    motivo: '',
    usuario_id: usuarioId
  });
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [nuevoSaldo, setNuevoSaldo] = useState(Number(credito.saldo));

  useEffect(() => {
    if (isOpen) {
      setFormData({
        tipo_ajuste: TipoAjuste.DECREMENTO,
        monto: 0,
        motivo: '',
        usuario_id: usuarioId
      });
      setErrors({});
      setNuevoSaldo(Number(credito.saldo));
    }
  }, [isOpen, credito.saldo, usuarioId]);

  useEffect(() => {
    // Calcular nuevo saldo según el tipo de ajuste
    const saldoActual = Number(credito.saldo);
    let calculado = saldoActual;

    switch (formData.tipo_ajuste) {
      case TipoAjuste.INCREMENTO:
        calculado = saldoActual + formData.monto;
        break;
      case TipoAjuste.DECREMENTO:
      case TipoAjuste.CONDONACION:
        calculado = saldoActual - formData.monto;
        break;
    }

    setNuevoSaldo(Math.max(0, calculado));
  }, [formData.monto, formData.tipo_ajuste, credito.saldo]);

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.monto || formData.monto <= 0) {
      newErrors.monto = 'El monto debe ser mayor a 0';
    }

    if (formData.tipo_ajuste !== TipoAjuste.INCREMENTO && formData.monto > Number(credito.saldo)) {
      newErrors.monto = `El monto no puede exceder el saldo actual (${formatCurrency(Number(credito.saldo))})`;
    }

    if (!formData.motivo || formData.motivo.trim().length < 10) {
      newErrors.motivo = 'El motivo debe tener al menos 10 caracteres';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) return;

    // Confirmación adicional para ajustes
    const tipoLabel = TIPOS_AJUSTE.find(t => t.value === formData.tipo_ajuste)?.label || formData.tipo_ajuste;
    const confirmResult = await Swal.fire({
      title: `¿Confirmar ${tipoLabel.toLowerCase()}?`,
      html: `
        <div class="text-left">
          <p class="mb-2"><strong>Tipo:</strong> ${tipoLabel}</p>
          <p class="mb-2"><strong>Monto:</strong> ${formatCurrency(formData.monto)}</p>
          <p class="mb-2"><strong>Saldo actual:</strong> ${formatCurrency(Number(credito.saldo))}</p>
          <p class="mb-2"><strong>Nuevo saldo:</strong> ${formatCurrency(nuevoSaldo)}</p>
          <p class="mb-2"><strong>Motivo:</strong> ${formData.motivo}</p>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#3085d6',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Confirmar ajuste',
      cancelButtonText: 'Cancelar'
    });

    if (!confirmResult.isConfirmed) return;

    try {
      setLoading(true);

      await registrarAjuste(credito.id, formData);

      await Swal.fire({
        icon: 'success',
        title: 'Ajuste registrado',
        text: `Se registró el ajuste correctamente`,
        timer: 2000,
        showConfirmButton: false
      });

      onSuccess();
    } catch (error: any) {
      await Swal.fire({
        icon: 'error',
        title: 'Error',
        text: error.message || 'Error al registrar el ajuste'
      });
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === 'monto' ? parseFloat(value) || 0 : value
    }));

    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const handleCondonarTotal = () => {
    setFormData(prev => ({
      ...prev,
      tipo_ajuste: TipoAjuste.CONDONACION,
      monto: Number(credito.saldo)
    }));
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
                <h3 className="text-lg font-medium text-gray-900 dark:text-dark-text">
                  Ajuste de Crédito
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
                    <span className="text-gray-500 dark:text-dark-muted">Total original:</span>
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

              {/* Formulario */}
              <div className="space-y-4">
                {/* Tipo de ajuste */}
                <div>
                  <label htmlFor="tipo_ajuste" className="block text-sm font-medium text-gray-700 dark:text-dark-subtle">
                    Tipo de ajuste *
                  </label>
                  <select
                    id="tipo_ajuste"
                    name="tipo_ajuste"
                    value={formData.tipo_ajuste}
                    onChange={handleChange}
                    className="mt-1 block w-full py-2 px-3 border border-gray-300 dark:border-dark-border rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  >
                    {TIPOS_AJUSTE.map(tipo => (
                      <option key={tipo.value} value={tipo.value}>
                        {tipo.label} - {tipo.description}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Monto */}
                <div>
                  <label htmlFor="monto" className="block text-sm font-medium text-gray-700 dark:text-dark-subtle">
                    Monto del ajuste *
                  </label>
                  <div className="mt-1 flex gap-2">
                    <div className="relative flex-1">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <span className="text-gray-500 dark:text-dark-muted sm:text-sm">$</span>
                      </div>
                      <input
                        type="number"
                        id="monto"
                        name="monto"
                        value={formData.monto}
                        onChange={handleChange}
                        step="0.01"
                        min="0.01"
                        className={`block w-full pl-7 pr-3 py-2 border rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text ${
                          errors.monto ? 'border-red-300' : 'border-gray-300 dark:border-dark-border'
                        }`}
                        placeholder="0.00"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleCondonarTotal}
                      className="px-3 py-2 text-sm font-medium text-orange-600 bg-orange-50 border border-orange-200 rounded-md hover:bg-orange-100"
                    >
                      Condonar todo
                    </button>
                  </div>
                  {errors.monto && (
                    <p className="mt-1 text-sm text-red-600">{errors.monto}</p>
                  )}
                </div>

                {/* Preview del nuevo saldo */}
                <div className="bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 rounded-lg p-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-blue-700 dark:text-blue-400">Nuevo saldo después del ajuste:</span>
                    <span className={`text-lg font-bold ${nuevoSaldo === 0 ? 'text-green-600 dark:text-green-400' : 'text-blue-700 dark:text-blue-400'}`}>
                      {formatCurrency(nuevoSaldo)}
                    </span>
                  </div>
                </div>

                {/* Motivo */}
                <div>
                  <label htmlFor="motivo" className="block text-sm font-medium text-gray-700 dark:text-dark-subtle">
                    Motivo del ajuste *
                  </label>
                  <textarea
                    id="motivo"
                    name="motivo"
                    value={formData.motivo}
                    onChange={handleChange}
                    rows={3}
                    placeholder="Describa el motivo del ajuste (mínimo 10 caracteres)"
                    className={`mt-1 block w-full py-2 px-3 border rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text ${
                      errors.motivo ? 'border-red-300' : 'border-gray-300 dark:border-dark-border'
                    }`}
                  />
                  {errors.motivo && (
                    <p className="mt-1 text-sm text-red-600">{errors.motivo}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-blue-600 text-base font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 sm:ml-3 sm:w-auto sm:text-sm disabled:opacity-50"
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
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                    Registrar Ajuste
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

export default AjusteCreditoModal;
