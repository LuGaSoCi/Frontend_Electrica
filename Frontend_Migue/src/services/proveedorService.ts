import api from '../config/api';

// Interfaces
export interface Proveedor {
  id_proveedor: number;
  nombre: string;
  contacto?: string;
  email?: string;
  telefono?: string;
  direccion?: string;
  observaciones?: string;
  activo: boolean;
  fechaCreacion?: string;
  fechaActualizacion?: string;
}

// Obtener todos los proveedores activos
export const getProveedores = async (): Promise<Proveedor[]> => {
  try {

    const response = await api.get('/proveedores');

    return response.data;
  } catch (error: any) {
    console.error('Error al obtener proveedores:', error);

    if (error.response) {
      if (error.response.status === 401) {
        throw new Error('No autorizado. Por favor, inicie sesión nuevamente.');
      } else if (error.response.status === 403) {
        throw new Error('No tiene permisos para acceder a los proveedores.');
      } else {
        throw new Error(`Error del servidor: ${error.response.data?.message || 'No se pudieron cargar los proveedores'}`);
      }
    } else if (error.request) {
      throw new Error('No se pudo conectar con el servidor. Verifique su conexión a internet.');
    } else {
      throw new Error('Error al obtener los proveedores. Por favor, intente nuevamente.');
    }
  }
};

// Obtener un proveedor por ID
export const getProveedor = async (id: number): Promise<Proveedor> => {
  try {

    const response = await api.get(`/proveedores/${id}`);
    return response.data;
  } catch (error: any) {
    console.error(`Error al obtener proveedor con ID ${id}:`, error);

    if (error.response) {
      if (error.response.status === 404) {
        throw new Error('Proveedor no encontrado.');
      } else {
        throw new Error(`Error del servidor: ${error.response.data?.message || 'No se pudo obtener el proveedor'}`);
      }
    } else if (error.request) {
      throw new Error('No se pudo conectar con el servidor. Verifique su conexión a internet.');
    } else {
      throw new Error('Error al obtener el proveedor. Por favor, intente nuevamente.');
    }
  }
};
