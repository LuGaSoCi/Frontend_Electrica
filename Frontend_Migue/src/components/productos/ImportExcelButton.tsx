import React, { useRef, useState } from 'react';
import { importProductosFromExcel } from '../../services/productosService';
import Swal from 'sweetalert2';

interface ImportExcelButtonProps {
  onSuccess: () => void;
}

const ImportExcelButton: React.FC<ImportExcelButtonProps> = ({ onSuccess }) => {
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];

    if (!file) return;

    // Validar tipo de archivo
    const validTypes = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel'
    ];

    if (!validTypes.includes(file.type) && !file.name.endsWith('.xlsx') && !file.name.endsWith('.xls')) {
      Swal.fire({
        icon: 'error',
        title: 'Formato incorrecto',
        text: 'Por favor seleccione un archivo Excel (.xlsx o .xls)',
      });
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    // Confirmar importación
    const result = await Swal.fire({
      icon: 'question',
      title: 'Confirmar importación',
      html: `
        <div class="text-left">
          <p class="mb-2"><strong>Archivo:</strong> ${file.name}</p>
          <p class="mb-4">Se actualizarán los productos según el código, precio de venta y costo del archivo Excel.</p>
          <div class="bg-blue-50 border-l-4 border-blue-400 p-3 mb-3">
            <p class="text-sm text-blue-700">
              <strong>Formatos soportados:</strong>
            </p>
            <ul class="text-sm text-blue-700 mt-2 ml-4 list-disc">
              <li><strong>Formato Estándar:</strong> Código, Precio de Venta, Costo</li>
              <li><strong>Formato LTH:</strong> Detectado automáticamente</li>
              <li><strong>Formato GP1:</strong> Precio de Lista, Precio Neto (múltiples hojas)</li>
            </ul>
            <p class="text-xs text-blue-600 mt-2">El sistema reconoce automáticamente el formato del archivo.</p>
          </div>
          <p class="text-sm text-gray-600">Solo se actualizarán los productos que ya existan en el sistema.</p>
          <p class="text-xs text-gray-500 mt-1">✓ Archivos con múltiples hojas son procesados completamente</p>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Importar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#3b82f6',
    });

    if (!result.isConfirmed) {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    try {
      setIsImporting(true);

      const response = await importProductosFromExcel(file);

      // Limpiar el input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      // Mostrar resultados
      const { resultados } = response;

      let html = '<div class="text-left">';
      html += `<p class="mb-2"><strong>Productos actualizados:</strong> ${resultados.actualizados}</p>`;
      html += `<p class="mb-2"><strong>Errores:</strong> ${resultados.errores}</p>`;

      if (resultados.detalles && resultados.detalles.length > 0) {
        html += '<div class="mt-4 max-h-60 overflow-y-auto">';
        html += '<p class="font-semibold mb-2">Detalle:</p>';
        html += '<ul class="text-sm space-y-1">';

        resultados.detalles.forEach((detalle: any) => {
          if (detalle.error) {
            html += `<li class="text-red-600">❌ ${detalle.codigo || 'Fila ' + detalle.fila}: ${detalle.error}</li>`;
          } else {
            html += `<li class="text-green-600">✓ ${detalle.codigo}: Actualizado (Precio: $${detalle.precio_venta}, Costo: $${detalle.costo})</li>`;
          }
        });

        html += '</ul>';
        html += '</div>';
      }

      html += '</div>';

      await Swal.fire({
        icon: resultados.errores > 0 ? 'warning' : 'success',
        title: 'Importación completada',
        html,
        confirmButtonText: 'Aceptar',
        width: '600px',
      });

      onSuccess();
    } catch (error: any) {
      console.error('Error al importar:', error);

      await Swal.fire({
        icon: 'error',
        title: 'Error al importar',
        text: error.message || 'Ocurrió un error al importar el archivo',
      });

      // Limpiar el input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls"
        onChange={handleFileSelect}
        style={{ display: 'none' }}
      />

      <button
        onClick={() => fileInputRef.current?.click()}
        disabled={isImporting}
        className="w-full sm:w-auto px-4 py-2 border border-gray-300 dark:border-dark-border rounded-md shadow-sm text-sm font-medium text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
      >
        {isImporting ? (
          <>
            <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-gray-500 dark:text-dark-muted" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            Importando...
          </>
        ) : (
          <>
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
            Importar Excel
          </>
        )}
      </button>
    </>
  );
};

export default ImportExcelButton;
