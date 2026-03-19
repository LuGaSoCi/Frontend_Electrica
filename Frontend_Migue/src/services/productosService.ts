import api from '../config/api';

export interface Producto {
  [x: string]: any;
  fecha_actualizacion: any;
  id_producto?: number;
  nombre: string;
  descripcion: string;
  precio_venta: number;
  costo: number;
  id_unidad: number;
  id_categoria: number;
  activo: boolean;
  stock_minimo: number;
  cve_prod_sat: string;
  stock_total?: number;
  numero_factura?: string;
  unidadMedida?: {
    id_unidad: number;
    unidad: string;
  };
  categoria?: {
    id_categoria: number;
    nombre: string;
  };
  inventarios?: Array<{
    id_inventario?: number;
    stock: number;
    id_producto?: number;
    id_sucursal: number;
    sucursal?: {
      id_sucursal: number;
      nombre: string;
    }
  }>;
  sucursal?: {
    id_sucursal: number;
    nombre: string;
  };
}

export interface UnidadMedida {
  id_unidad: number;
  unidad: string;
}

export interface Categoria {
  id_categoria: number;
  nombre: string;
}

export interface ProductoCreate extends Omit<Producto, 'id_producto'> {
  stock_inicial?: number;
  id_sucursal?: number;
}

// Obtener todas las unidades de medida
export const getUnidadesMedida = async (): Promise<UnidadMedida[]> => {
  try {

    const response = await api.get('/unidades-medida');

    return response.data;
  } catch (error) {
    console.error('Error detallado al obtener unidades de medida:', error);
    throw new Error('No se pudieron cargar las unidades de medida. Por favor, verifica la conexión con el servidor.');
  }
};

// Obtener todas las categorías
export const getCategorias = async (): Promise<Categoria[]> => {
  try {
    const response = await api.get('/categorias');
    return response.data;
  } catch (error) {
    console.error('Error al obtener categorías:', error);
    throw error;
  }
};

// Obtener todos los productos
export const getProductos = async (): Promise<Producto[]> => {
  try {
    const response = await api.get('/productos');
    return response.data;
  } catch (error) {
    console.error('Error al obtener productos:', error);
    throw new Error('No se pudieron cargar los productos. Por favor, verifica la conexión con el servidor.');
  }
};

// Obtener un producto por ID
export const getProductoById = async (id: number): Promise<Producto> => {
  try {
    const response = await api.get(`/productos/${id}`);
    return response.data;
  } catch (error) {
    console.error('Error al obtener el producto:', error);
    throw new Error('No se pudo cargar el producto. Por favor, verifica la conexión con el servidor.');
  }
};

// Crear un nuevo producto
export const createProducto = async (producto: ProductoCreate): Promise<Producto> => {
  try {
    // Primero crea el producto
    const response = await api.post('/productos', producto);
    const nuevoProducto = response.data;
    
    // Luego, si hay stock inicial y sucursal, crea el inventario
    if (producto.stock_inicial && producto.stock_inicial > 0 && producto.id_sucursal) {
      try {

        await api.post('/inventario', {
          id_producto: nuevoProducto.id_producto,
          id_sucursal: producto.id_sucursal,
          stock: producto.stock_inicial
        });
        
        // Obtén el producto actualizado con su inventario
        const productoActualizado = await getProductoById(nuevoProducto.id_producto);
        return productoActualizado;
      } catch (inventarioError) {
        console.error('Error al crear el inventario:', inventarioError);
        // Devolvemos el producto creado aunque falle el inventario
        return nuevoProducto;
      }
    }
    
    return nuevoProducto;
  } catch (error) {
    console.error('Error al crear el producto:', error);
    throw new Error('No se pudo crear el producto. Por favor, verifica los datos e intenta nuevamente.');
  }
};

// Actualizar un producto existente
export const updateProducto = async (id: number, producto: Partial<Producto> & { stock_inicial?: number; id_sucursal?: number }): Promise<Producto> => {
  try {
    // Primero actualiza el producto
    const response = await api.put(`/productos/${id}`, producto);
    const productoActualizado = response.data;
    
    // Luego, si hay stock inicial y sucursal, actualiza o crea el inventario
    if (producto.stock_inicial && producto.stock_inicial > 0 && producto.id_sucursal) {
      try {

        // Intentamos actualizar el stock usando el endpoint de updateStock
        await updateStock(id, producto.stock_inicial, producto.id_sucursal);
        
        // Obtén el producto actualizado con su inventario
        const productoConInventario = await getProductoById(id);
        return productoConInventario;
      } catch (inventarioError) {
        console.error('Error al actualizar el inventario:', inventarioError);
        // Devolvemos el producto actualizado aunque falle el inventario
        return productoActualizado;
      }
    }
    
    return productoActualizado;
  } catch (error) {
    console.error('Error al actualizar el producto:', error);
    throw new Error('No se pudo actualizar el producto. Por favor, verifica los datos e intenta nuevamente.');
  }
};

// DESACTIVAR un producto (cambiar activo a false)
export const deleteProducto = async (id: number): Promise<void> => {
  try {

    await updateProducto(id, { activo: false });

  } catch (error: any) {
    console.error('Error al desactivar el producto:', error);
    
    // Manejo específico de errores del servidor
    if (error.response) {
      const serverError = error.response.data?.message || 'Error desconocido del servidor';
      
      if (error.response.status === 500) {
        throw new Error(`Error interno del servidor: ${serverError}. Por favor, contacte al administrador.`);
      } else if (error.response.status === 404) {
        throw new Error('El producto no existe o ya fue desactivado.');
      } else if (error.response.status === 400) {
        throw new Error(`No se puede desactivar el producto: ${serverError}`);
      }
    }
    
    // Error por defecto
    throw new Error('No se pudo desactivar el producto. Por favor, intenta nuevamente.');
  }
};

// REACTIVAR un producto (cambiar activo a true y reiniciar inventario a 0)
export const reactivarProducto = async (id: number): Promise<Producto> => {
  try {
    // Actualizar el producto para reactivarlo
    const response = await updateProducto(id, { activo: true });
    return response;
  } catch (error: any) {
    console.error('Error al reactivar el producto:', error);

    // Manejo específico de errores del servidor
    if (error.response) {
      const serverError = error.response.data?.message || 'Error desconocido del servidor';

      if (error.response.status === 500) {
        throw new Error(`Error interno del servidor: ${serverError}. Por favor, contacte al administrador.`);
      } else if (error.response.status === 404) {
        throw new Error('El producto no existe.');
      } else if (error.response.status === 400) {
        throw new Error(`No se puede reactivar el producto: ${serverError}`);
      }
    }

    // Error por defecto
    throw new Error('No se pudo reactivar el producto. Por favor, intenta nuevamente.');
  }
};

// ELIMINAR DEFINITIVAMENTE un producto de la base de datos
export const deleteProductoPermanente = async (id: number): Promise<void> => {
  try {

    await api.delete(`/productos/${id}`);

  } catch (error: any) {
    console.error('Error al eliminar definitivamente el producto:', error);

    // Manejo específico de errores del servidor
    if (error.response) {
      const serverError = error.response.data?.message || 'Error desconocido del servidor';

      if (error.response.status === 500) {
        throw new Error(`Error interno del servidor: ${serverError}. Por favor, contacte al administrador.`);
      } else if (error.response.status === 404) {
        throw new Error('El producto no existe o ya fue eliminado.');
      } else if (error.response.status === 400) {
        throw new Error(`No se puede eliminar el producto: ${serverError}`);
      } else if (error.response.status === 409) {
        throw new Error('No se puede eliminar el producto porque tiene inventarios o movimientos asociados.');
      }
    }

    // Error por defecto
    throw new Error('No se pudo eliminar el producto definitivamente. Por favor, intenta nuevamente.');
  }
};

// Actualizar el stock de un producto
export const updateStock = async (id: number, stock: number, id_sucursal: number): Promise<Producto> => {
  try {

    const response = await api.patch(`/productos/${id}/stock`, { stock, id_sucursal });

    return response.data;
  } catch (error) {
    console.error('Error al actualizar el stock:', error);
    throw new Error('No se pudo actualizar el stock. Por favor, intenta nuevamente.');
  }
};

// Crear nueva unidad de medida
export const createUnidadMedida = async (unidad: { unidad: string }): Promise<UnidadMedida> => {
  try {
    const response = await api.post('/unidades-medida', unidad);
    return response.data;
  } catch (error) {
    console.error('Error al crear unidad de medida:', error);
    throw new Error('No se pudo crear la unidad de medida. Por favor, verifica los datos e intenta nuevamente.');
  }
};

// Crear nueva categoría
export const createCategoria = async (categoria: { nombre_categoria: string }): Promise<Categoria> => {
  try {
    const response = await api.post('/categorias', categoria);
    return response.data;
  } catch (error) {
    console.error('Error al crear categoría:', error);
    throw new Error('No se pudo crear la categoría. Por favor, verifica los datos e intenta nuevamente.');
  }
};

// Obtener existencias de un producto en TODAS las sucursales
export const getExistenciasProducto = async (id: number): Promise<Array<{
  id_inventario: number;
  stock: number;
  id_producto: number;
  id_sucursal: number;
  sucursal: {
    id_sucursal: number;
    nombre: string;
  }
}>> => {
  try {
    const response = await api.get(`/productos/${id}/existencias`);
    return response.data;
  } catch (error) {
    console.error('Error al obtener existencias:', error);
    throw new Error('No se pudieron cargar las existencias del producto.');
  }
};

// Importar productos desde Excel
export const importProductosFromExcel = async (file: File): Promise<any> => {
  try {
    const formData = new FormData();
    formData.append('file', file);

    const response = await api.post('/productos/import', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    return response.data;
  } catch (error: any) {
    console.error('Error al importar productos:', error);

    if (error.response?.data?.message) {
      throw new Error(error.response.data.message);
    }

    throw new Error('No se pudo importar el archivo Excel. Por favor, verifica el formato del archivo.');
  }
};