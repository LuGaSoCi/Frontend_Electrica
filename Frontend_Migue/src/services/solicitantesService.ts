import api from '../config/api';

export interface Solicitante {
  id_solicitante: number;
  nombre: string;
  activo: boolean;
  fechaCreacion: string;
  fechaActualizacion: string;
}

export interface NuevoSolicitante {
  nombre: string;
}

// Obtener todos los solicitantes
export const getSolicitantes = async (): Promise<Solicitante[]> => {
  try {

    
    
    const response = await api.get('/solicitantes');
    
    return response.data;
  } catch (error: any) {
    console.error('Error detallado al obtener solicitantes:', {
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
        throw new Error('No tiene permisos para acceder a los solicitantes.');
      } else if (error.response.status === 404) {
        throw new Error('No se encontró el recurso de solicitantes.');
      } else {
        throw new Error(`Error del servidor: ${error.response.data?.message || 'No se pudieron cargar los solicitantes'}`);
      }
    } else if (error.request) {
      throw new Error('No se pudo conectar con el servidor. Verifique su conexión a internet.');
    } else {
      throw new Error('Error al configurar la petición. Por favor, intente nuevamente.');
    }
  }
};

// Obtener un solicitante por ID
export const getSolicitante = async (id: number): Promise<Solicitante> => {
  try {

    const response = await api.get(`/solicitantes/${id}`);

    return response.data;
  } catch (error: any) {
    console.error(`Error detallado al obtener solicitante con ID ${id}:`, error);
    
    if (error.response) {
      if (error.response.status === 404) {
        throw new Error('Solicitante no encontrado.');
      } else {
        throw new Error(`Error del servidor: ${error.response.data?.message || 'No se pudo obtener el solicitante'}`);
      }
    } else if (error.request) {
      throw new Error('No se pudo conectar con el servidor. Verifique su conexión a internet.');
    } else {
      throw new Error('Error al obtener el solicitante. Por favor, intente nuevamente.');
    }
  }
};

// Crear un nuevo solicitante
export const createSolicitante = async (solicitante: NuevoSolicitante): Promise<Solicitante> => {
  try {

    const response = await api.post('/solicitantes', solicitante);

    return response.data.solicitante;
  } catch (error: any) {
    console.error('Error detallado al crear solicitante:', error);
    
    if (error.response) {
      if (error.response.status === 400 && error.response.data.message.includes('Ya existe')) {
        throw new Error('Ya existe un solicitante con este nombre.');
      } else {
        throw new Error(`Error del servidor: ${error.response.data?.message || 'No se pudo crear el solicitante'}`);
      }
    } else if (error.request) {
      throw new Error('No se pudo conectar con el servidor. Verifique su conexión a internet.');
    } else {
      throw new Error('Error al crear el solicitante. Por favor, intente nuevamente.');
    }
  }
};

// Actualizar un solicitante
export const updateSolicitante = async (id: number, solicitante: Partial<Solicitante>): Promise<Solicitante> => {
  try {

    const response = await api.put(`/solicitantes/${id}`, solicitante);

    return response.data.solicitante;
  } catch (error: any) {
    console.error(`Error detallado al actualizar solicitante ${id}:`, error);
    
    if (error.response) {
      if (error.response.status === 404) {
        throw new Error('Solicitante no encontrado.');
      } else if (error.response.status === 400 && error.response.data.message.includes('Ya existe')) {
        throw new Error('Ya existe un solicitante con este nombre.');
      } else {
        throw new Error(`Error del servidor: ${error.response.data?.message || 'No se pudo actualizar el solicitante'}`);
      }
    } else if (error.request) {
      throw new Error('No se pudo conectar con el servidor. Verifique su conexión a internet.');
    } else {
      throw new Error('Error al actualizar el solicitante. Por favor, intente nuevamente.');
    }
  }
};

// Eliminar un solicitante
export const deleteSolicitante = async (id: number): Promise<void> => {
  try {

    await api.delete(`/solicitantes/${id}`);

  } catch (error: any) {
    console.error(`Error detallado al eliminar solicitante ${id}:`, error);
    
    if (error.response) {
      if (error.response.status === 404) {
        throw new Error('Solicitante no encontrado.');
      } else {
        throw new Error(`Error del servidor: ${error.response.data?.message || 'No se pudo eliminar el solicitante'}`);
      }
    } else if (error.request) {
      throw new Error('No se pudo conectar con el servidor. Verifique su conexión a internet.');
    } else {
      throw new Error('Error al eliminar el solicitante. Por favor, intente nuevamente.');
    }
  }
};