import api from '../config/api';

export interface ClaveSat {
  id_clave_sat: number;
  clave: string;
  descripcion: string;
  activo: boolean;
  created_at?: Date;
  updated_at?: Date;
}

// Obtener todas las claves SAT activas
export const getClavesSat = async (): Promise<ClaveSat[]> => {
  try {
    const response = await api.get('/claves-sat');
    return response.data;
  } catch (error) {
    console.error('Error al obtener claves SAT:', error);
    throw new Error('No se pudieron cargar las claves SAT');
  }
};

// Obtener una clave SAT por ID
export const getClaveSatById = async (id: number): Promise<ClaveSat> => {
  try {
    const response = await api.get(`/claves-sat/${id}`);
    return response.data;
  } catch (error) {
    console.error('Error al obtener clave SAT:', error);
    throw error;
  }
};

// Crear una nueva clave SAT
export const createClaveSat = async (data: Omit<ClaveSat, 'id_clave_sat' | 'activo' | 'created_at' | 'updated_at'>): Promise<ClaveSat> => {
  try {
    const response = await api.post('/claves-sat', data);
    return response.data;
  } catch (error) {
    console.error('Error al crear clave SAT:', error);
    throw error;
  }
};

// Actualizar una clave SAT
export const updateClaveSat = async (id: number, data: Partial<ClaveSat>): Promise<ClaveSat> => {
  try {
    const response = await api.put(`/claves-sat/${id}`, data);
    return response.data;
  } catch (error) {
    console.error('Error al actualizar clave SAT:', error);
    throw error;
  }
};

// Eliminar (desactivar) una clave SAT
export const deleteClaveSat = async (id: number): Promise<void> => {
  try {
    await api.delete(`/claves-sat/${id}`);
  } catch (error) {
    console.error('Error al eliminar clave SAT:', error);
    throw error;
  }
};
