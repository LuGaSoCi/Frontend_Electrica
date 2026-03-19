import api from '../config/api';

export interface TipoPago {
  id_tipo_pago: number;
  tipo: string;
}

export const tiposPagoService = {
  // Obtener todos los tipos de pago
  async getTiposPago(): Promise<TipoPago[]> {
    try {
      const response = await api.get('/tipos-pago');
      return response.data;
    } catch (error: any) {
      console.error('Error al obtener tipos de pago:', error);

      if (error.response) {
        throw new Error(`Error del servidor: ${error.response.data?.message || 'No se pudieron cargar los tipos de pago'}`);
      } else if (error.request) {
        throw new Error('No se pudo conectar con el servidor. Verifique su conexión a internet.');
      } else {
        throw new Error('Error al obtener los tipos de pago. Por favor, intente nuevamente.');
      }
    }
  },

  // Obtener tipo de pago por ID
  async getTipoPagoById(id: number): Promise<TipoPago> {
    try {
      const response = await api.get(`/tipos-pago/${id}`);
      return response.data;
    } catch (error: any) {
      console.error(`Error al obtener tipo de pago con ID ${id}:`, error);

      if (error.response) {
        if (error.response.status === 404) {
          throw new Error('Tipo de pago no encontrado');
        } else {
          throw new Error(`Error del servidor: ${error.response.data?.message || 'No se pudo obtener el tipo de pago'}`);
        }
      } else if (error.request) {
        throw new Error('No se pudo conectar con el servidor. Verifique su conexión a internet.');
      } else {
        throw new Error('Error al obtener el tipo de pago. Por favor, intente nuevamente.');
      }
    }
  }
};

// Exportar funciones individuales para compatibilidad
export const getTiposPago = tiposPagoService.getTiposPago;
export const getTipoPagoById = tiposPagoService.getTipoPagoById;
