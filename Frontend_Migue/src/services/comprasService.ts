import api from '../config/api';

// Interfaces para las compras actualizadas
export interface Proveedor {
  id_proveedor: number;
  nombre: string;
  contacto?: string;
  email: string; // No opcional para nuestro formulario
  telefono: string; // No opcional para nuestro formulario
  direccion?: string;
  observaciones?: string;
  activo: boolean;
}

export interface ProveedorFormData {
  nombre: string;
  contacto?: string;
  email: string;
  telefono: string;
  direccion?: string;
  observaciones?: string;
}

export interface DetalleCompra {
  id_detalle_compra?: number;
  id_compra?: number;
  id_producto: number | null;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
  producto?: {
    id_producto: number;
    nombre: string;
  } | null;
  nombreItem?: string | null;
}

// ========== INTERFACE ACTUALIZADA CON NUEVOS CAMPOS ==========
export interface Compra {
  id_compra?: number;
  id_proveedor: number;
  id_sucursal?: number;
  fecha?: string;
  total: number;
  estado: 'pendiente' | 'pedido' | 'en_transito' | 'surtido' | 'cancelado';
  numeroFactura?: string;
  fechaEntregaEsperada?: string;
  numeroSeguimiento?: string;
  observaciones?: string;
  tipoCompra?: 'credito' | 'pagada';           // ← NUEVO CAMPO
  fechaSurtidoCancelacion?: string;            // ← NUEVO CAMPO
  proveedor?: Proveedor;
  sucursal?: {
    id_sucursal: number;
    nombre: string;
  };
  detallesCompra?: DetalleCompra[];
}

export interface ProductoCompra {
  id_producto: number;
  nombre: string;
  cantidad: number;
  precio: number;
  actualizarCosto?: boolean;
}

// ========== INTERFACE PARA CREAR COMPRAS ==========
export interface CompraCreate {
  id_proveedor: number;
  id_sucursal?: number;
  productos: ProductoCompra[];
  numeroFactura?: string;
  fechaEntregaEsperada?: string;
  numeroSeguimiento?: string;
  observaciones?: string;
  estado?: string;
  tipoCompra?: 'credito' | 'pagada';
  fechaSurtidoCancelacion?: string;
}

// Obtener todas las compras
export const getCompras = async (): Promise<Compra[]> => {
  try {
    const response = await api.get('/compras');
    return response.data;
  } catch (error) {
    console.error('Error al obtener compras:', error);
    throw new Error('No se pudieron cargar las compras. Por favor, verifica la conexión con el servidor.');
  }
};

// Obtener una compra por ID
export const getCompraById = async (id: number): Promise<Compra> => {
  try {
    const response = await api.get(`/compras/${id}`);
    return response.data;
  } catch (error) {
    console.error('Error al obtener la compra:', error);
    throw new Error('No se pudo cargar la compra. Por favor, verifica la conexión con el servidor.');
  }
};

// Crear una nueva compra
export const createCompra = async (compra: CompraCreate): Promise<Compra> => {
  try {
    const response = await api.post('/compras', compra);
    return response.data;
  } catch (error) {
    console.error('Error al crear la compra:', error);
    throw new Error('No se pudo crear la compra. Por favor, verifica los datos e intenta nuevamente.');
  }
};

// Actualizar una compra existente
export const updateCompra = async (id: number, compra: CompraCreate): Promise<Compra> => {
  try {
    const response = await api.put(`/compras/${id}`, compra);
    return response.data;
  } catch (error) {
    console.error('Error al actualizar la compra:', error);
    throw new Error('No se pudo actualizar la compra. Por favor, verifica los datos e intenta nuevamente.');
  }
};

// Actualizar el estado de una compra
export const updateEstadoCompra = async (id: number, estado: Compra['estado']): Promise<Compra> => {
  try {
    const response = await api.patch(`/compras/${id}/estado`, { estado });
    return response.data;
  } catch (error) {
    console.error('Error al actualizar el estado de la compra:', error);
    throw new Error('No se pudo actualizar el estado de la compra. Por favor, intenta nuevamente.');
  }
};

// ========== NUEVA FUNCIÓN PARA ACTUALIZAR TIPO DE COMPRA ==========
export const updateTipoCompra = async (id: number, tipoCompra: 'credito' | 'pagada'): Promise<Compra> => {
  try {
    const response = await api.patch(`/compras/${id}/tipo`, { tipoCompra });
    return response.data;
  } catch (error) {
    console.error('Error al actualizar el tipo de compra:', error);
    throw new Error('No se pudo actualizar el tipo de compra. Por favor, intenta nuevamente.');
  }
};

// Eliminar una compra
export const deleteCompra = async (id: number): Promise<void> => {
  try {
    await api.delete(`/compras/${id}`);
  } catch (error) {
    console.error('Error al eliminar la compra:', error);
    throw new Error('No se pudo eliminar la compra. Por favor, intenta nuevamente.');
  }
};

// Obtener todos los proveedores
export const getProveedores = async (): Promise<Proveedor[]> => {
  try {
    const response = await api.get('/proveedores');
    return response.data;
  } catch (error) {
    console.error('Error al obtener proveedores:', error);
    throw new Error('No se pudieron cargar los proveedores. Por favor, verifica la conexión con el servidor.');
  }
};

// Crear un nuevo proveedor
export const createProveedor = async (proveedor: ProveedorFormData): Promise<Proveedor> => {
  try {
    const response = await api.post('/proveedores', proveedor);
    return response.data;
  } catch (error) {
    console.error('Error al crear el proveedor:', error);
    throw new Error('No se pudo crear el proveedor. Por favor, verifica los datos e intenta nuevamente.');
  }
};

// Actualizar un proveedor existente
export const updateProveedor = async (id: number, proveedor: Partial<Proveedor>): Promise<Proveedor> => {
  try {
    const response = await api.put(`/proveedores/${id}`, proveedor);
    return response.data;
  } catch (error) {
    console.error('Error al actualizar el proveedor:', error);
    throw new Error('No se pudo actualizar el proveedor. Por favor, verifica los datos e intenta nuevamente.');
  }
};

// Eliminar un proveedor (desactivarlo)
export const deleteProveedor = async (id: number): Promise<void> => {
  try {
    await api.delete(`/proveedores/${id}`);
  } catch (error) {
    console.error('Error al eliminar el proveedor:', error);
    throw new Error('No se pudo eliminar el proveedor. Por favor, intenta nuevamente.');
  }
};

// Obtener el siguiente número de factura
export const getNextInvoiceNumber = async (): Promise<string> => {
  try {
    const response = await api.get('/compras/next-invoice-number');
    return response.data.numeroFactura;
  } catch (error) {
    console.error('Error al obtener el siguiente número de factura:', error);
    throw new Error('No se pudo obtener el número de factura. Por favor, intenta nuevamente.');
  }
};

// Obtener la cantidad de compras pendientes (estado = 'pedido')
export const getComprasPendientesCount = async (): Promise<number> => {
  try {
    const response = await api.get('/compras/pendientes/count');
    return response.data.count;
  } catch (error) {
    console.error('Error al obtener cantidad de compras pendientes:', error);
    return 0;
  }
};

// Obtener compras pendientes con detalles
export const getComprasPendientes = async (): Promise<Compra[]> => {
  try {
    const response = await api.get('/compras');
    // Filtrar solo compras con estado 'pedido'
    return response.data.filter((c: Compra) => c.estado === 'pedido');
  } catch (error) {
    console.error('Error al obtener compras pendientes:', error);
    return [];
  }
};