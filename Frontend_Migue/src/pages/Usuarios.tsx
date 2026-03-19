import { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { getSucursales } from '../services/sucursalesService';
import {
  getUsuarios,
  updateUsuario,
  Usuario,
  RolUsuario
} from '../services/usuariosService';
import UsuarioModal from '../components/usuarios/UsuarioModal';
import { showSuccess, showError, showWarning, showConfirm, showInfo } from '../utils/sweetAlert';

export default function Usuarios() {
  const { isAdmin } = useAuth();
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [sucursales, setSucursales] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('active');
  const [selectedUser, setSelectedUser] = useState<Usuario | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadInitialData = async () => {
      try {
        setLoading(true);
        
        setSearchTerm('');
        setStatusFilter('active');
        
        const [usuariosData, sucursalesData] = await Promise.all([
          getUsuarios(),
          getSucursales()
        ]);
        
        // Ordenar usuarios: activos primero, luego inactivos
        const usuariosOrdenados = usuariosData.sort((a, b) => {
          // Si ambos tienen el mismo estado, mantener el orden original
          if (a.activo === b.activo) return 0;
          // Si 'a' está activo y 'b' no, 'a' va primero (retorna -1)
          // Si 'a' no está activo y 'b' sí, 'b' va primero (retorna 1)
          return a.activo ? -1 : 1;
        });
        
        setUsuarios(usuariosOrdenados);
        setSucursales(sucursalesData);
        
        setError(null);
      } catch (err) {
        console.error('Error cargando datos iniciales:', err);
        setError('Error al cargar los datos iniciales. Por favor, recarga la página.');
      } finally {
        setLoading(false);
      }
    };
    
    loadInitialData();
  }, []);

  const handleEdit = async (usuario: Usuario) => {
    try {
      setLoading(true);
      setSelectedUser(usuario);
      setIsModalOpen(true);
    } catch (err: any) {
      console.error('Error al preparar usuario para edición:', err);
      setError(err.message || 'Error al preparar usuario para edición');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: number, activo: boolean) => {
    const accion = activo ? 'desactivar' : 'activar';
    if (await showConfirm(`¿Estás seguro de que quieres ${accion} este usuario?`)) {
      try {
        await updateUsuario(id, {
          activo: !activo,
          nombre: '',
          email: '',
          rol: RolUsuario.ADMIN,
          sucursal: ''
        });

        await showSuccess(`Usuario ${accion}do correctamente, recargando página...`);

        window.location.href = window.location.href.split('?')[0] + '?t=' + new Date().getTime();
      } catch (err) {
        console.error('Error:', err);
        await showError(`Error al ${accion} usuario`);
      }
    }
  };

  const handleModalSuccess = async () => {
    try {
      const usuariosActualizados = await getUsuarios();
      
      // Ordenar usuarios actualizados: activos primero
      const usuariosOrdenados = usuariosActualizados.sort((a, b) => {
        if (a.activo === b.activo) return 0;
        return a.activo ? -1 : 1;
      });
      
      setUsuarios(usuariosOrdenados);
    } catch (err) {
      console.error('Error al recargar usuarios:', err);
      setError('Error al recargar la lista de usuarios');
    }
  };

  const handleModalError = (errorMessage: string) => {
    setError(errorMessage);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setSelectedUser(null);
  };

  // Función para filtrar y mantener el orden (activos primero)
  const filteredUsuarios = usuarios.filter((usuario) => {
    const matchesSearch = 
      usuario.nombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
      usuario.email.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesStatus = 
      statusFilter === 'all' || 
      (statusFilter === 'active' && usuario.activo) || 
      (statusFilter === 'inactive' && !usuario.activo);
    
    return matchesSearch && matchesStatus;
  }).sort((a, b) => {
    // Mantener el orden: activos primero, incluso después del filtrado
    if (a.activo === b.activo) return 0;
    return a.activo ? -1 : 1;
  });

  const getRolColor = (rol: RolUsuario) => {
    switch (rol) {
      case RolUsuario.ADMIN:
        return 'bg-purple-100 text-purple-800';
      case RolUsuario.VENDEDOR:
        return 'bg-blue-100 text-blue-800';
      case RolUsuario.INVENTARIO:
        return 'bg-green-100 text-green-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getRolText = (rol: RolUsuario) => {
    switch (rol) {
      case RolUsuario.ADMIN:
        return 'Administrador';
      case RolUsuario.VENDEDOR:
        return 'Vendedor';
      case RolUsuario.INVENTARIO:
        return 'Inventario';
      default:
        return rol;
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  const renderMobileCards = () => (
    <div className="grid grid-cols-1 gap-4 sm:hidden">
      {filteredUsuarios.map((usuario) => (
        <div key={usuario.id_usuario} className="bg-white dark:bg-dark-elevated rounded-lg shadow dark:shadow-black/30 p-4">
          <div className="flex justify-between items-start mb-2">
            <h3 className="text-lg font-medium text-gray-900 dark:text-dark-text">{usuario.nombre}</h3>
            {usuario.activo ? (
              <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800">
                Activo
              </span>
            ) : (
              <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 text-red-800">
                Inactivo
              </span>
            )}
          </div>
          <p className="text-sm text-gray-600 dark:text-dark-subtle mb-1">{usuario.email}</p>
          <div className="flex items-center justify-between mb-3">
            <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getRolColor(usuario.rol)}`}>
              {getRolText(usuario.rol)}
            </span>
            <span className="text-xs text-gray-500 dark:text-dark-muted">
              {sucursales.find(s => String(s.id_sucursal) === String(usuario.sucursal))?.nombre || usuario.sucursal}
            </span>
          </div>
          <p className="text-xs text-gray-500 dark:text-dark-muted mb-3">
            Creado: {new Date(usuario.fecha_creacion).toLocaleDateString()}
          </p>
          {isAdmin && (
            <div className="flex justify-end space-x-2 mt-3">
              <button
                onClick={() => handleEdit(usuario)}
                className="inline-flex items-center px-3 py-1.5 border border-gray-300 dark:border-dark-border text-xs font-medium rounded-md text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
              >
                Editar
              </button>
              <button
                onClick={() => handleDelete(usuario.id_usuario, usuario.activo)}
                className={`inline-flex items-center px-3 py-1.5 border text-xs font-medium rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-offset-2 ${
                  usuario.activo 
                    ? "border-red-300 text-red-700 hover:bg-red-50 focus:ring-red-500" 
                    : "border-green-300 text-green-700 hover:bg-green-50 focus:ring-green-500"
                }`}
              >
                {usuario.activo ? 'Desactivar' : 'Activar'}
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );

  return (
    <div className="space-y-4 sm:space-y-6 px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-semibold text-gray-900 dark:text-dark-text">Usuarios</h1>
          <p className="mt-1 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
            Gestión de usuarios y asignación de roles
          </p>
        </div>
        <button
          onClick={() => {
            setSelectedUser(null);
            setIsModalOpen(true);
          }}
          className="inline-flex items-center justify-center px-3 py-2 sm:px-4 sm:py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 w-full sm:w-auto"
        >
          <span className="hidden sm:inline">Nuevo Usuario</span>
          <span className="sm:hidden">+ Nuevo</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="block w-full pl-10 pr-3 py-2 border border-gray-300 dark:border-dark-border rounded-md leading-5 bg-white dark:bg-dark-input placeholder-gray-500 dark:placeholder-dark-muted focus:outline-none focus:placeholder-gray-400 focus:ring-1 focus:ring-primary-500 focus:border-primary-500 sm:text-sm dark:text-dark-text"
            placeholder="Buscar por nombre o email..."
          />
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <svg
              className="h-5 w-5 text-gray-400 dark:text-dark-muted"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z"
                clipRule="evenodd"
              />
            </svg>
          </div>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="block w-full sm:w-48 pl-3 pr-10 py-2 text-base border-gray-300 dark:border-dark-border focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm rounded-md bg-white dark:bg-dark-input dark:text-dark-text"
        >
          <option value="all">Todos los estados</option>
          <option value="active">Activos</option>
          <option value="inactive">Inactivos</option>
        </select>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border-l-4 border-red-400 dark:border-red-700 p-3 sm:p-4 rounded-r-md">
          <div className="flex">
            <div className="flex-shrink-0">
              <svg className="h-4 w-4 sm:h-5 sm:w-5 text-red-400 dark:text-red-500" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
            </div>
            <div className="ml-3">
              <p className="text-xs sm:text-sm text-red-700 dark:text-red-400">{error}</p>
            </div>
          </div>
        </div>
      )}

      {renderMobileCards()}

      <div className="hidden sm:block">
        <div className="overflow-x-auto -mx-4 sm:mx-0">
          <div className="inline-block min-w-full align-middle">
            <div className="overflow-hidden shadow ring-1 ring-black ring-opacity-5 sm:rounded-lg">
              <table className="min-w-full divide-y divide-gray-300 dark:divide-dark-border">
                <thead className="bg-gray-50 dark:bg-dark-surface">
                  <tr>
                    <th scope="col" className="py-3 sm:py-3.5 pl-3 sm:pl-4 lg:pl-6 pr-3 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text">
                      Nombre
                    </th>
                    <th scope="col" className="hidden lg:table-cell px-3 py-3 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text">
                      Email
                    </th>
                    <th scope="col" className="px-3 py-3 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text">
                      Rol
                    </th>
                    <th scope="col" className="hidden md:table-cell px-3 py-3 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text">
                      Sucursal
                    </th>
                    <th scope="col" className="px-3 py-3 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text">
                      Estado
                    </th>
                    <th scope="col" className="hidden xl:table-cell px-3 py-3 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text">
                      Fecha de Creación
                    </th>
                    {isAdmin && (
                      <th scope="col" className="relative py-3 sm:py-3.5 pl-3 pr-3 sm:pr-4 lg:pr-6">
                        <span className="sr-only">Acciones</span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-dark-border bg-white dark:bg-dark-elevated">
                  {filteredUsuarios.map((usuario) => (
                    <tr key={usuario.id_usuario} className="hover:bg-gray-50 dark:hover:bg-dark-hover">
                      <td className="whitespace-nowrap py-3 sm:py-4 pl-3 sm:pl-4 lg:pl-6 pr-3 text-xs sm:text-sm font-medium text-gray-900 dark:text-dark-text">
                        {usuario.nombre}
                      </td>
                      <td className="hidden lg:table-cell whitespace-nowrap px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
                        {usuario.email}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
                        <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getRolColor(usuario.rol)}`}>
                          {getRolText(usuario.rol)}
                        </span>
                      </td>
                      <td className="hidden md:table-cell whitespace-nowrap px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
                        {sucursales.find(s => String(s.id_sucursal) === String(usuario.sucursal))?.nombre || usuario.sucursal}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
                        {usuario.activo ? (
                          <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800">
                            Activo
                          </span>
                        ) : (
                          <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 text-red-800">
                            Inactivo
                          </span>
                        )}
                      </td>
                      <td className="hidden xl:table-cell whitespace-nowrap px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
                        {new Date(usuario.fecha_creacion).toLocaleDateString()}
                      </td>
                      {isAdmin && (
                        <td className="relative whitespace-nowrap py-3 sm:py-4 pl-3 pr-3 sm:pr-4 lg:pr-6 text-right text-xs sm:text-sm font-medium">
                          <div className="flex justify-end gap-1 sm:gap-2">
                            <button
                              onClick={() => handleEdit(usuario)}
                              className="inline-flex items-center px-2 sm:px-3 py-1 sm:py-1.5 border border-gray-300 dark:border-dark-border text-xs font-medium rounded-md text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                            >
                              <span className="hidden lg:inline">Editar</span>
                              <span className="lg:hidden">Edit</span>
                            </button>
                            <button
                              onClick={() => handleDelete(usuario.id_usuario, usuario.activo)}
                              className={`inline-flex items-center px-2 sm:px-3 py-1 sm:py-1.5 border text-xs font-medium rounded-md bg-white dark:bg-dark-elevated focus:outline-none focus:ring-2 focus:ring-offset-2 ${
                                usuario.activo
                                  ? "border-red-300 text-red-700 hover:bg-red-50 focus:ring-red-500"
                                  : "border-green-300 text-green-700 hover:bg-green-50 focus:ring-green-500"
                              }`}
                            >
                              <span className="hidden lg:inline">{usuario.activo ? 'Desactivar' : 'Activar'}</span>
                              <span className="lg:hidden">{usuario.activo ? 'Off' : 'On'}</span>
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <UsuarioModal
        isOpen={isModalOpen}
        onClose={closeModal}
        selectedUser={selectedUser}
        sucursales={sucursales}
        usuarios={usuarios}
        onSuccess={handleModalSuccess}
        onError={handleModalError}
      />
    </div>
  );
}