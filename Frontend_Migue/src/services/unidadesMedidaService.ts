import api from '../config/api';

export interface UnidadMedida {
  id_unidad: number;
  unidad: string;
}

// Obtener todas las unidades de medida
export const getUnidadesMedida = async (): Promise<UnidadMedida[]> => {
  try {

    
    
    const response = await api.get('/unidades-medida');
    
    return response.data;
  } catch (error: any) {
    console.error('Error detallado al obtener unidades de medida:', {
      message: error.message,
      response: error.response?.data,
      status: error.response?.status,
      headers: error.response?.headers,
      config: error.config
    });
    
    if (error.response) {
      if (error.response.status === 401) {
        throw new Error('No autorizado. Por favor, inicie sesión nuevamente.');
      } else if (error.response.status === 403) {
        throw new Error('No tiene permisos para acceder a las unidades de medida.');
      } else if (error.response.status === 404) {
        throw new Error('No se encontró el recurso de unidades de medida.');
      } else {
        throw new Error(`Error del servidor: ${error.response.data?.message || 'No se pudieron cargar las unidades de medida'}`);
      }
    } else if (error.request) {
      throw new Error('No se pudo conectar con el servidor. Verifique su conexión a internet.');
    } else {
      throw new Error('Error al configurar la petición. Por favor, intente nuevamente.');
    }
  }
};

// Obtener una unidad de medida por ID
export const getUnidadMedida = async (id: number): Promise<UnidadMedida> => {
  try {

    const response = await api.get(`/unidades-medida/${id}`);

    return response.data;
  } catch (error: any) {
    console.error(`Error detallado al obtener unidad de medida con ID ${id}:`, error);
    
    if (error.response) {
      if (error.response.status === 404) {
        throw new Error('Unidad de medida no encontrada.');
      } else {
        throw new Error(`Error del servidor: ${error.response.data?.message || 'No se pudo obtener la unidad de medida'}`);
      }
    } else if (error.request) {
      throw new Error('No se pudo conectar con el servidor. Verifique su conexión a internet.');
    } else {
      throw new Error('Error al obtener la unidad de medida. Por favor, intente nuevamente.');
    }
  }
};