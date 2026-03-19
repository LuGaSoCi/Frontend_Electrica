// utils/inventoryExporter.tsx
import { useState } from 'react';
import ExcelJS from 'exceljs';
import { Producto } from '../services/productosService';
import { Sucursal } from '../services/sucursalesService';

interface ExportData {
  productos: Producto[];
  sucursales: Sucursal[];
  isAdmin: boolean;
  isUserMatriz: boolean;
  userSucursal?: string;
  filtros?: any;
}

export const useInventoryExporter = () => {
  const [isExporting, setIsExporting] = useState(false);

  // Función para preparar los datos para exportación
  const prepareInventoryData = (data: ExportData) => {
    const { productos, sucursales, isAdmin, isUserMatriz, userSucursal, filtros } = data;

    const exportData: any[] = [];

    productos.forEach((producto) => {
      if (producto.inventarios && Array.isArray(producto.inventarios)) {
        // Si hay inventario por sucursal

        // Filtrar inventarios por sucursal del vendedor (validación adicional)
        const inventariosFiltrados = (!isAdmin && !isUserMatriz && userSucursal)
          ? producto.inventarios.filter(inv => inv.id_sucursal === parseInt(userSucursal))
          : producto.inventarios;

        inventariosFiltrados.forEach((inv) => {
          const sucursal = sucursales.find(s => s.id_sucursal === inv.id_sucursal);
          exportData.push({
            'Código': producto.codigo || '',
            'Nombre del Producto': producto.nombre || '',
            'Descripción': producto.descripcion || '',
            'Categoría': producto.categoria?.nombre || producto.categoria || '',
            'Precio de Compra': inv.precio_compra || producto.costo || 0,
            'Precio de Venta': inv.precio_venta || producto.precio_venta || 0,
            'Stock': inv.stock || 0,
            'Stock Mínimo': inv.stock_minimo || producto.stock_minimo || 0,
            'Sucursal': sucursal?.nombre || 'Sin sucursal',
            'Estado': producto.activo ? 'Activo' : 'Inactivo',
            'Fecha de Creación': producto.fecha_creacion ? new Date(producto.fecha_creacion).toLocaleDateString('es-MX') : '',
            'Última Actualización': producto.fecha_actualizacion ? new Date(producto.fecha_actualizacion).toLocaleDateString('es-MX') : ''
          });
        });
      } else {
        // Si no hay inventario específico por sucursal
        exportData.push({
          'Código': producto.codigo || '',
          'Nombre del Producto': producto.nombre || '',
          'Descripción': producto.descripcion || '',
          'Categoría': producto.categoria?.nombre || producto.categoria || '',
          'Precio de Compra': producto.costo || 0,
          'Precio de Venta': producto.precio_venta || 0,
          'Stock': producto.stock || 0,
          'Stock Mínimo': producto.stock_minimo || 0,
          'Sucursal': 'General',
          'Estado': producto.activo ? 'Activo' : 'Inactivo',
          'Fecha de Creación': producto.fecha_creacion ? new Date(producto.fecha_creacion).toLocaleDateString('es-MX') : '',
          'Última Actualización': producto.fecha_actualizacion ? new Date(producto.fecha_actualizacion).toLocaleDateString('es-MX') : ''
        });
      }
    });

    return exportData;
  };

  // Exportar a Excel
  const exportToExcel = async (data: ExportData, fileName?: string) => {
    setIsExporting(true);
    try {
      const exportData = prepareInventoryData(data);
      
      // Crear workbook con ExcelJS
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Inventario');
      
      // Agregar headers y datos
      if (exportData.length > 0) {
        const headers = Object.keys(exportData[0]);
        
        // Agregar fila de encabezados
        worksheet.addRow(headers);
        
        // Estilo para los encabezados
        const headerRow = worksheet.getRow(1);
        headerRow.font = { bold: true };
        headerRow.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE0E0E0' }
        };
        
        // Agregar datos
        exportData.forEach(row => {
          worksheet.addRow(headers.map(header => row[header]));
        });
        
        // Configurar anchos de columna
        worksheet.columns = [
          { width: 15 }, // Código
          { width: 30 }, // Nombre del Producto
          { width: 40 }, // Descripción
          { width: 20 }, // Categoría
          { width: 15 }, // Precio de Compra
          { width: 15 }, // Precio de Venta
          { width: 10 }, // Stock
          { width: 15 }, // Stock Mínimo
          { width: 20 }, // Sucursal
          { width: 12 }, // Estado
          { width: 18 }, // Fecha de Creación
          { width: 18 }  // Última Actualización
        ];
      }
      
      // Generar nombre del archivo
      const currentDate = new Date().toLocaleDateString('es-MX').replace(/\//g, '-');
      const finalFileName = fileName || `Inventario_${currentDate}.xlsx`;
      
      // Escribir archivo como buffer
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { 
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
      });
      
      // Crear link de descarga
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      
      link.setAttribute('href', url);
      link.setAttribute('download', finalFileName);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      
      return { success: true, message: 'Archivo Excel exportado exitosamente' };
    } catch (error) {
      console.error('Error exportando a Excel:', error);
      return { success: false, message: 'Error al exportar archivo Excel' };
    } finally {
      setIsExporting(false);
    }
  };

  // Exportar a CSV con UTF-8
  const exportToCSV = async (data: ExportData, fileName?: string) => {
    setIsExporting(true);
    try {
      const exportData = prepareInventoryData(data);
      
      if (exportData.length === 0) {
        return { success: false, message: 'No hay datos para exportar' };
      }
      
      // Obtener headers
      const headers = Object.keys(exportData[0]);
      
      // Crear contenido CSV
      let csvContent = headers.join(',') + '\n';
      
      exportData.forEach((row) => {
        const values = headers.map(header => {
          const value = row[header];
          // Escapar comillas y envolver en comillas si contiene coma, salto de línea o comillas
          if (typeof value === 'string' && (value.includes(',') || value.includes('\n') || value.includes('"'))) {
            return '"' + value.replace(/"/g, '""') + '"';
          }
          return value;
        });
        csvContent += values.join(',') + '\n';
      });
      
      // Agregar BOM para UTF-8 (para que Excel reconozca caracteres especiales)
      const BOM = '\uFEFF';
      const finalContent = BOM + csvContent;
      
      // Crear y descargar archivo
      const blob = new Blob([finalContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      
      const currentDate = new Date().toLocaleDateString('es-MX').replace(/\//g, '-');
      const finalFileName = fileName || `Inventario_${currentDate}.csv`;
      
      link.setAttribute('href', url);
      link.setAttribute('download', finalFileName);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      
      return { success: true, message: 'Archivo CSV exportado exitosamente' };
    } catch (error) {
      console.error('Error exportando a CSV:', error);
      return { success: false, message: 'Error al exportar archivo CSV' };
    } finally {
      setIsExporting(false);
    }
  };

  return {
    exportToExcel,
    exportToCSV,
    isExporting
  };
};