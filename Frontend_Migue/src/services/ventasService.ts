import api from '../config/api';

export interface Venta {
  id_venta: number;
  folio: number;
  id_cliente: number;
  id_sucursal: number;
  fecha: string;
  total: number;
  id_tipo_pago: number;
  observaciones?: string;
  estado?: 'pendiente' | 'completada' | 'cancelada' | 'cotizacion';
  cliente: any; 
  detalles?: {
    id_detalle_venta?: number;
    id_producto: number;
    cantidad: number;
    precio_unitario: number;
    subtotal?: number;
    producto?: {
      id_producto: number;
      nombre: string;
      descripcion?: string;
      precio_venta: number;
    };
  }[];
  productos?: {
    id_producto: number;
    nombre: string;
    cantidad: number;
    precio: number;
  }[];
  sucursal?: {
    id_sucursal: number;
    nombre: string;
  };
  tipoPago?: {
    id_tipo_pago: number;
    tipo: string;
  };
  // Campos adicionales
  cliente_frecuente?: boolean;
  descuento?: number | null;
  total_manual?: number | null;
  // Campos CFDI (usando columnas legacy existentes en BD)
  cfdi_generado?: boolean;
  cfdi_uuid?: string;
  cfdi_fecha_timbrado?: string;
  cfdi_status?: 'pendiente' | 'timbrado' | 'cancelado' | 'error';
  cfdi_folio_serie?: string;
  cfdi_error_message?: string;
  cfdi_borrador_uid?: string;
  // Campos de garantías
  aplica_garantia?: boolean;
  tipo_garantia?: 'DEFECTO_FABRICA' | 'REEMPLAZO_PRODUCTO' | 'AJUSTE_PRECIO' | 'OTRO';
  porcentaje_garantia?: number;
  descuento_garantia?: number;
  folio_venta_original?: string;
  observaciones_garantia?: string;
  fecha_garantia?: string;
  id_usuario_autoriza?: number;
  // Campos de IVA
  subtotal_sin_iva?: number;
  monto_iva?: number;
}

export interface VentaCreate {
  id_cliente: number;
  id_sucursal: number;
  fecha: string;
  id_tipo_pago: number | null;
  observaciones?: string;
  estado?: 'pendiente' | 'completada' | 'cancelada' | 'cotizacion';
  detalles: {
    id_producto: number;
    cantidad: number;
    precio_unitario: number;
  }[];
  // Campos adicionales
  cliente_frecuente?: boolean;
  descuento?: number | null;
  total_manual?: number | null;
  total?: number; // Añadir total para enviarlo explícitamente
  folio?: number; // Agregar folio opcional para generar uno único
  // Campos de garantías
  aplica_garantia?: boolean;
  tipo_garantia?: 'DEFECTO_FABRICA' | 'REEMPLAZO_PRODUCTO' | 'AJUSTE_PRECIO' | 'OTRO';
  porcentaje_garantia?: number;
  folio_venta_original?: string;
  observaciones_garantia?: string;
  fecha_garantia?: string;
  id_usuario_autoriza?: number;
  // Campos de IVA
  subtotal_sin_iva?: number;
  monto_iva?: number;
}

// ✅ NUEVA FUNCIÓN: Generar folio único más robusto
export const generateUniqueFolio = (): number => {
  // Combinar timestamp con componentes aleatorios para mayor uniqueness
  const timestamp = Date.now();
  const randomComponent = Math.floor(Math.random() * 10000);
  const folio = timestamp + randomComponent;

  return folio;
};

// ✅ NUEVA FUNCIÓN: Validar si un folio ya existe (para uso futuro)
export const checkFolioExists = async (folio: number): Promise<boolean> => {
  try {
    const response = await api.get(`/ventas/folio/${folio}`);
    return response.data.exists;
  } catch (error) {
    console.error('Error al verificar folio:', error);
    return false; // Asumir que no existe si hay error
  }
};

export const getVentas = async (): Promise<Venta[]> => {
  try {

    const response = await api.get('/ventas');

    // Debug: verificar si vienen campos CFDI
    const ventasConCFDI = response.data.filter((v: any) => v.cfdi_generado || v.cfdi_status || v.cfdi_uuid);

    
    return response.data;
  } catch (error) {
    console.error(' Error al obtener ventas:', error);
    throw new Error('No se pudieron cargar las ventas.');
  }
};

export const getVentasEfectivo = async (sucursal?: number): Promise<Venta[]> => {
  try {
    let url = '/ventas/efectivo';
    if (sucursal) {
      url += `?sucursal=${sucursal}`;
    }
    const response = await api.get(url);
    return response.data;
  } catch (error) {
    console.error('Error al obtener ventas en efectivo:', error);
    throw new Error('No se pudieron cargar las ventas en efectivo.');
  }
};

export const getVentaById = async (id: number): Promise<Venta> => {
  try {
    const response = await api.get(`/ventas/${id}`);
    return response.data;
  } catch (error) {
    console.error(`Error al obtener venta con ID ${id}:`, error);
    throw new Error('No se pudo cargar la información de la venta.');
  }
};

export const createVenta = async (venta: VentaCreate): Promise<Venta> => {
  try {
    // Generar folio único usando la función auxiliar si no se proporciona
    const folioUnico = venta.folio || generateUniqueFolio();
    
    // Asegurarse de enviar explícitamente los campos adicionales
    const ventaConCamposAdicionales = {
      ...venta,
      folio: folioUnico, // ✅ NUEVO: Enviar folio único
      cliente_frecuente: venta.cliente_frecuente || false,
      descuento: venta.descuento !== undefined ? venta.descuento : null,
      total_manual: venta.total_manual !== undefined ? venta.total_manual : null
    };
    
  
    const response = await api.post('/ventas', ventaConCamposAdicionales);
    return response.data;
  } catch (error: any) {
    console.error('Error al crear la venta:', error);
    
    // ✅ AGREGADO: Más información del error
    console.error('Error response completo:', {
      status: error.response?.status,
      statusText: error.response?.statusText,
      data: error.response?.data,
      headers: error.response?.headers,
      config: {
        url: error.config?.url,
        method: error.config?.method,
        data: error.config?.data
      }
    });
    
    // ✅ NUEVO: Manejo específico del error de folio duplicado
    if (error.message && (error.message.includes('ER_DUP_ENTRY') || error.message.includes('Duplicate entry'))) {

      // Generar un nuevo folio único usando la función auxiliar
      const nuevoFolio = generateUniqueFolio();
      const ventaConNuevoFolio = {
        ...venta,
        folio: nuevoFolio,
        cliente_frecuente: venta.cliente_frecuente || false,
        descuento: venta.descuento !== undefined ? venta.descuento : null,
        total_manual: venta.total_manual !== undefined ? venta.total_manual : null
      };

      try {
        const response = await api.post('/ventas', ventaConNuevoFolio);
        return response.data;
      } catch (secondError: any) {
        console.error('❌ Error en segundo intento:', secondError);
        throw new Error('Error al generar folio único. Intenta nuevamente.');
      }
    }
    
    // Manejar errores específicos del stock
    if (error.response && error.response.data) {
      if (error.response.status === 400) {
        const errorMessage = error.response.data.message || '';
        if (errorMessage.includes('No hay suficiente stock') || 
            errorMessage.includes('stock') || 
            errorMessage.includes('inventario')) {
          throw new Error(`Error de inventario: ${errorMessage}`);
        }
      }
      
      // ✅ AGREGADO: Manejo específico del error 500
      if (error.response.status === 500) {
        const errorMessage = error.response.data.message || error.response.data.error || 'Error interno del servidor';
        
        // ✅ NUEVO: Detectar error de folio duplicado en el mensaje del servidor
        if (errorMessage.includes('Duplicate entry') && errorMessage.includes('folio')) {

          const nuevoFolio = generateUniqueFolio();
          const ventaConNuevoFolio = {
            ...venta,
            folio: nuevoFolio,
            cliente_frecuente: venta.cliente_frecuente || false,
            descuento: venta.descuento !== undefined ? venta.descuento : null,
            total_manual: venta.total_manual !== undefined ? venta.total_manual : null
          };
          
          
          
          try {
            const response = await api.post('/ventas', ventaConNuevoFolio);
            return response.data;
          } catch (secondError: any) {
            console.error('❌ Error en segundo intento (desde 500):', secondError);
            throw new Error('Error al generar folio único. Intenta nuevamente.');
          }
        }
        
        throw new Error(`Error del servidor: ${errorMessage}`);
      }
      
      // Si hay otros mensajes de error específicos del servidor
      if (error.response.data.message) {
        throw new Error(error.response.data.message);
      }
      
      // ✅ AGREGADO: Si hay un error pero no un mensaje específico
      if (typeof error.response.data === 'string') {
        throw new Error(error.response.data);
      }
    }
    
    // Error genérico
    throw new Error('No se pudo crear la venta. Por favor, verifica los datos e intenta nuevamente.');
  }
};

export const updateVenta = async (id: number, venta: VentaCreate): Promise<Venta> => {
  try {
    // Asegurarse de enviar explícitamente los campos adicionales
    const ventaConCamposAdicionales = {
      ...venta,
      cliente_frecuente: venta.cliente_frecuente || false,
      descuento: venta.descuento !== undefined ? venta.descuento : null,
      total_manual: venta.total_manual !== undefined ? venta.total_manual : null,
      // No modificar folio en actualizaciones
      folio: venta.folio || undefined
    };
    
    const response = await api.put(`/ventas/${id}`, ventaConCamposAdicionales);
    return response.data;
  } catch (error: any) {
    console.error(`Error al actualizar venta con ID ${id}:`, error);
    
    // Manejar errores específicos del stock
    if (error.response && error.response.data) {
      if (error.response.status === 400) {
        const errorMessage = error.response.data.message || '';
        if (errorMessage.includes('No hay suficiente stock') || 
            errorMessage.includes('stock') || 
            errorMessage.includes('inventario')) {
          throw new Error(`Error de inventario: ${errorMessage}`);
        }
      }
      
      if (error.response.data.message) {
        throw new Error(error.response.data.message);
      }
    }
    
    throw new Error('No se pudo actualizar la venta. Por favor, verifica los datos e intenta nuevamente.');
  }
};

export const deleteVenta = async (id: number): Promise<void> => {
  try {
    await api.delete(`/ventas/${id}`);
  } catch (error) {
    console.error(`Error al eliminar venta con ID ${id}:`, error);
    throw new Error('No se pudo eliminar la venta.');
  }
};

export const getVentasByCliente = async (clienteId: number): Promise<Venta[]> => {
  try {
    const response = await api.get(`/ventas/cliente/${clienteId}`);
    return response.data;
  } catch (error) {
    console.error(`Error al obtener ventas del cliente ${clienteId}:`, error);
    throw new Error('No se pudieron cargar las ventas del cliente.');
  }
};

export const getVentasBySucursal = async (sucursalId: number): Promise<Venta[]> => {
  try {
    const response = await api.get(`/ventas/sucursal/${sucursalId}`);
    return response.data;
  } catch (error) {
    console.error(`Error al obtener ventas de la sucursal ${sucursalId}:`, error);
    throw new Error('No se pudieron cargar las ventas de la sucursal.');
  }
};

export const getVentasByFecha = async (fechaInicio: string, fechaFin: string): Promise<Venta[]> => {
  try {
    const response = await api.get(`/ventas/fecha/rango?fechaInicio=${fechaInicio}&fechaFin=${fechaFin}`);
    return response.data;
  } catch (error) {
    console.error(`Error al obtener ventas por rango de fechas:`, error);
    throw new Error('No se pudieron cargar las ventas para el rango de fechas solicitado.');
  }
};

export const cancelarVentaSimple = async (id: number): Promise<Venta> => {
  try {
    const response = await api.post(`/ventas/${id}/cancelar-simple`);
    return response.data.data;
  } catch (error: any) {
    console.error(`Error al cancelar venta ${id}:`, error);
    const errorMessage = error.response?.data?.message || 'No se pudo cancelar la venta.';
    throw new Error(errorMessage);
  }
};

export const restaurarVenta = async (id: number, motivoRestauracion: string, usuarioRestaura: string): Promise<Venta> => {
  try {
    const response = await api.post(`/ventas/${id}/restaurar`, {
      motivo_restauracion: motivoRestauracion,
      usuario_restaura: usuarioRestaura
    });
    return response.data.data;
  } catch (error: any) {
    console.error(`Error al restaurar venta ${id}:`, error);
    const errorMessage = error.response?.data?.message || 'No se pudo restaurar la venta.';
    throw new Error(errorMessage);
  }
};