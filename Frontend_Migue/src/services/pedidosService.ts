import api from '../config/api';

export interface Pedido {
  id_pedido: number;
  fecha: string;
  cliente: string;
  productos: {
    id_producto: number;
    nombre: string;
    cantidad: number;
    precio: number;
  }[];
  total: number;
  estado: 'pendiente' | 'en_transito' | 'entregado' | 'cancelado';
  numero_seguimiento?: string;
}

// Obtener todos los pedidos
export const getPedidos = async (): Promise<Pedido[]> => {
  try {

    

    const response = await api.get('/pedidos');

    return response.data;
  } catch (error: any) {
    console.error('Error detallado al obtener pedidos:', {
      message: error.message,
      response: error.response?.data,
      status: error.response?.status,
      headers: error.response?.headers,
      config: error.config
    });

    if (error.response) {
      // El servidor respondió con un código de error
      if (error.response.status === 401) {
        throw new Error('No autorizado. Por favor, inicie sesión nuevamente.');
      } else if (error.response.status === 403) {
        throw new Error('No tiene permisos para acceder a los pedidos.');
      } else if (error.response.status === 404) {
        throw new Error('No se encontró el recurso de pedidos.');
      } else if (error.response.status === 500) {
        throw new Error('Error interno del servidor. Por favor, contacte al administrador.');
      } else {
        throw new Error(`Error del servidor: ${error.response.data?.message || 'No se pudieron cargar los pedidos'}`);
      }
    } else if (error.request) {
      // La petición fue hecha pero no se recibió respuesta
      throw new Error('No se pudo conectar con el servidor. Verifique su conexión a internet.');
    } else {
      // Error al configurar la petición
      throw new Error('Error al configurar la petición. Por favor, intente nuevamente.');
    }
  }
};

// Crear un nuevo pedido
export const createPedido = async (pedido: Omit<Pedido, 'id_pedido'>): Promise<Pedido> => {
  try {

    const response = await api.post('/pedidos', pedido);

    return response.data;
  } catch (error: any) {
    console.error('Error detallado al crear pedido:', error);
    if (error.response) {
      throw new Error(`Error del servidor: ${error.response.data.message || 'No se pudo crear el pedido'}`);
    } else if (error.request) {
      throw new Error('No se pudo conectar con el servidor. Verifique su conexión a internet.');
    } else {
      throw new Error('Error al crear el pedido. Por favor, intente nuevamente.');
    }
  }
};

// Actualizar un pedido existente
export const updatePedido = async (id: number, pedido: Partial<Pedido>): Promise<Pedido> => {
  try {

    const response = await api.put(`/pedidos/${id}`, pedido);

    return response.data;
  } catch (error: any) {
    console.error('Error detallado al actualizar pedido:', error);
    if (error.response) {
      throw new Error(`Error del servidor: ${error.response.data.message || 'No se pudo actualizar el pedido'}`);
    } else if (error.request) {
      throw new Error('No se pudo conectar con el servidor. Verifique su conexión a internet.');
    } else {
      throw new Error('Error al actualizar el pedido. Por favor, intente nuevamente.');
    }
  }
};

// Eliminar un pedido
export const deletePedido = async (id: number): Promise<void> => {
  try {

    await api.delete(`/pedidos/${id}`);

  } catch (error: any) {
    console.error('Error detallado al eliminar pedido:', error);
    if (error.response) {
      throw new Error(`Error del servidor: ${error.response.data.message || 'No se pudo eliminar el pedido'}`);
    } else if (error.request) {
      throw new Error('No se pudo conectar con el servidor. Verifique su conexión a internet.');
    } else {
      throw new Error('Error al eliminar el pedido. Por favor, intente nuevamente.');
    }
  }
}; 