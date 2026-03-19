import api from '../config/api';

export interface Cliente {
  id_cliente: number;
  nombre: string;
  apellidos: string;
  email: string;
  rfc?: string;
  telefono?: string;
  activo: boolean;
}

/**
 * Buscar clientes por término de búsqueda
 * @param termino Término de búsqueda (nombre, apellidos, email o RFC)
 * @param limit Límite de resultados (default: 20)
 * @returns Array de clientes que coinciden con la búsqueda
 */
export const buscarClientes = async (termino: string, limit: number = 20): Promise<Cliente[]> => {
  try {
    if (!termino || termino.trim().length === 0) {
      return [];
    }

    const response = await api.get('/clientes/buscar', {
      params: { q: termino.trim(), limit }
    });
    
    return response.data;
  } catch (error: any) {
    console.error('Error al buscar clientes:', error);
    if (error.response?.status === 401) {
      throw new Error('No autorizado. Por favor, inicie sesión nuevamente.');
    }
    throw new Error(error.response?.data?.message || 'Error al buscar clientes');
  }
};
