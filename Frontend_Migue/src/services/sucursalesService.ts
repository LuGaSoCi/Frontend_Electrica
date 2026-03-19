import api from '../config/api';

export interface Sucursal {
  id_sucursal: number;
  nombre: string;
  direccion: string;
  telefono: string;
  encargado: string; 
  activo: boolean;
}

export interface NuevaSucursal {
  nombre: string;
  direccion: string;
  telefono: string;
  responsable: string;
}

// Obtener todas las sucursales
export const getSucursales = async (): Promise<Sucursal[]> => {
  try {
    
    
    const response = await api.get('/sucursales');
    
    return response.data;
  } catch (error: any) {
    console.error('Error detallado al obtener sucursales:', {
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
        throw new Error('No tiene permisos para acceder a las sucursales.');
      } else if (error.response.status === 404) {
        throw new Error('No se encontró el recurso de sucursales.');
      } else {
        throw new Error(`Error del servidor: ${error.response.data?.message || 'No se pudieron cargar las sucursales'}`);
      }
    } else if (error.request) {
      throw new Error('No se pudo conectar con el servidor. Verifique su conexión a internet.');
    } else {
      throw new Error('Error al configurar la petición. Por favor, intente nuevamente.');
    }
  }
};

// Obtener una sucursal por ID
export const getSucursal = async (id: number): Promise<Sucursal> => {
  try {

    const response = await api.get(`/sucursales/${id}`);
    
    return response.data;
  } catch (error: any) {
    console.error(`Error detallado al obtener sucursal con ID ${id}:`, error);
    
    if (error.response) {
      if (error.response.status === 404) {
        throw new Error('Sucursal no encontrada.');
      } else {
        throw new Error(`Error del servidor: ${error.response.data?.message || 'No se pudo obtener la sucursal'}`);
      }
    } else if (error.request) {
      throw new Error('No se pudo conectar con el servidor. Verifique su conexión a internet.');
    } else {
      throw new Error('Error al obtener la sucursal. Por favor, intente nuevamente.');
    }
  }
};

// Crear una nueva sucursal
export const createSucursal = async (sucursal: NuevaSucursal): Promise<Sucursal> => {
  try {

    const response = await api.post('/sucursales', sucursal);

    return response.data;
  } catch (error: any) {
    console.error('Error detallado al crear sucursal:', error);
    
    if (error.response) {
      throw new Error(`Error del servidor: ${error.response.data?.message || 'No se pudo crear la sucursal'}`);
    } else if (error.request) {
      throw new Error('No se pudo conectar con el servidor. Verifique su conexión a internet.');
    } else {
      throw new Error('Error al crear la sucursal. Por favor, intente nuevamente.');
    }
  }
};

// Actualizar una sucursal
export const updateSucursal = async (id: number, sucursal: Partial<Sucursal>): Promise<Sucursal> => {
  try {

    const response = await api.put(`/sucursales/${id}`, sucursal);

    return response.data;
  } catch (error: any) {
    console.error(`Error detallado al actualizar sucursal ${id}:`, error);
    
    if (error.response) {
      if (error.response.status === 404) {
        throw new Error('Sucursal no encontrada.');
      } else {
        throw new Error(`Error del servidor: ${error.response.data?.message || 'No se pudo actualizar la sucursal'}`);
      }
    } else if (error.request) {
      throw new Error('No se pudo conectar con el servidor. Verifique su conexión a internet.');
    } else {
      throw new Error('Error al actualizar la sucursal. Por favor, intente nuevamente.');
    }
  }
};

// Eliminar una sucursal
export const deleteSucursal = async (id: number): Promise<void> => {
  try {

    await api.delete(`/sucursales/${id}`);

  } catch (error: any) {
    console.error(`Error detallado al eliminar sucursal ${id}:`, error);
    
    if (error.response) {
      if (error.response.status === 404) {
        throw new Error('Sucursal no encontrada.');
      } else {
        throw new Error(`Error del servidor: ${error.response.data?.message || 'No se pudo eliminar la sucursal'}`);
      }
    } else if (error.request) {
      throw new Error('No se pudo conectar con el servidor. Verifique su conexión a internet.');
    } else {
      throw new Error('Error al eliminar la sucursal. Por favor, intente nuevamente.');
    }
  }
};