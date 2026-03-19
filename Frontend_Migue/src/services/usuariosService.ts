import api from '../config/api'

// Definición de tipos
export enum RolUsuario {
  ADMIN = 'admin',
  VENDEDOR = 'vendedor'
}

export interface Usuario {
  id_usuario: number;
  nombre: string;
  email: string;
  password?: string;
  rol: RolUsuario;
  sucursal: string;
  activo: boolean;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

export interface UsuarioFormData {
  nombre: string;
  email: string;
  password?: string;
  confirmarPassword?: string;
  rol: RolUsuario;
  sucursal: string;
  activo: boolean;
}

type AxiosErrorLike = {
  response?: { data?: any }
  message?: string
}

const request = async <T>(fn: () => Promise<{ data: T }>): Promise<T> => {
  try {
    const res = await fn()
    return res.data
  } catch (err: any) {
    const e = err as AxiosErrorLike
    const msg =
      e?.response?.data?.message ||
      e?.response?.data?.error ||
      e?.message ||
      'Error de conexión'
    throw new Error(msg)
  }
}

// NUEVA FUNCIÓN: Verificar si existe un usuario con un nombre específico
export const getUsuariosByNombre = async (nombre: string): Promise<Usuario[]> => {
  try {

    const response = await request(() => api.get<any>(`/usuarios/by-nombre/${nombre}`))
    // El backend devuelve un objeto con { existe: boolean, usuario: Usuario | null }
    return response.existe ? [response.usuario] : [];
  } catch (error) {
    console.error(`Error al verificar si existe usuario con nombre "${nombre}":`, error);
    throw error;
  }
};

// Función para obtener todos los usuarios
export const getUsuarios = async (): Promise<Usuario[]> => {
  try {

    return await request(() => api.get<Usuario[]>('/usuarios'))
  } catch (error) {
    console.error('Error al obtener usuarios:', error);
    throw error;
  }
};

// Función para obtener un usuario por ID
export const getUsuarioById = async (id: number): Promise<Usuario> => {
  try {

    return await request(() => api.get<Usuario>(`/usuarios/${id}`))
  } catch (error) {
    console.error(`Error al obtener usuario con ID ${id}:`, error);
    throw error;
  }
};

// Función para crear un nuevo usuario
export const createUsuario = async (userData: UsuarioFormData): Promise<Usuario> => {
  try {
    // Eliminar el campo confirmarPassword antes de enviar
    const { confirmarPassword, ...dataToSend } = userData;

    // Usar el endpoint /register para crear un nuevo usuario
    // Según el router que tiene router.post('/register', register);
    return await request(() => api.post<Usuario>('/usuarios/register', dataToSend))
  } catch (error) {
    console.error('Error al crear usuario:', error);
    throw error;
  }
};

// Función para actualizar un usuario existente
export const updateUsuario = async (id: number, userData: UsuarioFormData): Promise<Usuario> => {
  try {
    // Eliminar el campo confirmarPassword antes de enviar
    const { confirmarPassword, ...dataToSend } = userData;
    
    // Si la contraseña está vacía, eliminarla para no actualizar ese campo
    if (!dataToSend.password) {
      delete dataToSend.password;
    }

    return await request(() => api.put<Usuario>(`/usuarios/${id}`, dataToSend))
  } catch (error) {
    console.error(`Error al actualizar usuario con ID ${id}:`, error);
    throw error;
  }
};

// Función corregida para eliminar un usuario
export const deleteUsuario = async (id: number): Promise<void> => {
  try {
    await request(() => api.delete(`/usuarios/${id}`))
  } catch (error) {
    console.error(`Error al eliminar usuario con ID ${id}:`, error);
    throw error;
  }
};

// Función para actualizar el estado de un usuario (activar/desactivar)
export const updateEstadoUsuario = async (id: number, activo: boolean): Promise<Usuario> => {
  try {

    return await request(() => api.patch<Usuario>(`/usuarios/${id}/estado`, { activo }))
  } catch (error) {
    console.error(`Error al actualizar estado del usuario con ID ${id}:`, error);
    throw error;
  }
};