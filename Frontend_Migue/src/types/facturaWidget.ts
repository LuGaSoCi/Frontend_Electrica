export interface Cliente {
  id?: string
  nombre: string
  email: string
  email2?: string
  email3?: string
  rfc?: string
  direccion?: string
  codigoPostal?: string
  telefono?: string
  regimenFiscal?: string
  usoCFDI?: string
}

export interface Concepto {
  id?: string
  descripcion: string
  cantidad: number
  precioUnitario: number
  unidad?: string
  impuestos?: Impuesto[]
  // Campos específicos de la API de factura.com
  ClaveProdServ?: string // Clave del producto o servicio según catálogo SAT
  ClaveUnidad?: string // Clave de unidad de medida según catálogo SAT
  ObjetoImp?: string // Objeto de impuesto (02 = objeto de impuesto)
}

export interface Impuesto {
  tipo: 'IVA' | 'IEPS' | 'ISR'
  tasa: number
  importe: number
}

export interface Factura {
  id?: string
  serie?: string
  folio?: string
  fecha: string
  cliente: Cliente
  conceptos: Concepto[]
  subtotal: number
  totalImpuestos: number
  total: number
  moneda: string
  metodoPago?: string
  formaPago?: string
  condicionesPago?: string
  estado?: 'pendiente' | 'pagada' | 'cancelada'
  receptorId?: string // UID del cliente receptor (usado cuando el cliente ya existe en el sistema)
  lugarExpedicion?: string // Código postal del lugar de expedición (sucursal)
  idSucursal?: number // ID de la sucursal que factura
  esComplementoPago?: boolean // true si el CFDI es un complemento de pago (REP)
  montoPagoReal?: number // Monto real del abono (solo para complementos de pago)
}

export interface FacturaResponse {
  success: boolean
  data?: Factura
  error?: string
  message?: string
}

export interface ConfiguracionFactura {
  apiKey: string
  apiSecret?: string
  apiUrl: string
  plugin?: string
  ambiente?: 'sandbox' | 'production'
  serie?: string
  moneda?: string
  metodoPago?: string
  formaPago?: string
}

export interface ListarFacturasParams {
  month?: string
  year?: string
  rfc?: string
  page?: number
  per_page?: number
}

export interface ClienteCompleto {
  rfc: string
  razons: string
  codpos: string | number
  email: string
  usocfdi?: string
  regimen: string
  calle?: string
  numero_exterior?: string
  numero_interior?: string
  colonia?: string
  ciudad?: string
  delegacion?: string
  localidad?: string
  estado?: string
  pais: string
  numregidtrib?: string
  nombre?: string
  apellidos?: string
  telefono?: string
  email2?: string
  email3?: string
}

export interface ClienteResponse {
  status: 'success' | 'error'
  Data?: {
    RazonSocial: string
    RFC: string
    Regimen: string
    RegimenId: string
    Calle?: string
    Numero?: string
    Interior?: string
    Colonia?: string
    CodigoPostal: string
    Ciudad?: string
    Delegacion?: string
    Estado?: string
    Pais: string
    NumRegIdTrib?: string
    UsoCFDI?: string
    Contacto?: {
      Nombre?: string
      Apellidos?: string
      Email: string
      Email2?: string
      Email3?: string
      Telefono?: string
    }
    UID: string
    cfdis: number
    cuentas_banco: any[]
  }
  message?: string | Record<string, string[]>
}

export interface EliminarClienteResponse {
  response: 'success' | 'error'
  message: string
}

// ✅ NUEVO: Interfaz para clientes combinados (Factura.com + Local)
export interface ClienteCombinado {
  // Campos de Factura.com API
  RazonSocial: string
  RFC: string
  Regimen: string
  RegimenId: string
  Calle?: string
  Numero?: string
  Interior?: string
  Colonia?: string
  CodigoPostal: string
  Ciudad?: string
  Delegacion?: string
  Estado?: string
  Pais: string
  NumRegIdTrib?: string
  UsoCFDI?: string
  Contacto?: {
    Nombre?: string
    Apellidos?: string
    Email: string
    Email2?: string
    Email3?: string
    Telefono?: string
  }
  UID: string
  cfdis: number
  cuentas_banco: any[]

  // ✅ Campos adicionales para identificar origen y sincronización
  origen: 'factura.com' | 'local'
  sincronizado: boolean
  id_cliente_local?: number  // Solo para clientes locales
}

// ✅ NUEVO: Interfaces para Ventas Facturadas
export interface VentaFacturada {
  id_venta: number
  folio: string
  fecha: string
  total: number
  cfdi_uuid: string
  cfdi_status: 'timbrado' | 'cancelado' | 'pendiente' | 'error'
  cfdi_fecha_timbrado?: string
  cfdi_folio_serie?: string
  subtotal_sin_iva: number
  monto_iva: number
  cfdi_generado: boolean
  estado: 'completada' | 'cancelada' | 'pendiente' | 'cotizacion'
  cliente: {
    id_cliente: number
    nombre: string
    apellidos: string
    rfc: string
    email?: string
    email2?: string
    email3?: string
    /** UID del cliente en Factura.com (para actualizar email2 y enviar correo) */
    factura_com_uid?: string
  }
  sucursal: {
    id_sucursal: number
    nombre: string
  }
  tipoPago: {
    id_tipo_pago: number
    tipo: string
  }
  detalles: DetalleVenta[]
}

export interface DetalleVenta {
  id_detalle: number
  cantidad: number
  precio_unitario: number
  producto: {
    id_producto: number
    nombre: string
    categoria?: {
      id_categoria: number
      nombre: string
    }
  }
}

export interface VentasFacturadasResponse {
  success: boolean
  total: number
  data: VentaFacturada[]
}
