import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import {
  createUsuario,
  updateUsuario,
  Usuario,
  UsuarioFormData,
  RolUsuario
} from '../../services/usuariosService';
import { showSuccess } from '../../utils/sweetAlert';

const schema = yup.object().shape({
  nombre: yup.string().required('El nombre es requerido'),
  email: yup.string().email('Email inválido').required('El email es requerido'),
  password: yup.string()
    .when('$isEdit', { 
      is: true,
      then: schema => schema.nullable().notRequired(),
      otherwise: schema => schema.required('La contraseña es requerida').min(6, 'La contraseña debe tener al menos 6 caracteres')
    }),
  confirmarPassword: yup.string()
    .when('password', {
      is: (password: string | any[]) => password && password.length > 0,
      then: schema => schema
        .required('Debe confirmar la contraseña')
        .oneOf([yup.ref('password')], 'Las contraseñas no coinciden'),
      otherwise: schema => schema.nullable().notRequired()
    }),
  rol: yup.string().required('El rol es requerido'),
  sucursal: yup.string().required('La sucursal es requerida'),
  activo: yup.boolean().required(),
});

interface UsuarioModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedUser: Usuario | null;
  sucursales: any[];
  usuarios: Usuario[];
  onSuccess: () => void;
  onError: (error: string) => void;
}

export default function UsuarioModal({
  isOpen,
  onClose,
  selectedUser,
  sucursales,
  usuarios,
  onSuccess,
  onError
}: UsuarioModalProps) {
  const [loading, setLoading] = useState<boolean>(false);
  const [nombreError, setNombreError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<UsuarioFormData>({
    resolver: yupResolver(schema),
    context: { isEdit: !!selectedUser },
    defaultValues: {
      nombre: '',
      email: '',
      password: '',
      confirmarPassword: '',
      rol: RolUsuario.VENDEDOR,
      sucursal: '',
      activo: true,
    }
  });

  const nombreValue = watch('nombre');

  const checkNombreExists = (nombre: string, usuarioId: number | null = null) => {
    return usuarios.some(u => 
      u.nombre.toLowerCase() === nombre.toLowerCase() && 
      (usuarioId === null || u.id_usuario !== usuarioId)
    );
  };

  useEffect(() => {
    if (nombreValue && isOpen) {
      const usuarioId = selectedUser ? selectedUser.id_usuario : null;
      if (checkNombreExists(nombreValue, usuarioId)) {
        setNombreError('Este nombre de usuario ya está en uso');
      } else {
        setNombreError(null);
      }
    }
  }, [nombreValue, usuarios, selectedUser, isOpen]);

  useEffect(() => {
    if (isOpen && !selectedUser) {
      reset({
        nombre: '',
        email: '',
        password: '',
        confirmarPassword: '',
        rol: RolUsuario.VENDEDOR,
        sucursal: sucursales.length > 0 ? sucursales[0].id_sucursal : '',
        activo: true,
      });
    } else if (isOpen && selectedUser) {
      const formData = {
        nombre: selectedUser.nombre,
        email: selectedUser.email,
        password: '',
        confirmarPassword: '',
        rol: selectedUser.rol,
        sucursal: selectedUser.sucursal,
        activo: selectedUser.activo,
      };
      
      reset(formData, {
        context: { isEdit: true }
      });
    }
  }, [isOpen, selectedUser, reset, sucursales]);

  const onSubmit = async (data: UsuarioFormData) => {
    try {
      const usuarioId = selectedUser ? selectedUser.id_usuario : null;
      if (checkNombreExists(data.nombre, usuarioId)) {
        onError('El nombre de usuario ya está en uso. Por favor, elija otro nombre.');
        return;
      }
      
      setLoading(true);
      
      const dataToSend = { ...data };
      
      if (selectedUser && (!dataToSend.password || dataToSend.password.trim() === '')) {
        delete dataToSend.password;
      }
      
      delete dataToSend.confirmarPassword;

      let response;
      if (selectedUser) {
        response = await updateUsuario(selectedUser.id_usuario, dataToSend);
      } else {
        response = await createUsuario(dataToSend);
      }
      
      handleClose();
      await showSuccess(selectedUser ? 'Usuario actualizado correctamente' : 'Usuario creado correctamente');
      onSuccess();
      
    } catch (err: any) {
      console.error('Error al guardar usuario:', err);
      if (err.response && err.response.data && err.response.data.message) {
        onError(err.response.data.message);
      } else {
        onError(
          err.message || 
          'Error al guardar el usuario. Por favor, verifica los datos e intenta nuevamente.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setNombreError(null);
    reset();
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed z-40 inset-0 overflow-y-auto">
      <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
        <div className="fixed inset-0 transition-opacity p-4" aria-hidden="true">
          <div className="absolute inset-0 bg-gray-500 dark:bg-black opacity-75 dark:opacity-60"></div>
        </div>

        <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle max-w-lg sm:max-w-xl sm:w-full max-h-screen overflow-y-auto">
          <form onSubmit={handleSubmit(onSubmit)}>
            <div className="bg-white dark:bg-dark-elevated p-4 sm:p-6">
              <h3 className="text-lg sm:text-xl leading-6 font-medium text-gray-900 dark:text-dark-text mb-4">
                {selectedUser ? 'Editar Usuario' : 'Nuevo Usuario'}
              </h3>

              <div className="space-y-3 sm:space-y-4">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Nombre
                  </label>
                  <input
                    type="text"
                    {...register('nombre')}
                    className={`block w-full border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-xs sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text ${
                      nombreError ? 'border-red-300 dark:border-red-500' : 'border-gray-300 dark:border-dark-border'
                    }`}
                  />
                  {errors.nombre && (
                    <p className="mt-1 text-xs sm:text-sm text-red-600">
                      {errors.nombre.message}
                    </p>
                  )}
                  {nombreError && (
                    <p className="mt-1 text-xs sm:text-sm text-red-600">
                      {nombreError}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    {...register('email')}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-xs sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                  {errors.email && (
                    <p className="mt-1 text-xs sm:text-sm text-red-600">
                      {errors.email.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    {selectedUser ? 'Contraseña (dejar en blanco para no cambiar)' : 'Contraseña'}
                  </label>
                  <input
                    type="password"
                    {...register('password')}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-xs sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                  {errors.password && (
                    <p className="mt-1 text-xs sm:text-sm text-red-600">
                      {errors.password.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Confirmar Contraseña
                  </label>
                  <input
                    type="password"
                    {...register('confirmarPassword')}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-xs sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                  {errors.confirmarPassword && (
                    <p className="mt-1 text-xs sm:text-sm text-red-600">
                      {errors.confirmarPassword.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Rol
                  </label>
                  <select
                    {...register('rol')}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-xs sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  >
                    <option value={RolUsuario.ADMIN}>Administrador</option>
                    <option value={RolUsuario.VENDEDOR}>Vendedor</option>
                  </select>
                  {errors.rol && (
                    <p className="mt-1 text-xs sm:text-sm text-red-600">
                      {errors.rol.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Sucursal
                  </label>
                  <select
                    {...register('sucursal')}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-xs sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  >
                    {sucursales.map((sucursal) => (
                      <option key={sucursal.id_sucursal} value={sucursal.id_sucursal}>
                        {sucursal.nombre}
                      </option>
                    ))}
                  </select>
                  {errors.sucursal && (
                    <p className="mt-1 text-xs sm:text-sm text-red-600">
                      {errors.sucursal.message}
                    </p>
                  )}
                </div>

                <div className="flex items-center">
                  <input
                    id="activo"
                    type="checkbox"
                    {...register('activo')}
                    className="h-4 w-4 text-primary-600 focus:ring-primary-500 border-gray-300 dark:border-dark-border rounded"
                  />
                  <label htmlFor="activo" className="ml-2 block text-xs sm:text-sm text-gray-900 dark:text-dark-text">
                    Usuario activo
                  </label>
                </div>
              </div>
            </div>

            <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3 sm:px-6 flex flex-col-reverse sm:flex-row gap-2 sm:gap-3">
              <button
                type="button"
                onClick={handleClose}
                disabled={loading}
                className="w-full sm:w-auto inline-flex justify-center rounded-md border border-gray-300 dark:border-dark-border shadow-sm px-4 py-2 bg-white dark:bg-dark-elevated text-base sm:text-sm font-medium text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!!nombreError || loading}
                className={`w-full sm:w-auto inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 text-base sm:text-sm font-medium text-white ${
                  nombreError || loading
                    ? 'bg-gray-400 cursor-not-allowed'
                    : 'bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500'
                }`}
              >
                {loading ? 'Guardando...' : (selectedUser ? 'Guardar Cambios' : 'Crear Usuario')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}