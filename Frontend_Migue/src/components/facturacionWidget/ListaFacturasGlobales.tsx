import { useState } from 'react';

interface FacturaGlobal {
  uuid: string;
  folio_serie: string | null;
  fecha_timbrado: Date;
  cliente: {
    id_cliente: number;
    nombre: string;
    apellidos: string;
    rfc: string;
  };
  sucursal: {
    id_sucursal: number;
    nombre: string;
  };
  total: number;
  cantidad_ventas: number;
  ventas: Array<{
    id_venta: number;
    folio: number;
    fecha: Date;
    total: number;
    tipo_pago: string;
  }>;
  cfdi_status: string;
}

interface ListaFacturasGlobalesProps {
  facturas: FacturaGlobal[];
  loading: boolean;
  onVerFactura?: (uuid: string) => void;
}

const ListaFacturasGlobales = ({ facturas, loading, onVerFactura }: ListaFacturasGlobalesProps) => {
  const [expandedUUID, setExpandedUUID] = useState<string | null>(null);

  const toggleExpand = (uuid: string) => {
    setExpandedUUID(expandedUUID === uuid ? null : uuid);
  };

  const formatearFecha = (fecha: Date) => {
    return new Date(fecha).toLocaleDateString('es-MX', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatearMonto = (monto: number) => {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN'
    }).format(monto);
  };

  const getBadgeColor = (status: string) => {
    switch (status) {
      case 'timbrado':
        return 'bg-green-100 text-green-800';
      case 'cancelado':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (facturas.length === 0) {
    return (
      <div className="text-center py-12">
        <svg
          className="mx-auto h-12 w-12 text-gray-400"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
          />
        </svg>
        <h3 className="mt-2 text-sm font-medium text-gray-900 dark:text-dark-text">
          No hay facturas globales
        </h3>
        <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted">
          Las facturas globales aparecerán aquí después de generarlas desde el módulo correspondiente.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-blue-50 dark:bg-blue-900/20 border-l-4 border-blue-400 dark:border-blue-700 p-4 mb-4">
        <div className="flex">
          <div className="flex-shrink-0">
            <svg className="h-5 w-5 text-blue-400" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
            </svg>
          </div>
          <div className="ml-3">
            <p className="text-sm text-blue-700 dark:text-blue-300">
              Las facturas globales agrupan múltiples ventas de público general en un solo CFDI.
              Total de facturas globales: <strong>{facturas.length}</strong>
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-dark-elevated shadow overflow-hidden sm:rounded-md">
        <ul className="divide-y divide-gray-200 dark:divide-dark-border">
          {facturas.map((factura) => (
            <li key={factura.uuid}>
              <div className="px-4 py-4 sm:px-6">
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <p className="text-sm font-medium text-primary-600 truncate">
                          {factura.folio_serie || 'Sin folio'}
                        </p>
                        <div className="mt-2 flex items-center text-sm text-gray-500 dark:text-dark-muted">
                          <svg className="flex-shrink-0 mr-1.5 h-5 w-5 text-gray-400 dark:text-dark-muted" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" />
                          </svg>
                          {formatearFecha(factura.fecha_timbrado)}
                        </div>
                      </div>
                      <div className="ml-2 flex flex-col items-end">
                        <div className="flex items-center space-x-2">
                          <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getBadgeColor(factura.cfdi_status)}`}>
                            {factura.cfdi_status}
                          </span>
                          <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-blue-100 text-blue-800">
                            {factura.cantidad_ventas} ventas
                          </span>
                        </div>
                        <p className="mt-2 text-lg font-bold text-gray-900 dark:text-dark-text">
                          {formatearMonto(factura.total)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-2 sm:flex sm:justify-between">
                      <div className="sm:flex">
                        <p className="flex items-center text-sm text-gray-500 dark:text-dark-muted">
                          <svg className="flex-shrink-0 mr-1.5 h-5 w-5 text-gray-400 dark:text-dark-muted" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                          </svg>
                          {factura.cliente.nombre} {factura.cliente.apellidos}
                          <span className="ml-2 text-gray-400 dark:text-dark-muted">({factura.cliente.rfc})</span>
                        </p>
                        <p className="mt-2 flex items-center text-sm text-gray-500 dark:text-dark-muted sm:mt-0 sm:ml-6">
                          <svg className="flex-shrink-0 mr-1.5 h-5 w-5 text-gray-400 dark:text-dark-muted" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                          </svg>
                          {factura.sucursal.nombre}
                        </p>
                      </div>
                    </div>

                    <div className="mt-2">
                      <p className="text-xs text-gray-400 dark:text-dark-muted font-mono">
                        UUID: {factura.uuid}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Botones de acción */}
                <div className="mt-4 flex items-center justify-between">
                  <button
                    onClick={() => toggleExpand(factura.uuid)}
                    className="text-sm text-primary-600 hover:text-primary-800 font-medium flex items-center"
                  >
                    {expandedUUID === factura.uuid ? (
                      <>
                        <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                        </svg>
                        Ocultar detalles de ventas
                      </>
                    ) : (
                      <>
                        <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                        Ver {factura.cantidad_ventas} ventas incluidas
                      </>
                    )}
                  </button>

                  {onVerFactura && (
                    <button
                      onClick={() => onVerFactura(factura.uuid)}
                      className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-medium hover:bg-slate-800 transition-colors inline-flex items-center"
                    >
                      <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                      Ver/Descargar
                    </button>
                  )}
                </div>

                {/* Detalles expandibles */}
                {expandedUUID === factura.uuid && (
                  <div className="mt-4 bg-gray-50 dark:bg-dark-surface rounded-lg p-4">
                    <h4 className="text-sm font-medium text-gray-900 dark:text-dark-text mb-3">Ventas incluidas en esta factura:</h4>
                    <div className="space-y-2">
                      {factura.ventas.map((venta) => (
                        <div key={venta.id_venta} className="flex justify-between items-center p-2 bg-white dark:bg-dark-elevated rounded border border-gray-200 dark:border-dark-border">
                          <div className="flex-1">
                            <p className="text-sm font-medium text-gray-900 dark:text-dark-text">
                              Venta #{venta.folio}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-dark-muted">
                              {formatearFecha(venta.fecha)}
                            </p>
                          </div>
                          <p className="text-sm font-semibold text-gray-900 dark:text-dark-text">
                            {formatearMonto(venta.total)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export default ListaFacturasGlobales;
