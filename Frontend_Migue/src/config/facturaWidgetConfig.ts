/**
 * Configuración para el Widget de Facturación
 * Ya no se requieren credenciales - el backend usa su propio .env
 * Solo se configuran valores no sensibles como serie, moneda, etc.
 */

const getEnvVar = (key: string, defaultValue?: string): string => {
  const value = import.meta.env[key]
  return value || defaultValue || ''
}

/**
 * Crea la configuración de facturación
 * El backend maneja las credenciales desde su propio .env
 */
export const getFacturaConfig = () => {
  return {
    // Ya no se envían credenciales - el backend usa su .env
    apiKey: '', // No se usa - el backend tiene sus propias credenciales
    apiSecret: '', // No se usa - el backend tiene sus propias credenciales
    apiUrl: '', // Vacío porque axios ya tiene baseURL configurado en api.ts
    plugin: getEnvVar('VITE_FACTURA_PLUGIN', '9d4095c8f7ed5785cb14c0e3b033eeb8252416ed'),
    ambiente: (getEnvVar('VITE_FACTURA_ENV', 'sandbox') as 'sandbox' | 'production') || 'sandbox',
    serie: getEnvVar('VITE_FACTURA_SERIE', 'A'),
    moneda: getEnvVar('VITE_FACTURA_MONEDA', 'MXN'),
    metodoPago: getEnvVar('VITE_FACTURA_METODO_PAGO', 'PUE'),
    formaPago: getEnvVar('VITE_FACTURA_FORMA_PAGO', '03'),
  }
}

