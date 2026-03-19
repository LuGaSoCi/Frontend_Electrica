import api from '../config/api';
import {
  Credito,
  PagoCredito,
  AjusteCredito,
  RegistrarPagoDTO,
  RegistrarPagosMultiplesDTO,
  RegistrarAjusteDTO,
  CancelarCreditoDTO,
  FiltrosCreditos,
  ResumenCreditos
} from '../types/credito';

export interface ElegibilidadComplementoPago {
  eligible: boolean;
  reason: string | null;
}

export interface TimbrarComplementoPagoResponse {
  rep_uuid: string;
  rep_uid?: string;
}

/**
 * Obtener lista de créditos con filtros opcionales
 */
export const getCreditos = async (filtros?: FiltrosCreditos): Promise<Credito[]> => {
  try {
    const params = new URLSearchParams();

    if (filtros?.cliente_id) params.append('cliente_id', filtros.cliente_id.toString());
    if (filtros?.estado) params.append('estado', filtros.estado);
    if (filtros?.fecha_inicio) params.append('fecha_inicio', filtros.fecha_inicio);
    if (filtros?.fecha_fin) params.append('fecha_fin', filtros.fecha_fin);
    if (filtros?.vencidos !== undefined) params.append('vencidos', filtros.vencidos.toString());
    if (filtros?.sucursal_id) params.append('sucursal_id', filtros.sucursal_id.toString());

    const response = await api.get(`/creditos?${params.toString()}`);
    const creditos = response.data.data;

    // Mapear 'venta' a 'ticket' para compatibilidad con el frontend
    return creditos.map((credito: any) => ({
      ...credito,
      ticket: credito.venta ? {
        id_ticket: credito.venta.id_venta,
        folio: credito.venta.folio,
        cfdi_status: credito.venta.cfdi_status,
        cfdi_uuid: credito.venta.cfdi_uuid,
        observaciones: credito.venta.observaciones || undefined,
        detalles: credito.venta.detalles?.map((d: any) => ({
          id_detalle: d.id_detalle,
          cantidad: d.cantidad,
          precio_unitario: d.precio_unitario,
          subtotal: d.subtotal,
          producto: d.producto ? {
            id_producto: d.producto.id_producto,
            nombre: d.producto.nombre,
            codigo: d.producto.codigo
          } : undefined
        })),
        sucursal: credito.venta.sucursal ? {
          id_sucursal: credito.venta.sucursal.id_sucursal,
          nombre: credito.venta.sucursal.nombre
        } : undefined
      } : undefined
    }));
  } catch (error: any) {
    console.error('Error al obtener créditos:', error);
    throw new Error(error.response?.data?.message || 'Error al obtener créditos');
  }
};

/**
 * Obtener un crédito por ID con todas sus relaciones
 */
export const getCreditoById = async (id: number): Promise<Credito> => {
  try {
    const response = await api.get(`/creditos/${id}`);
    return response.data.data;
  } catch (error: any) {
    console.error('Error al obtener crédito:', error);
    throw new Error(error.response?.data?.message || 'Error al obtener crédito');
  }
};

/**
 * Obtener créditos de un cliente específico
 */
export const getCreditosByCliente = async (clienteId: number): Promise<Credito[]> => {
  try {
    const response = await api.get(`/creditos/cliente/${clienteId}`);
    return response.data.data;
  } catch (error: any) {
    console.error('Error al obtener créditos del cliente:', error);
    throw new Error(error.response?.data?.message || 'Error al obtener créditos del cliente');
  }
};

/**
 * Cancelar un crédito
 */
export const cancelarCredito = async (id: number, data: CancelarCreditoDTO): Promise<Credito> => {
  try {
    const response = await api.post(`/creditos/${id}/cancelar`, data);
    return response.data.data;
  } catch (error: any) {
    console.error('Error al cancelar crédito:', error);
    throw new Error(error.response?.data?.message || 'Error al cancelar crédito');
  }
};

/**
 * Recalcular el estado de un crédito
 */
export const recalcularEstado = async (id: number): Promise<Credito> => {
  try {
    const response = await api.post(`/creditos/${id}/recalcular`);
    return response.data.data;
  } catch (error: any) {
    console.error('Error al recalcular estado:', error);
    throw new Error(error.response?.data?.message || 'Error al recalcular estado');
  }
};

/**
 * Obtener historial de pagos de un crédito
 */
export const getPagosByCredito = async (creditoId: number): Promise<PagoCredito[]> => {
  try {
    const response = await api.get(`/creditos/${creditoId}/pagos`);
    return response.data.data;
  } catch (error: any) {
    console.error('Error al obtener pagos:', error);
    throw new Error(error.response?.data?.message || 'Error al obtener pagos');
  }
};

/**
 * Verificar si el crédito permite timbrar complemento (solo si la venta fue facturada en PPD)
 */
export const getElegibilidadComplementoPago = async (creditoId: number): Promise<ElegibilidadComplementoPago> => {
  const response = await api.get(`/creditos/${creditoId}/complemento/eligibilidad`);
  return response.data.data as ElegibilidadComplementoPago;
};

/**
 * Timbrar complemento (REP) para un pago específico del crédito
 */
export const timbrarComplementoPago = async (
  creditoId: number,
  pagoId: number
): Promise<TimbrarComplementoPagoResponse> => {
  const response = await api.post(`/creditos/${creditoId}/pagos/${pagoId}/complemento`);
  return response.data.data as TimbrarComplementoPagoResponse;
};

/**
 * Registrar un pago a un crédito
 */
export const registrarPago = async (creditoId: number, data: RegistrarPagoDTO): Promise<{ pago: PagoCredito; credito: Credito }> => {
  try {
    const response = await api.post(`/creditos/${creditoId}/pagos`, data);
    return response.data.data;
  } catch (error: any) {
    console.error('Error al registrar pago:', error);
    throw new Error(error.response?.data?.message || 'Error al registrar pago');
  }
};

/**
 * Registrar múltiples pagos a un crédito
 */
export const registrarPagosMultiples = async (creditoId: number, data: RegistrarPagosMultiplesDTO): Promise<{ pagos: PagoCredito[]; credito: Credito }> => {
  try {
    const response = await api.post(`/creditos/${creditoId}/pagos/multiple`, data);
    return response.data.data;
  } catch (error: any) {
    console.error('Error al registrar pagos múltiples:', error);
    throw new Error(error.response?.data?.message || 'Error al registrar pagos múltiples');
  }
};

/**
 * Obtener historial de ajustes de un crédito
 */
export const getAjustesByCredito = async (creditoId: number): Promise<AjusteCredito[]> => {
  try {
    const response = await api.get(`/creditos/${creditoId}/ajustes`);
    return response.data.data;
  } catch (error: any) {
    console.error('Error al obtener ajustes:', error);
    throw new Error(error.response?.data?.message || 'Error al obtener ajustes');
  }
};

/**
 * Registrar un ajuste a un crédito
 */
export const registrarAjuste = async (creditoId: number, data: RegistrarAjusteDTO): Promise<{ ajuste: AjusteCredito; credito: Credito }> => {
  try {
    const response = await api.post(`/creditos/${creditoId}/ajustes`, data);
    return response.data.data;
  } catch (error: any) {
    console.error('Error al registrar ajuste:', error);
    throw new Error(error.response?.data?.message || 'Error al registrar ajuste');
  }
};

/**
 * Obtener resumen de créditos (métricas)
 */
export const getResumenCreditos = async (): Promise<ResumenCreditos> => {
  try {
    const response = await api.get('/creditos/resumen');
    const data = response.data.data;

    // Mapear respuesta del backend al formato esperado por el frontend
    return {
      total_creditos: data.total_creditos || 0,
      total_pendiente: data.por_estado?.pendiente?.cantidad || 0,
      total_parcial: data.por_estado?.parcial?.cantidad || 0,
      total_vencido: data.por_estado?.vencido?.cantidad || 0,
      total_liquidado: data.por_estado?.liquidado?.cantidad || 0,
      total_cancelado: data.por_estado?.cancelado?.cantidad || 0,
      monto_total: (data.total_adeudado || 0) + (data.total_recuperado || 0),
      monto_saldo: data.total_adeudado || 0,
      monto_pagado: data.total_recuperado || 0
    };
  } catch (error: any) {
    console.error('Error al obtener resumen:', error);
    throw new Error(error.response?.data?.message || 'Error al obtener resumen de créditos');
  }
};

/**
 * Actualizar estados de créditos vencidos
 */
export const actualizarVencidos = async (): Promise<{ actualizados: number }> => {
  try {
    const response = await api.post('/creditos/actualizar-vencidos');
    return { actualizados: response.data.data.creditos_actualizados };
  } catch (error: any) {
    console.error('Error al actualizar vencidos:', error);
    throw new Error(error.response?.data?.message || 'Error al actualizar créditos vencidos');
  }
};

/**
 * Limpiar créditos huérfanos (cuya venta fue eliminada)
 */
export const limpiarCreditosHuerfanos = async (): Promise<{ creditos_eliminados: number; detalles: string[] }> => {
  try {
    const response = await api.post('/creditos/limpiar-huerfanos');
    return response.data.data;
  } catch (error: any) {
    console.error('Error al limpiar créditos huérfanos:', error);
    throw new Error(error.response?.data?.message || 'Error al limpiar créditos huérfanos');
  }
};

// Interfaces para Aging de Cartera
export interface AgingCreditoItem {
  id: number;
  cliente_nombre: string;
  cliente_rfc: string | null;
  saldo: number;
  dias_vencido: number;
  fecha_vencimiento: string;
}

export interface AgingRange {
  rango: string;
  dias_min: number;
  dias_max: number | null;
  cantidad: number;
  monto_total: number;
  porcentaje: number;
  creditos: AgingCreditoItem[];
}

export interface AgingCarteraResult {
  fecha_corte: string;
  total_cartera: number;
  total_vencida: number;
  total_corriente: number;
  rangos: AgingRange[];
}

/**
 * Obtener reporte de Aging de Cartera
 */
export const getAgingCartera = async (): Promise<AgingCarteraResult> => {
  try {
    const response = await api.get('/creditos/aging');
    return response.data.data;
  } catch (error: any) {
    console.error('Error al obtener aging de cartera:', error);
    throw new Error(error.response?.data?.message || 'Error al obtener reporte de aging');
  }
};

// Interfaces para sincronización
export interface SincronizarVentasResult {
  total_ventas_pendientes: number;
  creditos_creados: number;
  creditos_existentes: number;
  errores: string[];
}

/**
 * Sincronizar ventas pendientes a créditos
 */
export const sincronizarVentasPendientes = async (diasPlazo: number = 30): Promise<SincronizarVentasResult> => {
  try {
    const response = await api.post('/creditos/sincronizar-ventas', { dias_plazo: diasPlazo });
    return response.data.data;
  } catch (error: any) {
    console.error('Error al sincronizar ventas:', error);
    throw new Error(error.response?.data?.message || 'Error al sincronizar ventas pendientes');
  }
};

/**
 * Crear crédito desde una venta específica
 */
export const crearCreditoDesdeVenta = async (ventaId: number, diasPlazo: number = 30): Promise<Credito> => {
  try {
    const response = await api.post('/creditos/crear-desde-venta', {
      venta_id: ventaId,
      dias_plazo: diasPlazo
    });
    return response.data.data;
  } catch (error: any) {
    console.error('Error al crear crédito desde venta:', error);
    throw new Error(error.response?.data?.message || 'Error al crear crédito desde venta');
  }
};

/**
 * Formatear monto a moneda mexicana
 */
export const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN'
  }).format(amount);
};

/**
 * Formatear fecha a formato legible
 */
export const formatDate = (date: string): string => {
  return new Date(date).toLocaleDateString('es-MX', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
};

/**
 * Formatear fecha corta
 */
export const formatDateShort = (date: string): string => {
  return new Date(date).toLocaleDateString('es-MX');
};

/**
 * Calcular días de vencimiento
 */
export const calcularDiasVencimiento = (fechaVencimiento: string): number => {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const vencimiento = new Date(fechaVencimiento);
  vencimiento.setHours(0, 0, 0, 0);
  const diffTime = vencimiento.getTime() - hoy.getTime();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
};

/**
 * Obtener texto de vencimiento
 */
export const getTextoVencimiento = (fechaVencimiento: string): string => {
  const dias = calcularDiasVencimiento(fechaVencimiento);

  if (dias < 0) {
    return `Vencido hace ${Math.abs(dias)} día${Math.abs(dias) !== 1 ? 's' : ''}`;
  } else if (dias === 0) {
    return 'Vence hoy';
  } else if (dias === 1) {
    return 'Vence mañana';
  } else if (dias <= 7) {
    return `Vence en ${dias} días`;
  } else {
    return `Vence el ${formatDateShort(fechaVencimiento)}`;
  }
};
