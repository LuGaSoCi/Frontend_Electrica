import { useState } from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { UserPlusIcon } from '@heroicons/react/24/outline';
import api from '../config/api'; // Asumiendo que tienes una configuración de API

export default function Dashboard() {
  // Estado para controlar la visibilidad del modal
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Estado para el formulario
  const [formData, setFormData] = useState({
    nombre: '',
    email: '',
    password: '',
    rol: 'vendedor',
    sucursal: '',
    activo: true
  });

  // Estado para mensajes de error/éxito
  const [message, setMessage] = useState({ type: '', text: '' });

  // Manejar cambios en el formulario
  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData({
      ...formData,
      [name]: type === 'checkbox' ? checked : value
    });
  };

  // Enviar formulario
  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });

    try {
      const response = await api.post('/api/usuarios/register', formData);
      setMessage({
        type: 'success',
        text: 'Usuario creado exitosamente'
      });

      // Resetear formulario
      setFormData({
        nombre: '',
        email: '',
        password: '',
        rol: 'vendedor',
        sucursal: '',
        activo: true
      });

      // Cerrar modal después de 2 segundos
      setTimeout(() => {
        setIsModalOpen(false);
        setMessage({ type: '', text: '' });
      }, 2000);

    } catch (error) {
      setMessage({
        type: 'error',
        text: error.response?.data?.message || 'Error al crear usuario'
      });
    }
  };

  // Componente del modal
  const UserModal = () => (
    <div className="fixed inset-0 bg-gray-600 dark:bg-black bg-opacity-50 dark:bg-opacity-60 overflow-y-auto h-full w-full flex items-center justify-center z-50">
      <div className="relative bg-white dark:bg-dark-elevated rounded-lg shadow-lg p-8 max-w-md w-full">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold text-gray-900 dark:text-dark-text">Registrar Nuevo Usuario</h2>
          <button
            className="text-gray-500 dark:text-dark-muted hover:text-gray-700 dark:hover:text-dark-subtle"
            onClick={() => setIsModalOpen(false)}
          >
            <XMarkIcon className="h-6 w-6" />
          </button>
        </div>

        {message.text && (
          <div
            className={`mb-4 p-3 rounded ${
              message.type === 'success'
                ? 'bg-green-100 dark:bg-green-900/20 text-green-700 dark:text-green-300'
                : 'bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-300'
            }`}
          >
            {message.text}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="nombre" className="block text-sm font-medium text-gray-700 dark:text-dark-subtle">
              Nombre
            </label>
            <input
              type="text"
              id="nombre"
              name="nombre"
              value={formData.nombre}
              onChange={handleInputChange}
              required
              className="mt-1 block w-full rounded-md border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 dark:text-dark-subtle">
              Email
            </label>
            <input
              type="email"
              id="email"
              name="email"
              value={formData.email}
              onChange={handleInputChange}
              required
              className="mt-1 block w-full rounded-md border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700 dark:text-dark-subtle">
              Contraseña
            </label>
            <input
              type="password"
              id="password"
              name="password"
              value={formData.password}
              onChange={handleInputChange}
              required
              className="mt-1 block w-full rounded-md border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="rol" className="block text-sm font-medium text-gray-700 dark:text-dark-subtle">
              Rol
            </label>
            <select
              id="rol"
              name="rol"
              value={formData.rol}
              onChange={handleInputChange}
              required
              className="mt-1 block w-full rounded-md border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
            >
              <option value="admin">Administrador</option>
              <option value="vendedor">Vendedor</option>
              <option value="inventario">Inventario</option>
            </select>
          </div>

          <div>
            <label htmlFor="sucursal" className="block text-sm font-medium text-gray-700 dark:text-dark-subtle">
              Sucursal
            </label>
            <input
              type="text"
              id="sucursal"
              name="sucursal"
              value={formData.sucursal}
              onChange={handleInputChange}
              required
              className="mt-1 block w-full rounded-md border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center">
            <input
              type="checkbox"
              id="activo"
              name="activo"
              checked={formData.activo}
              onChange={handleInputChange}
              className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-gray-300 dark:border-dark-border rounded"
            />
            <label htmlFor="activo" className="ml-2 block text-sm text-gray-700 dark:text-dark-subtle">
              Usuario activo
            </label>
          </div>

          <div className="pt-4">
            <button
              type="submit"
              className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-indigo-600 text-base font-medium text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
            >
              Registrar Usuario
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Botón para añadir usuario */}
      <div className="flex justify-end">
        <button
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
        >
          <UserPlusIcon className="-ml-1 mr-2 h-5 w-5" aria-hidden="true" />
          Añadir Usuario
        </button>
      </div>

      {/* Mostrar el modal si isModalOpen es true */}
      {isModalOpen && <UserModal />}

      {/* Tarjetas de resumen */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* ... existing cards ... */}
      </div>

      {/* Gráfica de Ventas por Categoría */}
      <div className="bg-white dark:bg-dark-elevated rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-dark-text mb-4">Ventas por Categoría</h2>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={salesData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="ventas" fill="#4F46E5" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Gráfica de Ventas por Mes y Actividad Reciente */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Gráfica de Ventas por Mes */}
        <div className="bg-white dark:bg-dark-elevated rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-dark-text mb-4">Ventas por Mes</h2>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="mes" />
                <YAxis />
                <Tooltip />
                <Line type="monotone" dataKey="ventas" stroke="#4F46E5" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Actividad Reciente */}
        <div className="bg-white dark:bg-dark-elevated rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-dark-text mb-4">Actividad Reciente</h2>
          <div className="space-y-4">
            {recentActivity && recentActivity.map((activity, index) => (
              <div key={index} className="flex items-start space-x-3">
                <div className="flex-shrink-0">
                  <div className="w-8 h-8 rounded-full bg-primary-100 dark:bg-dark-hover flex items-center justify-center">
                    <ClockIcon className="h-4 w-4 text-primary-600 dark:text-dark-subtle" />
                  </div>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-900 dark:text-dark-text">{activity.description}</p>
                  <p className="text-xs text-gray-500 dark:text-dark-muted">{activity.time}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
