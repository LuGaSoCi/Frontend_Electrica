import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Compra } from '../services/comprasService';

interface PdfGeneratorOptions {
  compra: Compra;
  sucursalNombre: string;
}

export const generarPDFCompra = ({ compra, sucursalNombre }: PdfGeneratorOptions) => {
  // Crear nuevo documento PDF en tamaño carta
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 15;
  let yPos = margin;

  // ========== NÚMERO DE ORDEN EN ESQUINA SUPERIOR DERECHA ==========
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(`#${compra.id_compra?.toString().padStart(6, '0') || 'N/A'}`, pageWidth - margin, yPos, { align: 'right' });

  // ========== ENCABEZADO ==========
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('ORDEN DE COMPRA', pageWidth / 2, yPos, { align: 'center' });

  yPos += 10;

  // ========== INFORMACIÓN DE LA EMPRESA Y PROVEEDOR ==========
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('INFORMACIÓN DE LA EMPRESA', margin, yPos);

  // Información de la empresa (columna izquierda)
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  yPos += 5;
  doc.text(`Sucursal: ${sucursalNombre}`, margin, yPos);
  yPos += 4;

  if (compra.fecha) {
    const fecha = new Date(compra.fecha).toLocaleDateString('es-MX', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
    doc.text(`Fecha de emisión: ${fecha}`, margin, yPos);
    yPos += 4;
  }

  const tipoCompraText = compra.tipoCompra === 'pagada' ? 'Pagada' : 'Crédito';
  doc.text(`Tipo de compra: ${tipoCompraText}`, margin, yPos);
  yPos += 4;

  const estadoText = compra.estado === 'pedido' ? 'Pedido' :
                     compra.estado === 'surtido' ? 'Surtido' :
                     compra.estado === 'cancelado' ? 'Cancelado' :
                     compra.estado === 'en_transito' ? 'En tránsito' : 'Pendiente';
  doc.text(`Estado: ${estadoText}`, margin, yPos);

  // Información del proveedor (columna derecha)
  const rightColumnX = pageWidth / 2 + 5;
  yPos = margin + 10;

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('PROVEEDOR', rightColumnX, yPos);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  yPos += 5;
  doc.text(`Nombre: ${compra.proveedor?.nombre || 'N/A'}`, rightColumnX, yPos);
  yPos += 4;
  doc.text(`Email: ${compra.proveedor?.email || 'N/A'}`, rightColumnX, yPos);
  yPos += 4;
  doc.text(`Teléfono: ${compra.proveedor?.telefono || 'N/A'}`, rightColumnX, yPos);
  yPos += 4;

  if (compra.proveedor?.direccion) {
    doc.text(`Dirección: ${compra.proveedor.direccion}`, rightColumnX, yPos);
    yPos += 4;
  }

  yPos = Math.max(yPos, margin + 30) + 5;

  // ========== INFORMACIÓN DE SEGUIMIENTO ==========
  if (compra.numeroFactura || compra.fechaEntregaEsperada || compra.numeroSeguimiento) {
    doc.setDrawColor(200, 200, 200);
    doc.line(margin, yPos, pageWidth - margin, yPos);
    yPos += 5;

    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('INFORMACIÓN DE SEGUIMIENTO', margin, yPos);
    yPos += 5;

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');

    if (compra.numeroFactura) {
      doc.text(`Número de Factura: ${compra.numeroFactura}`, margin, yPos);
      yPos += 4;
    }

    if (compra.numeroSeguimiento) {
      doc.text(`Número de Seguimiento: ${compra.numeroSeguimiento}`, margin, yPos);
      yPos += 4;
    }

    if (compra.fechaEntregaEsperada) {
      const fechaEntrega = new Date(compra.fechaEntregaEsperada).toLocaleDateString('es-MX');
      doc.text(`Fecha Entrega Esperada: ${fechaEntrega}`, margin, yPos);
      yPos += 4;
    }

    if (compra.fechaSurtidoCancelacion) {
      const fechaSurtido = new Date(compra.fechaSurtidoCancelacion).toLocaleDateString('es-MX');
      doc.text(`Fecha Surtido/Cancelación: ${fechaSurtido}`, margin, yPos);
      yPos += 4;
    }

    yPos += 3;
  }

  // ========== TABLA DE PRODUCTOS ==========
  doc.setDrawColor(200, 200, 200);
  doc.line(margin, yPos, pageWidth - margin, yPos);
  yPos += 5;

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('DETALLE DE PRODUCTOS', margin, yPos);
  yPos += 5;

  // Preparar datos de la tabla
  const tableData = compra.detallesCompra?.map((detalle) => {
    const precio = Number(detalle.precioUnitario) || 0;
    const cantidad = Number(detalle.cantidad) || 0;
    const subtotal = cantidad * precio;

    return [
      detalle.producto?.nombre || 'Producto no encontrado',
      cantidad.toString(),
      `$${precio.toFixed(2)}`,
      `$${subtotal.toFixed(2)}`
    ];
  }) || [];

  // Generar tabla
  autoTable(doc, {
    startY: yPos,
    head: [['Producto', 'Cantidad', 'Precio Unitario', 'Subtotal']],
    body: tableData,
    theme: 'grid',
    headStyles: {
      fillColor: [0, 0, 0],
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
      halign: 'left'
    },
    bodyStyles: {
      fontSize: 8,
      cellPadding: 2
    },
    columnStyles: {
      0: { halign: 'left', cellWidth: 'auto' },
      1: { halign: 'right', cellWidth: 25 },
      2: { halign: 'right', cellWidth: 30 },
      3: { halign: 'right', cellWidth: 30 }
    },
    margin: { left: margin, right: margin },
    didDrawPage: (data) => {
      // Actualizar posición Y después de la tabla
      yPos = data.cursor?.y || yPos;
    }
  });

  // Obtener la posición final después de la tabla
  const finalY = (doc as any).lastAutoTable.finalY || yPos;
  yPos = finalY + 8;

  // ========== TOTAL ==========
  const totalCompra = compra.detallesCompra?.reduce((sum, detalle) => {
    return sum + (Number(detalle.cantidad) || 0) * (Number(detalle.precioUnitario) || 0);
  }, 0) || 0;

  const totalProductos = compra.detallesCompra?.reduce((sum, detalle) => {
    return sum + (Number(detalle.cantidad) || 0);
  }, 0) || 0;

  // Fondo gris para el total
  doc.setFillColor(240, 240, 240);
  doc.rect(pageWidth - margin - 70, yPos - 3, 70, 15, 'F');

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(`Cantidad total de productos: ${totalProductos}`, pageWidth - margin - 65, yPos + 2);

  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(`TOTAL: $${totalCompra.toFixed(2)} MXN`, pageWidth - margin - 65, yPos + 8);

  // ========== OBSERVACIONES ==========
  if (compra.observaciones) {
    yPos += 20;

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.rect(margin, yPos, pageWidth - 2 * margin, 15);

    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text('OBSERVACIONES:', margin + 3, yPos + 5);

    doc.setFont('helvetica', 'normal');
    doc.text(compra.observaciones, margin + 3, yPos + 10, {
      maxWidth: pageWidth - 2 * margin - 6
    });
  }

  // Retornar el PDF como Blob
  return doc.output('blob');
};

// Función auxiliar para descargar el PDF
export const descargarPDFCompra = ({ compra, sucursalNombre }: PdfGeneratorOptions) => {
  const blob = generarPDFCompra({ compra, sucursalNombre });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const nombreArchivo = `Orden_Compra_${compra.id_compra?.toString().padStart(6, '0') || 'NA'}.pdf`;
  a.download = nombreArchivo;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};
