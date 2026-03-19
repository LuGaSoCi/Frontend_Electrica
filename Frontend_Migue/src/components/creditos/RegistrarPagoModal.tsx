import { useState, useEffect } from 'react';
import Swal from 'sweetalert2';
import { Credito, RegistrarPagoDTO, METODOS_PAGO } from '../../types/credito';
import { registrarPago, formatCurrency } from '../../services/creditosService';

interface RegistrarPagoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  credito: Credito;
  usuarioId?: number;
}

function RegistrarPagoModal({ isOpen, onClose, onSuccess, credito, usuarioId }: RegistrarPagoModalProps) {
  const [formData, setFormData] = useState<RegistrarPagoDTO>({
    monto: 0,
    metodo_pago: 'efectivo',
    fecha_pago: new Date().toISOString().split('T')[0],
    referencia: ''
  });
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (isOpen) {
      // Resetear formulario al abrir
      setFormData({
        monto: Number(credito.saldo),
        metodo_pago: 'efectivo',
        fecha_pago: new Date().toISOString().split('T')[0],
        referencia: ''
      });
      setErrors({});
    }
  }, [isOpen, credito.saldo]);

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.monto || formData.monto <= 0) {
      newErrors.monto = 'El monto debe ser mayor a 0';
    }

    if (formData.monto > Number(credito.saldo)) {
      newErrors.monto = `El monto no puede exceder el saldo (${formatCurrency(Number(credito.saldo))})`;
    }

    if (!formData.metodo_pago) {
      newErrors.metodo_pago = 'Seleccione un método de pago';
    }

    if (!formData.fecha_pago) {
      newErrors.fecha_pago = 'La fecha es requerida';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) return;

    try {
      setLoading(true);

      const pagoData: RegistrarPagoDTO = {
        ...formData,
        usuario_id: usuarioId
      };

      await registrarPago(credito.id, pagoData);

      await Swal.fire({
        icon: 'success',
        title: 'Pago registrado',
        text: `Se registró un pago de ${formatCurrency(formData.monto)}`,
        timer: 2000,
        showConfirmButton: false
      });

      onSuccess();
    } catch (error: any) {
      await Swal.fire({
        icon: 'error',
        title: 'Error',
        text: error.message || 'Error al registrar el pago'
      });
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === 'monto' ? parseFloat(value) || 0 : value
    }));

    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const handlePagoTotal = () => {
    setFormData(prev => ({
      ...prev,
      monto: Number(credito.saldo)
    }));
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
        {/* Overlay */}
        <div
          className="fixed inset-0 bg-gray-500 dark:bg-black bg-opacity-75 dark:bg-opacity-60 transition-opacity"
          onClick={onClose}
        />

        {/* Modal */}
        <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
          <form onSubmit={handleSubmit}>
            <div className="bg-white dark:bg-dark-elevated px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-medium text-gray-900 dark:text-dark-text">
                  Registrar Pago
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
                    <span className="ml-2 font-medium dark:text-dark-text">#{credito.id}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 dark:text-dark-muted">Cliente:</span>
                    <span className="ml-2 font-medium dark:text-dark-text">
                      {credito.cliente?.nombre} {credito.cliente?.apellidos}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-500 dark:text-dark-muted">Total:</span>
                    <span className="ml-2 font-medium dark:text-dark-text">{formatCurrency(Number(credito.total))}</span>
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
                {/* Monto */}
                <div>
                  <label htmlFor="monto" className="block text-sm font-medium text-gray-700 dark:text-dark-subtle">
                    Monto del pago *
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
                        max={Number(credito.saldo)}
                        className={`block w-full pl-7 pr-3 py-2 border rounded-md shadow-sm dark:bg-dark-input dark:text-dark-text focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm ${
                          errors.monto ? 'border-red-300 dark:border-red-700' : 'border-gray-300 dark:border-dark-border'
                        }`}
                        placeholder="0.00"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handlePagoTotal}
                      className="px-3 py-2 text-sm font-medium text-indigo-600 bg-indigo-50 border border-indigo-200 rounded-md hover:bg-indigo-100"
                    >
                      Pago total
                    </button>
                  </div>
                  {errors.monto && (
                    <p className="mt-1 text-sm text-red-600">{errors.monto}</p>
                  )}
                </div>

                {/* Método de pago */}
                <div>
                  <label htmlFor="metodo_pago" className="block text-sm font-medium text-gray-700 dark:text-dark-subtle">
                    Método de pago *
                  </label>
                  <select
                    id="metodo_pago"
                    name="metodo_pago"
                    value={formData.metodo_pago}
                    onChange={handleChange}
                    className={`mt-1 block w-full py-2 px-3 border rounded-md shadow-sm dark:bg-dark-input dark:text-dark-text focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm ${
                      errors.metodo_pago ? 'border-red-300 dark:border-red-700' : 'border-gray-300 dark:border-dark-border'
                    }`}
                  >
                    {METODOS_PAGO.map(metodo => (
                      <option key={metodo.value} value={metodo.value}>
                        {metodo.label}
                      </option>
                    ))}
                  </select>
                  {errors.metodo_pago && (
                    <p className="mt-1 text-sm text-red-600">{errors.metodo_pago}</p>
                  )}
                </div>

                {/* Fecha de pago */}
                <div>
                  <label htmlFor="fecha_pago" className="block text-sm font-medium text-gray-700 dark:text-dark-subtle">
                    Fecha del pago *
                  </label>
                  <input
                    type="date"
                    id="fecha_pago"
                    name="fecha_pago"
                    value={formData.fecha_pago}
                    onChange={handleChange}
                    className={`mt-1 block w-full py-2 px-3 border rounded-md shadow-sm dark:bg-dark-input dark:text-dark-text focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm ${
                      errors.fecha_pago ? 'border-red-300 dark:border-red-700' : 'border-gray-300 dark:border-dark-border'
                    }`}
                  />
                  {errors.fecha_pago && (
                    <p className="mt-1 text-sm text-red-600">{errors.fecha_pago}</p>
                  )}
                </div>

                {/* Referencia */}
                <div>
                  <label htmlFor="referencia" className="block text-sm font-medium text-gray-700 dark:text-dark-subtle">
                    Referencia (opcional)
                  </label>
                  <input
                    type="text"
                    id="referencia"
                    name="referencia"
                    value={formData.referencia || ''}
                    onChange={handleChange}
                    placeholder="Número de transferencia, folio, etc."
                    className="mt-1 block w-full py-2 px-3 border border-gray-300 dark:border-dark-border rounded-md shadow-sm dark:bg-dark-input dark:text-dark-text dark:placeholder-dark-muted focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-green-600 text-base font-medium text-white hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 sm:ml-3 sm:w-auto sm:text-sm disabled:opacity-50"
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
                    Registrar Pago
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

export default RegistrarPagoModal;
