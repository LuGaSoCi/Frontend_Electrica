import React, { useState } from 'react';
import { jsPDF } from 'jspdf';
import { Producto } from '../services/productosService';
import { Sucursal } from '../services/sucursalesService';

interface GeneratePDFOptions {
  productos: Producto[];
  sucursales: Sucursal[];
  isAdmin: boolean;
  isUserMatriz: boolean;
  userSucursal?: string;
  filtros?: {
    categoria?: string;
    sucursal?: string;
    busqueda?: string;
  };
}

export const generateInventoryPDF = ({
  productos,
  sucursales,
  isAdmin,
  isUserMatriz,
  userSucursal,
  filtros
}: GeneratePDFOptions) => {
  
  const getSucursalNombre = (id_sucursal: number) => {
    if (sucursales.length === 0) return `Cargando...`;
    const sucursal = sucursales.find((s) => s.id_sucursal == id_sucursal);
    return sucursal?.nombre?.trim() || `Sucursal ${id_sucursal}`;
  };

  // Función para obtener stock a mostrar (copiada de tu componente)
  const getStockParaMostrar = (producto: Producto) => {
    if (isAdmin || isUserMatriz) {
      return producto.stock_total || 0;
    }

    if (userSucursal) {
      const userSucursalId = parseInt(userSucursal);
      const inventarioSucursal = producto.inventarios?.find(
        (inv) => inv.id_sucursal === userSucursalId
      );

      const stockCalculado =
        parseFloat(
          String(inventarioSucursal?.stock || inventarioSucursal?.cantidad || 0)
        ) || 0;
      return stockCalculado;
    }

    return 0;
  };

  // Crear nuevo documento PDF
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.width;
  const pageHeight = doc.internal.pageSize.height;
  
  // Configurar título y fecha
  const fechaActual = new Date().toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  // Título principal
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('REPORTE DE INVENTARIO', pageWidth / 2, 20, { align: 'center' });
  
  // Fecha
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Generado el: ${fechaActual}`, pageWidth / 2, 28, { align: 'center' });

  // Información de filtros aplicados
  let yPosition = 40;
  if (filtros) {
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Filtros aplicados:', 14, yPosition);
    yPosition += 8;
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    
    if (filtros.categoria && filtros.categoria !== 'all') {
      doc.text(`• Categoría: ${filtros.categoria}`, 14, yPosition);
      yPosition += 6;
    }
    
    if (filtros.sucursal && filtros.sucursal !== 'all') {
      doc.text(`• Sucursal: ${filtros.sucursal}`, 14, yPosition);
      yPosition += 6;
    }
    
    if (filtros.busqueda && filtros.busqueda.trim()) {
      doc.text(`• Búsqueda: "${filtros.busqueda}"`, 14, yPosition);
      yPosition += 6;
    }
    
    yPosition += 5;
  }

  // Agrupar productos por nombre (igual que en tu componente)
  const gruposVisuales: { [nombre: string]: Producto[] } = {};
  const productosUnicos: Producto[] = [];

  productos.forEach((producto) => {
    const nombreKey = producto.nombre.toLowerCase().trim();
    if (!gruposVisuales[nombreKey]) {
      gruposVisuales[nombreKey] = [];
      productosUnicos.push(producto);
    }
    gruposVisuales[nombreKey].push(producto);
  });

  // Ordenar productos (usando la misma lógica de tu componente)
  productosUnicos.sort((a, b) => {
    const nombreA = a.nombre.toLowerCase().trim();
    const nombreB = b.nombre.toLowerCase().trim();
    
    const getPrioridad = (nombre: string): number => {
      if (nombre.endsWith('agm')) return 1;
      if (nombre.startsWith('h')) return 2;
      if (nombre.startsWith('ltx')) return 3;
      if (nombre.startsWith('l') && nombre.endsWith('hd')) return 4;
      if (nombre.startsWith('l')) return 5;
      if (nombre.startsWith('am')) return 6;
      if (nombre.startsWith('gpp')) return 7;
      if (nombre.startsWith('gp')) return 8;
      if (nombre.startsWith('cro')) return 9;
      return 10;
    };
    
    const prioridadA = getPrioridad(nombreA);
    const prioridadB = getPrioridad(nombreB);
    
    if (prioridadA !== prioridadB) {
      return prioridadA - prioridadB;
    }
    
    return nombreA.localeCompare(nombreB);
  });

  // Encabezados de tabla
  const headers = ['Producto', 'Inventario', 'Precio', 'Costo', 'Categoría', 'Stock Mín.', 'Estado'];
  const colWidths = [40, 35, 20, 20, 25, 18, 20];
  const startX = 14;
  const rowHeight = 8;
  
  // Dibujar encabezados
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setFillColor(71, 85, 105); // Color gris azulado
  doc.setTextColor(255, 255, 255); // Texto blanco
  
  let currentX = startX;
  headers.forEach((header, index) => {
    doc.rect(currentX, yPosition, colWidths[index], rowHeight, 'F');
    doc.text(header, currentX + 2, yPosition + 5);
    currentX += colWidths[index];
  });
  
  yPosition += rowHeight;
  doc.setTextColor(0, 0, 0); // Volver a texto negro
  doc.setFont('helvetica', 'normal');

  // Preparar y dibujar datos
  let isAlternateRow = false;
  
  productosUnicos.forEach((producto) => {
    // Verificar si necesitamos nueva página
    if (yPosition > pageHeight - 30) {
      doc.addPage();
      yPosition = 20;
      
      // Redibujar encabezados en nueva página
      doc.setFont('helvetica', 'bold');
      doc.setFillColor(71, 85, 105);
      doc.setTextColor(255, 255, 255);
      
      let headerX = startX;
      headers.forEach((header, index) => {
        doc.rect(headerX, yPosition, colWidths[index], rowHeight, 'F');
        doc.text(header, headerX + 2, yPosition + 5);
        headerX += colWidths[index];
      });
      
      yPosition += rowHeight;
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'normal');
      isAlternateRow = false;
    }

    const grupoProductos = gruposVisuales[producto.nombre.toLowerCase().trim()];
    const stockMostrar = getStockParaMostrar(producto);
    
    // Alternar color de fila
    if (isAlternateRow) {
      doc.setFillColor(249, 250, 251); // Gris muy claro
      doc.rect(startX, yPosition, colWidths.reduce((a, b) => a + b, 0), rowHeight, 'F');
    }
    
    // Preparar datos de la fila
    let inventarioText = '';
    if ((isAdmin || isUserMatriz) && grupoProductos.length > 0) {
      const consolidado: { [key: string]: number } = {};
      
      grupoProductos.forEach((prod) => {
        (prod.inventarios || []).forEach((inv) => {
          const nombre = getSucursalNombre(inv.id_sucursal);
          const stock = parseFloat(String(inv.stock || inv.cantidad || 0)) || 0;
          if (!consolidado[nombre]) consolidado[nombre] = 0;
          consolidado[nombre] += stock;
        });
      });

      inventarioText = Object.entries(consolidado)
        .map(([nombre, total]) => `${nombre}: ${total}`)
        .join(', ');
    } else {
      const inventarioMostrar = !isAdmin && !isUserMatriz && userSucursal
        ? producto.inventarios?.find(inv => inv.id_sucursal === parseInt(userSucursal))
        : producto.inventarios?.[producto.inventarios.length - 1];

      const sucursalNombre = inventarioMostrar 
        ? getSucursalNombre(inventarioMostrar.id_sucursal)
        : '-';

      inventarioText = `${sucursalNombre}: ${stockMostrar}`;
    }

    // Datos de la fila
    const rowData = [
      producto.nombre.length > 25 ? producto.nombre.substring(0, 25) + '...' : producto.nombre,
      inventarioText.length > 20 ? inventarioText.substring(0, 20) + '...' : inventarioText,
      `$${producto.precio_venta}`,
      `$${producto.costo}`,
      (producto.categoria?.nombre || '-').length > 15 ? (producto.categoria?.nombre || '-').substring(0, 15) + '...' : (producto.categoria?.nombre || '-'),
      `${producto.stock_minimo || 0}`,
      producto.activo ? 'Activo' : 'Inactivo'
    ];

    // Dibujar celdas
    let cellX = startX;
    rowData.forEach((data, index) => {
      doc.text(data, cellX + 2, yPosition + 5);
      cellX += colWidths[index];
    });

    yPosition += rowHeight;
    isAlternateRow = !isAlternateRow;
  });

  // Agregar información adicional al final
  yPosition += 10;
  
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(`Total de productos: ${productosUnicos.length}`, 14, yPosition);
  
  const productosActivos = productosUnicos.filter(p => p.activo).length;
  const productosInactivos = productosUnicos.filter(p => !p.activo).length;
  
  yPosition += 8;
  doc.setFont('helvetica', 'normal');
  doc.text(`• Productos activos: ${productosActivos}`, 14, yPosition);
  yPosition += 6;
  doc.text(`• Productos inactivos: ${productosInactivos}`, 14, yPosition);

  // Pie de página en todas las páginas
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Página ${i} de ${pageCount}`,
      pageWidth / 2,
      pageHeight - 10,
      { align: 'center' }
    );
  }

  // Generar nombre del archivo
  const nombreArchivo = `inventario_${new Date().toISOString().split('T')[0]}.pdf`;
  
  // Descargar el PDF
  doc.save(nombreArchivo);
};

// Hook personalizado para usar el generador de PDF
export const useInventoryPDFGenerator = () => {
  const [isGenerating, setIsGenerating] = useState(false);

  const generatePDF = async (options: GeneratePDFOptions) => {
    try {
      setIsGenerating(true);
      await generateInventoryPDF(options);
    } catch (error) {
      console.error('Error generando PDF:', error);
      throw error;
    } finally {
      setIsGenerating(false);
    }
  };

  return { generatePDF, isGenerating };
};