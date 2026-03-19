/**
 * Utilidades para formatear números de manera consistente
 * Siempre usa punto decimal independientemente de la configuración del navegador
 */

/**
 * Formatea un número con separador de miles y siempre punto decimal
 * @param value - Número a formatear
 * @param decimals - Número de decimales (default: 2)
 * @returns String formateado con punto decimal
 */
export const formatNumber = (value: number | string, decimals: number = 2): string => {
  const numValue = typeof value === 'string' ? parseFloat(value) : value;
  
  if (isNaN(numValue) || !isFinite(numValue)) {
    return '0' + (decimals > 0 ? '.' + '0'.repeat(decimals) : '');
  }

  // Usar 'en-US' para forzar punto decimal
  return numValue.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
};

/**
 * Formatea un número como moneda (con símbolo $)
 * @param value - Número a formatear
 * @param decimals - Número de decimales (default: 2)
 * @returns String formateado como moneda con punto decimal
 */
export const formatCurrency = (value: number | string, decimals: number = 2): string => {
  const formatted = formatNumber(value, decimals);
  return `$${formatted}`;
};

/**
 * Formatea un número sin decimales (para enteros)
 * @param value - Número a formatear
 * @returns String formateado sin decimales
 */
export const formatInteger = (value: number | string): string => {
  return formatNumber(value, 0);
};

