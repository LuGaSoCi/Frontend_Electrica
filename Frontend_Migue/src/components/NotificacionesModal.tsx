import { Fragment } from 'react';
import { Dialog, Transition } from '@headlessui/react';
import { XMarkIcon, BellIcon, ArrowRightIcon } from '@heroicons/react/24/outline';
import { useNavigate } from 'react-router-dom';

interface Notificacion {
  id: number;
  tipo: 'compra';
  titulo: string;
  descripcion: string;
  fecha: string;
  url: string;
}

interface NotificacionesModalProps {
  isOpen: boolean;
  onClose: () => void;
  compras: any[];
}

export default function NotificacionesModal({
  isOpen,
  onClose,
  compras
}: NotificacionesModalProps) {
  const navigate = useNavigate();

  const notificaciones: Notificacion[] = compras.map(compra => ({
    id: compra.id_compra,
    tipo: 'compra',
    titulo: `Compra - ${compra.numeroFactura || 'Sin folio'}`,
    descripcion: `${compra.proveedor?.nombre || 'N/A'} - $${Number(compra.total).toFixed(2)}`,
    fecha: new Date(compra.fecha).toLocaleDateString('es-MX', {}),
    url: '/purchases'
  }));

  const handleNotificacionClick = (url: string) => {
    navigate(url);
    onClose();
  };

  return (
    <Transition appear show={isOpen} as={Fragment}>
      <Dialog as="div" className="relative z-50" onClose={onClose}>
        <Transition.Child
          as={Fragment}
          enter="ease-out duration-300"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-200"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-black bg-opacity-25 dark:bg-opacity-60" />
        </Transition.Child>

        <div className="fixed inset-0 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4 text-center">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-300"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-200"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <Dialog.Panel className="w-full max-w-2xl transform overflow-hidden rounded-2xl bg-white dark:bg-dark-elevated p-6 text-left align-middle shadow-xl transition-all">
                <div className="flex items-center justify-between mb-4">
                  <Dialog.Title
                    as="h3"
                    className="text-lg font-medium leading-6 text-gray-900 dark:text-dark-text flex items-center"
                  >
                    <BellIcon className="h-6 w-6 mr-2 text-primary-600" />
                    Notificaciones
                  </Dialog.Title>
                  <button
                    type="button"
                    className="text-gray-400 dark:text-dark-muted hover:text-gray-500 dark:hover:text-dark-subtle focus:outline-none"
                    onClick={onClose}
                  >
                    <XMarkIcon className="h-6 w-6" />
                  </button>
                </div>

                <div className="flex gap-4 mb-4 p-3 bg-gray-50 dark:bg-dark-surface rounded-lg">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center px-2 py-1 text-xs font-bold leading-none text-white bg-green-600 rounded-full">
                      {compras.length}
                    </span>
                    <span className="text-sm text-gray-600 dark:text-dark-muted">Compras pendientes</span>
                  </div>
                </div>

                <div className="mt-4 max-h-96 overflow-y-auto">
                  {notificaciones.length === 0 ? (
                    <div className="text-center py-8 text-gray-500 dark:text-dark-muted">
                      <BellIcon className="h-12 w-12 mx-auto mb-2 text-gray-300 dark:text-dark-muted" />
                      <p>No hay notificaciones pendientes</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {notificaciones.map((notif, index) => (
                        <button
                          key={`${notif.tipo}-${notif.id}-${index}`}
                          onClick={() => handleNotificacionClick(notif.url)}
                          className="w-full text-left p-4 rounded-lg border border-gray-200 dark:border-dark-border hover:bg-gray-50 dark:hover:bg-dark-hover hover:border-primary-300 transition-all duration-200 group"
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-1">
                                <span className="inline-flex items-center px-2 py-1 text-xs font-semibold rounded-full bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-400">
                                  Compra
                                </span>
                                <span className="text-xs text-gray-500 dark:text-dark-muted">{notif.fecha}</span>
                              </div>
                              <p className="font-medium text-gray-900 dark:text-dark-text mb-1">{notif.titulo}</p>
                              <p className="text-sm text-gray-600 dark:text-dark-muted">{notif.descripcion}</p>
                            </div>
                            <ArrowRightIcon className="h-5 w-5 text-gray-400 dark:text-dark-muted group-hover:text-primary-600 flex-shrink-0 ml-2" />
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-6 flex justify-end">
                  <button
                    type="button"
                    className="inline-flex justify-center rounded-md border border-gray-300 dark:border-dark-border bg-white dark:bg-dark-elevated px-4 py-2 text-sm font-medium text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2"
                    onClick={onClose}
                  >
                    Cerrar
                  </button>
                </div>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </Dialog>
    </Transition>
  );
}
