import { useState, useEffect, useCallback } from 'react';
import Swal from 'sweetalert2';
import api from '../../config/api';
import { Credito, EstadoCredito } from '../../types/credito';
import { formatCurrency, formatDateShort } from '../../services/creditosService';

interface MetodoPagoAgrupado {
  formaPagoSAT: string;
  formaPagoNombre: string;
  creditos: Credito[];
  total: number;
  cantidad: number;
}

interface ClienteAgrupado {
  cliente_id: number;
  cliente_nombre: string;
  cliente_rfc: string;
  cliente_email?: string;
  factura_com_uid?: string;
  metodosPago: MetodoPagoAgrupado[];
  total: number;
  cantidad: number;
}

interface FacturacionMultipleCreditosModalProps {
  isOpen: boolean;
  onClose: () => void;
  onFacturasGeneradas: () => void;
  sucursalId?: number | null;
}

export const FacturacionMultipleCreditosModal = ({
  isOpen,
  onClose,
  onFacturasGeneradas,
  sucursalId
}: FacturacionMultipleCreditosModalProps) => {
  const [loading, setLoading] = useState(false);
  const [clientesAgrupados, setClientesAgrupados] = useState<ClienteAgrupado[]>([]);
  const [creditosSeleccionados, setCreditosSeleccionados] = useState<Set<number>>(new Set());
  const [clienteExpandido, setClienteExpandido] = useState<number | null>(null);
  const [metodoPagoExpandido, setMetodoPagoExpandido] = useState<string | null>(null);
  const [generandoFacturas, setGenerandoFacturas] = useState(false);
  const [filtroCliente, setFiltroCliente] = useState('');

  // Cargar créditos al abrir el modal
  useEffect(() => {
    if (isOpen) {
      cargarCreditosParaFacturar();
    }
  }, [isOpen, sucursalId]);

  const cargarCreditosParaFacturar = async () => {
    try {
      setLoading(true);

      const params = new URLSearchParams();
      if (sucursalId) {
        params.append('sucursal_id', sucursalId.toString());
      }

      const response = await api.get(`/creditos/facturacion-multiple/consultar?${params.toString()}`);

      if (response.data.status === 'success') {
        setClientesAgrupados(response.data.data || []);

        if (response.data.data?.length === 0) {
          await Swal.fire({
            icon: 'info',
            title: 'Sin créditos para facturar',
            text: 'No hay créditos pendientes de facturar con clientes que tengan RFC válido.',
          });
        }
      } else {
        throw new Error(response.data.message || 'Error al consultar créditos');
      }
    } catch (error: any) {
      console.error('Error al cargar créditos:', error);
      await Swal.fire({
        icon: 'error',
        title: 'Error',
        text: error.response?.data?.message || error.message || 'Error al cargar créditos para facturar',
      });
    } finally {
      setLoading(false);
    }
  };

  const toggleCreditoSeleccion = (creditoId: number) => {
    const nuevosSeleccionados = new Set(creditosSeleccionados);
    if (nuevosSeleccionados.has(creditoId)) {
      nuevosSeleccionados.delete(creditoId);
    } else {
      nuevosSeleccionados.add(creditoId);
    }
    setCreditosSeleccionados(nuevosSeleccionados);
  };

  const toggleMetodoPagoCompleto = (metodoPago: MetodoPagoAgrupado) => {
    const nuevosSeleccionados = new Set(creditosSeleccionados);
    const todosSeleccionados = metodoPago.creditos.every(c => creditosSeleccionados.has(c.id));

    if (todosSeleccionados) {
      metodoPago.creditos.forEach(c => nuevosSeleccionados.delete(c.id));
    } else {
      metodoPago.creditos.forEach(c => nuevosSeleccionados.add(c.id));
    }

    setCreditosSeleccionados(nuevosSeleccionados);
  };

  const toggleClienteCompleto = (cliente: ClienteAgrupado) => {
    const nuevosSeleccionados = new Set(creditosSeleccionados);
    const todosSeleccionados = cliente.metodosPago.every(mp =>
      mp.creditos.every(c => creditosSeleccionados.has(c.id))
    );

    if (todosSeleccionados) {
      cliente.metodosPago.forEach(mp => {
        mp.creditos.forEach(c => nuevosSeleccionados.delete(c.id));
      });
    } else {
      cliente.metodosPago.forEach(mp => {
        mp.creditos.forEach(c => nuevosSeleccionados.add(c.id));
      });
    }

    setCreditosSeleccionados(nuevosSeleccionados);
  };

  // Calcular cuántas facturas se generarán (una por cliente + método de pago)
  const getFacturasAGenerar = useCallback(() => {
    const facturas: Array<{
      cliente_id: number;
      cliente_nombre: string;
      forma_pago_sat: string;
      forma_pago_nombre: string;
      creditos_ids: number[];
      total: number;
    }> = [];

    clientesAgrupados.forEach(cliente => {
      cliente.metodosPago.forEach(metodoPago => {
        const creditosSeleccionadosEnMetodo = metodoPago.creditos.filter(c =>
          creditosSeleccionados.has(c.id)
        );

        if (creditosSeleccionadosEnMetodo.length > 0) {
          facturas.push({
            cliente_id: cliente.cliente_id,
            cliente_nombre: cliente.cliente_nombre,
            forma_pago_sat: metodoPago.formaPagoSAT,
            forma_pago_nombre: metodoPago.formaPagoNombre,
            creditos_ids: creditosSeleccionadosEnMetodo.map(c => c.id),
            total: creditosSeleccionadosEnMetodo.reduce((sum, c) => sum + Number(c.total), 0)
          });
        }
      });
    });

    return facturas;
  }, [clientesAgrupados, creditosSeleccionados]);

  const calcularTotalSeleccionado = useCallback(() => {
    return getFacturasAGenerar().reduce((sum, f) => sum + f.total, 0);
  }, [getFacturasAGenerar]);

  const generarFacturas = async () => {
    try {
      const facturasAGenerar = getFacturasAGenerar();

      if (facturasAGenerar.length === 0) {
        await Swal.fire({
          icon: 'warning',
          title: 'Sin selección',
          text: 'Debes seleccionar al menos un crédito para facturar',
        });
        return;
      }

      // Confirmar acción
      const confirmar = await Swal.fire({
        title: '¿Generar facturas?',
        html: `
          <p>Se generarán <strong>${facturasAGenerar.length}</strong> factura(s) para <strong>${creditosSeleccionados.size}</strong> crédito(s).</p>
          <div class="mt-3 text-left text-sm max-h-40 overflow-y-auto">
            ${facturasAGenerar.map(f => `
              <div class="py-1 border-b border-gray-100">
                <span class="font-medium">${f.cliente_nombre}</span>
                <span class="text-gray-500"> - ${f.forma_pago_nombre}</span>
                <span class="text-gray-600 ml-2">(${f.creditos_ids.length} créditos)</span>
              </div>
            `).join('')}
          </div>
          <p class="mt-3 text-gray-600">Total a facturar: <strong>${formatCurrency(calcularTotalSeleccionado())}</strong></p>
        `,
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#4f46e5',
        cancelButtonColor: '#6b7280',
        confirmButtonText: 'Generar Facturas',
        cancelButtonText: 'Cancelar',
      });

      if (!confirmar.isConfirmed) return;

      setGenerandoFacturas(true);

      // Preparar datos para enviar al backend
      const facturasData = facturasAGenerar.map(f => ({
        cliente_id: f.cliente_id,
        forma_pago_sat: f.forma_pago_sat,
        creditos_ids: f.creditos_ids
      }));

      const response = await api.post('/creditos/facturacion-multiple/generar', {
        facturas: facturasData
      });

      if (response.data.status === 'success') {
        const { exitosos, fallidos } = response.data.data;

        if (exitosos > 0) {
          await Swal.fire({
            icon: 'success',
            title: 'Facturación completada',
            html: `
              <p><strong>${exitosos}</strong> factura(s) generada(s) exitosamente</p>
              ${fallidos > 0 ? `<p class="text-red-600"><strong>${fallidos}</strong> factura(s) con errores</p>` : ''}
            `,
          });
          onFacturasGeneradas();
          onClose();
        } else {
          await Swal.fire({
            icon: 'error',
            title: 'Error en facturación',
            text: 'No se pudo generar ninguna factura. Revisa los detalles de los clientes.',
          });
        }
      } else {
        throw new Error(response.data.message || 'Error al generar facturas');
      }

    } catch (error: any) {
      console.error('Error al generar facturas:', error);
      await Swal.fire({
        icon: 'error',
        title: 'Error',
        text: error.response?.data?.message || error.message || 'Error al generar las facturas',
      });
    } finally {
      setGenerandoFacturas(false);
    }
  };

  const verificarClienteFacturaCom = async (cliente: ClienteAgrupado) => {
    try {
      await Swal.fire({
        title: 'Verificando cliente...',
        text: 'Buscando en Factura.com',
        allowOutsideClick: false,
        showConfirmButton: false,
        didOpen: () => Swal.showLoading()
      });

      const response = await api.post('/cfdi/sincronizar-cliente', {
        clienteData: {
          id_cliente: cliente.cliente_id,
          rfc: cliente.cliente_rfc,
          nombre: cliente.cliente_nombre,
          email: cliente.cliente_email || ''
        }
      });

      Swal.close();

      if (response.data.response === 'success' || response.data.status === 'success') {
        await Swal.fire({
          icon: 'success',
          title: 'Cliente verificado',
          text: 'El cliente está registrado en Factura.com',
        });
        await cargarCreditosParaFacturar();
      } else {
        throw new Error(response.data.message || 'Error al verificar cliente');
      }
    } catch (error: any) {
      Swal.close();
      await Swal.fire({
        icon: 'error',
        title: 'Error',
        text: error.response?.data?.message || error.message || 'Error al verificar el cliente',
      });
    }
  };

  // Filtrar clientes
  const clientesFiltrados = clientesAgrupados.filter(cliente => {
    if (!filtroCliente) return true;
    const filtroLower = filtroCliente.toLowerCase();
    return (
      cliente.cliente_nombre.toLowerCase().includes(filtroLower) ||
      cliente.cliente_rfc.toLowerCase().includes(filtroLower)
    );
  });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-gray-600 bg-opacity-50 dark:bg-black dark:opacity-60 overflow-y-auto h-full w-full z-50 flex items-center justify-center">
      <div className="relative bg-white dark:bg-dark-elevated rounded-lg shadow-xl max-w-6xl w-full mx-4 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="sticky top-0 bg-white dark:bg-dark-elevated border-b border-gray-200 dark:border-dark-border px-6 py-4 rounded-t-lg z-10">
          <div className="flex justify-between items-start">
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-dark-text">
                Facturación Múltiple de Créditos
              </h3>
              <p className="text-sm text-gray-500 dark:text-dark-muted mt-1">
                Selecciona los créditos a facturar. Se generará una factura por cada cliente y método de pago.
              </p>
            </div>

            <button
              onClick={onClose}
              className="text-gray-400 dark:text-dark-muted hover:text-gray-600 dark:hover:text-dark-subtle transition-colors"
              disabled={generandoFacturas}
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Barra de búsqueda */}
          <div className="mt-4">
            <div className="relative">
              <input
                type="text"
                value={filtroCliente}
                onChange={(e) => setFiltroCliente(e.target.value)}
                placeholder="Buscar por nombre o RFC del cliente..."
                className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-dark-border rounded-md focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
              />
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <svg className="h-5 w-5 text-gray-400 dark:text-dark-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-4 bg-white dark:bg-dark-elevated">
          {loading ? (
            <div className="flex justify-center items-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
            </div>
          ) : clientesFiltrados.length === 0 ? (
            <div className="text-center py-12">
              <svg className="mx-auto h-12 w-12 text-gray-400 dark:text-dark-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <h3 className="mt-2 text-sm font-medium text-gray-900 dark:text-dark-text">No hay créditos para facturar</h3>
              <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted">
                No se encontraron créditos pendientes de facturar con clientes que tengan RFC válido.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Resumen general */}
              <div className="bg-indigo-50 dark:bg-indigo-900/30 border border-indigo-200 dark:border-indigo-800 rounded-lg p-4">
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div>
                    <p className="text-sm text-indigo-600 font-medium">Clientes</p>
                    <p className="text-2xl font-bold text-indigo-900 dark:text-indigo-300">{clientesFiltrados.length}</p>
                  </div>
                  <div>
                    <p className="text-sm text-indigo-600 font-medium">Total Créditos</p>
                    <p className="text-2xl font-bold text-indigo-900 dark:text-indigo-300">
                      {clientesFiltrados.reduce((sum, c) => sum + c.cantidad, 0)}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-indigo-600 font-medium">Total por Facturar</p>
                    <p className="text-2xl font-bold text-indigo-900 dark:text-indigo-300">
                      {formatCurrency(clientesFiltrados.reduce((sum, c) => sum + c.total, 0))}
                    </p>
                  </div>
                </div>
              </div>

              {/* Lista de clientes con créditos */}
              {clientesFiltrados.map((cliente) => {
                const todosSeleccionados = cliente.metodosPago.every(mp =>
                  mp.creditos.every(c => creditosSeleccionados.has(c.id))
                );
                const algunoSeleccionado = cliente.metodosPago.some(mp =>
                  mp.creditos.some(c => creditosSeleccionados.has(c.id))
                );
                const estaExpandido = clienteExpandido === cliente.cliente_id;

                return (
                  <div key={cliente.cliente_id} className="border border-gray-200 dark:border-dark-border rounded-lg overflow-hidden">
                    {/* Header del cliente */}
                    <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3 border-b border-gray-200 dark:border-dark-border">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <input
                            type="checkbox"
                            checked={todosSeleccionados}
                            ref={input => {
                              if (input) {
                                input.indeterminate = algunoSeleccionado && !todosSeleccionados;
                              }
                            }}
                            onChange={() => toggleClienteCompleto(cliente)}
                            className="h-5 w-5 text-indigo-600 rounded border-gray-300 dark:border-dark-border focus:ring-indigo-500"
                          />
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <h4 className="text-md font-semibold text-gray-900 dark:text-dark-text">
                                {cliente.cliente_nombre}
                              </h4>
                              {cliente.factura_com_uid ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-400">
                                  Verificado
                                </span>
                              ) : (
                                <button
                                  onClick={() => verificarClienteFacturaCom(cliente)}
                                  className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-400 hover:bg-yellow-200 dark:hover:bg-yellow-900/50"
                                >
                                  Verificar
                                </button>
                              )}
                            </div>
                            <p className="text-sm text-gray-600 dark:text-dark-subtle">
                              RFC: <span className="font-medium">{cliente.cliente_rfc}</span>
                              <span className="mx-2">•</span>
                              {cliente.metodosPago.length} método(s) de pago • {cliente.cantidad} créditos
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="text-right">
                            <p className="text-lg font-bold text-gray-900 dark:text-dark-text">
                              {formatCurrency(cliente.total)}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-dark-muted">Total del cliente</p>
                          </div>
                          <button
                            onClick={() => setClienteExpandido(estaExpandido ? null : cliente.cliente_id)}
                            className="p-2 text-gray-400 dark:text-dark-muted hover:text-gray-600 dark:hover:text-dark-subtle"
                          >
                            <svg
                              className={`w-5 h-5 transition-transform ${estaExpandido ? 'rotate-180' : ''}`}
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Métodos de pago (expandible) */}
                    {estaExpandido && (
                      <div className="divide-y divide-gray-100 dark:divide-dark-border">
                        {cliente.metodosPago.map((metodoPago) => {
                          const todosEnMetodo = metodoPago.creditos.every(c => creditosSeleccionados.has(c.id));
                          const algunoEnMetodo = metodoPago.creditos.some(c => creditosSeleccionados.has(c.id));
                          const metodoExpandido = metodoPagoExpandido === `${cliente.cliente_id}-${metodoPago.formaPagoSAT}`;

                          return (
                            <div key={metodoPago.formaPagoSAT} className="bg-white dark:bg-dark-elevated">
                              {/* Header del método de pago */}
                              <div className="px-4 py-2 bg-gray-50/50 dark:bg-dark-surface/50 flex items-center justify-between">
                                <div className="flex items-center space-x-3">
                                  <input
                                    type="checkbox"
                                    checked={todosEnMetodo}
                                    ref={input => {
                                      if (input) {
                                        input.indeterminate = algunoEnMetodo && !todosEnMetodo;
                                      }
                                    }}
                                    onChange={() => toggleMetodoPagoCompleto(metodoPago)}
                                    className="h-4 w-4 text-indigo-600 rounded border-gray-300 focus:ring-indigo-500"
                                  />
                                  <div>
                                    <span className="text-sm font-medium text-gray-700">
                                      {metodoPago.formaPagoNombre}
                                    </span>
                                    <span className="ml-2 text-xs text-gray-500">
                                      (Código SAT: {metodoPago.formaPagoSAT})
                                    </span>
                                    <span className="ml-2 text-xs text-gray-400">
                                      • {metodoPago.cantidad} créditos
                                    </span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-3">
                                  <span className="text-sm font-semibold text-gray-700">
                                    {formatCurrency(metodoPago.total)}
                                  </span>
                                  <button
                                    onClick={() => setMetodoPagoExpandido(metodoExpandido ? null : `${cliente.cliente_id}-${metodoPago.formaPagoSAT}`)}
                                    className="p-1 text-gray-400 hover:text-gray-600"
                                  >
                                    <svg
                                      className={`w-4 h-4 transition-transform ${metodoExpandido ? 'rotate-180' : ''}`}
                                      fill="none"
                                      stroke="currentColor"
                                      viewBox="0 0 24 24"
                                    >
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                    </svg>
                                  </button>
                                </div>
                              </div>

                              {/* Lista de créditos del método de pago */}
                              {metodoExpandido && (
                                <div className="divide-y divide-gray-100 dark:divide-dark-border">
                                  {metodoPago.creditos.map((credito) => (
                                    <div
                                      key={credito.id}
                                      className={`px-8 py-2 hover:bg-gray-50 transition-colors ${
                                        creditosSeleccionados.has(credito.id) ? 'bg-indigo-50/50' : ''
                                      }`}
                                    >
                                      <div className="flex items-center justify-between">
                                        <div className="flex items-center space-x-3">
                                          <input
                                            type="checkbox"
                                            checked={creditosSeleccionados.has(credito.id)}
                                            onChange={() => toggleCreditoSeleccion(credito.id)}
                                            className="h-4 w-4 text-indigo-600 rounded border-gray-300 focus:ring-indigo-500"
                                          />
                                          <div>
                                            <div className="flex items-center gap-2">
                                              <p className="text-sm font-medium text-gray-900">
                                                Crédito #{credito.id}
                                              </p>
                                              {credito.ticket?.folio && (
                                                <span className="text-xs text-gray-500">
                                                  (Venta #{credito.ticket.folio})
                                                </span>
                                              )}
                                              <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                                                credito.estado === EstadoCredito.LIQUIDADO
                                                  ? 'bg-green-100 text-green-800'
                                                  : credito.estado === EstadoCredito.VENCIDO
                                                  ? 'bg-red-100 text-red-800'
                                                  : credito.estado === EstadoCredito.PARCIAL
                                                  ? 'bg-blue-100 text-blue-800'
                                                  : 'bg-yellow-100 text-yellow-800'
                                              }`}>
                                                {credito.estado}
                                              </span>
                                            </div>
                                            <p className="text-xs text-gray-500">
                                              {formatDateShort(credito.fecha_credito)}
                                            </p>
                                          </div>
                                        </div>
                                        <div className="text-right">
                                          <p className="text-sm font-semibold text-gray-900">
                                            {formatCurrency(Number(credito.total))}
                                          </p>
                                        </div>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        {clientesFiltrados.length > 0 && (
          <div className="sticky bottom-0 bg-white border-t border-gray-200 px-6 py-4 rounded-b-lg">
            <div className="flex justify-between items-center">
              <div>
                <p className="text-sm text-gray-600">
                  {creditosSeleccionados.size} créditos seleccionados • {getFacturasAGenerar().length} facturas a generar
                </p>
                <p className="text-lg font-bold text-gray-900">
                  Total: {formatCurrency(calcularTotalSeleccionado())}
                </p>
              </div>
              <div className="flex space-x-3">
                <button
                  onClick={onClose}
                  disabled={generandoFacturas}
                  className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={generarFacturas}
                  disabled={generandoFacturas || creditosSeleccionados.size === 0}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors inline-flex items-center"
                >
                  {generandoFacturas ? (
                    <>
                      <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Generando...
                    </>
                  ) : (
                    <>
                      <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      Generar {getFacturasAGenerar().length} {getFacturasAGenerar().length === 1 ? 'Factura' : 'Facturas'}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default FacturacionMultipleCreditosModal;
