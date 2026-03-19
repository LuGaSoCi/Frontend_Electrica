// Enums que coinciden con el backend
export enum EstadoCredito {
  PENDIENTE = 'pendiente',
  PARCIAL = 'parcial',
  VENCIDO = 'vencido',
  LIQUIDADO = 'liquidado',
  CANCELADO = 'cancelado'
}

export enum TipoAjuste {
  INCREMENTO = 'incremento',
  DECREMENTO = 'decremento',
  CONDONACION = 'condonacion'
}

// Interfaces principales
export interface Credito {
  id: number;
  cliente_id: number;
  ticket_id: number;
  total: number;
  saldo: number;
  estado: EstadoCredito;
  fecha_credito: string;
  fecha_vencimiento: string;
  motivo_cancelacion: string | null;
  created_at: string;
  updated_at: string;
  // Relaciones
  cliente?: {
    id_cliente: number;
    nombre: string;
    apellidos: string;
    email?: string;
    telefono?: string;
    rfc?: string;
  };
  ticket?: {
    id_ticket: number;
    folio?: string;
    cfdi_status?: string;
    cfdi_uuid?: string;
    detalles?: Array<{
      id_detalle: number;
      cantidad: number;
      precio_unitario: number;
      subtotal: number;
      producto?: {
        id_producto: number;
        nombre: string;
        codigo?: string;
      };
    }>;
    sucursal?: {
      id_sucursal: number;
      nombre: string;
    };
    observaciones?: string;
  };
  pagos?: PagoCredito[];
  ajustes?: AjusteCredito[];
}

export interface PagoCredito {
  id: number;
  credito_id: number;
  monto: number;
  metodo_pago: string;
  fecha_pago: string;
  referencia: string | null;
  usuario_id: number | null;
  created_at: string;
  // CFDI REP (Complemento de pagos) - opcional
  rep_uuid?: string | null;
  rep_uid?: string | null;
  rep_status?: 'timbrado' | 'error' | 'cancelado' | null;
  rep_fecha_timbrado?: string | null;
  rep_error_message?: string | null;
  usuario?: {
    id: number;
    nombre: string;
  };
}

export interface AjusteCredito {
  id: number;
  credito_id: number;
  tipo_ajuste: TipoAjuste;
  monto: number;
  saldo_anterior: number;
  saldo_nuevo: number;
  motivo: string;
  usuario_id: number;
  created_at: string;
  usuario?: {
    id: number;
    nombre: string;
  };
}

// DTOs para crear/actualizar
export interface RegistrarPagoDTO {
  monto: number;
  metodo_pago: string;
  fecha_pago?: string;
  referencia?: string;
  usuario_id?: number;
}

export interface RegistrarPagosMultiplesDTO {
  pagos: RegistrarPagoDTO[];
  usuario_id?: number;
}

export interface RegistrarAjusteDTO {
  tipo_ajuste: TipoAjuste;
  monto: number;
  motivo: string;
  usuario_id: number;
}

export interface CancelarCreditoDTO {
  motivo_cancelacion: string;
}

// Filtros para la lista
export interface FiltrosCreditos {
  cliente_id?: number;
  estado?: EstadoCredito;
  // Rango de fecha de crédito (fecha_credito)
  fecha_inicio?: string;
  fecha_fin?: string;
  vencidos?: boolean;
  sucursal_id?: number;
}

// Resumen de créditos
export interface ResumenCreditos {
  total_creditos: number;
  total_pendiente: number;
  total_parcial: number;
  total_vencido: number;
  total_liquidado: number;
  total_cancelado: number;
  monto_total: number;
  monto_saldo: number;
  monto_pagado: number;
}

// Constantes de métodos de pago
export const METODOS_PAGO = [
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'transferencia', label: 'Transferencia Bancaria' },
  { value: 'tarjeta_credito', label: 'Tarjeta de Crédito' },
  { value: 'tarjeta_debito', label: 'Tarjeta de Débito' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'otro', label: 'Otro' }
];

// Constantes de tipos de ajuste
export const TIPOS_AJUSTE = [
  { value: TipoAjuste.INCREMENTO, label: 'Incremento', description: 'Aumenta el saldo del crédito' },
  { value: TipoAjuste.DECREMENTO, label: 'Decremento', description: 'Disminuye el saldo del crédito' },
  { value: TipoAjuste.CONDONACION, label: 'Condonación', description: 'Perdona parte o todo el saldo' }
];

// Colores por estado
export const ESTADO_COLORS: Record<EstadoCredito, { bg: string; text: string; border: string }> = {
  [EstadoCredito.PENDIENTE]: { bg: 'bg-yellow-100', text: 'text-yellow-800', border: 'border-yellow-200' },
  [EstadoCredito.PARCIAL]: { bg: 'bg-blue-100', text: 'text-blue-800', border: 'border-blue-200' },
  [EstadoCredito.VENCIDO]: { bg: 'bg-red-100', text: 'text-red-800', border: 'border-red-200' },
  [EstadoCredito.LIQUIDADO]: { bg: 'bg-green-100', text: 'text-green-800', border: 'border-green-200' },
  [EstadoCredito.CANCELADO]: { bg: 'bg-gray-100', text: 'text-gray-800', border: 'border-gray-200' }
};

// Labels de estado
export const ESTADO_LABELS: Record<EstadoCredito, string> = {
  [EstadoCredito.PENDIENTE]: 'Pendiente',
  [EstadoCredito.PARCIAL]: 'Parcial',
  [EstadoCredito.VENCIDO]: 'Vencido',
  [EstadoCredito.LIQUIDADO]: 'Liquidado',
  [EstadoCredito.CANCELADO]: 'Cancelado'
};
