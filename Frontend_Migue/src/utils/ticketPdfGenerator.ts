import jsPDF from 'jspdf';

interface MetodoPago {
  tipo_pago: string;
  monto: number;
  referencia?: string;
  notas?: string;
}

interface ProductoDetalle {
  nombre: string;
  cantidad: number;
  precio: number;
  total: number;
  fueModificado: boolean;
  precioOriginal: number;
}

interface TicketPdfOptions {
  folio: number;
  fecha: Date;
  /** Fecha de impresión (ahora). Si no se pasa, se usa la fecha actual al generar */
  fechaImpresion?: Date;
  clienteNombre: string;
  sucursalNombre: string;
  sucursalDireccion: string;
  sucursalTelefono?: string;
  productos: ProductoDetalle[];
  subtotalProductos: number;
  descuentoAplicado?: number;
  totalVentaFinal: number;
  metodosePago?: MetodoPago[];
  cambio?: number;
  observaciones?: string;
  metodoPagoTradicional?: string;
}

const formatearPrecio = (precio: any): string => {
  try {
    if (precio === null || precio === undefined || precio === '') {
      return '0.00';
    }
    const numero = Number(precio);
    if (isNaN(numero) || !isFinite(numero)) {
      return '0.00';
    }
    return numero.toFixed(2);
  } catch (error) {
    return '0.00';
  }
};

const formatearFechaMexico = (d: Date) =>
  d.toLocaleString('es-MX', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });

export const generarPDFTicket = (options: TicketPdfOptions): Blob => {
  const {
    folio,
    fecha,
    fechaImpresion = new Date(),
    clienteNombre,
    sucursalNombre,
    sucursalDireccion,
    sucursalTelefono,
    productos,
    subtotalProductos,
    descuentoAplicado = 0,
    totalVentaFinal,
    metodosePago,
    cambio,
    observaciones,
    metodoPagoTradicional = 'NO ESPECIFICADO'
  } = options;

  // Crear documento PDF tamaño ticket (58mm de ancho, altura automática)
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [58, 297] // ancho de ticket térmico estándar (58mm)
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 7; // Margen izquierdo amplio para evitar cortes en el borde izquierdo
  const centerX = margin + (pageWidth - 2 * margin) / 2; // Centro ajustado considerando márgenes
  let yPos = margin + 2;

  // ========== ENCABEZADO ==========
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(sucursalNombre, centerX, yPos, { align: 'center' });

  yPos += 6;
  doc.setFontSize(11);
  doc.text('NOTA DE VENTA', centerX, yPos, { align: 'center' });

  yPos += 2;
  doc.setLineWidth(0.5);
  doc.line(margin, yPos, pageWidth - margin, yPos);
  yPos += 4;

  // ========== INFORMACIÓN ==========
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(`FOLIO: ${folio}`, margin, yPos);

  yPos += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Fecha venta: ${formatearFechaMexico(fecha)}`, margin, yPos);
  yPos += 3.5;
  doc.text(`Fecha impresión: ${formatearFechaMexico(fechaImpresion)}`, margin, yPos);

  yPos += 4;
  doc.setFontSize(9);
  const sucursalLineas = doc.splitTextToSize(sucursalNombre, pageWidth - 2 * margin);
  sucursalLineas.forEach((linea: string) => {
    doc.text(linea, margin, yPos);
    yPos += 3.5;
  });

  if (sucursalTelefono) {
    doc.text(`Tel: ${sucursalTelefono}`, margin, yPos);
    yPos += 4;
  }

  yPos += 1;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('CLIENTE:', margin, yPos);
  yPos += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const clienteLineas = doc.splitTextToSize(clienteNombre, pageWidth - 2 * margin);
  clienteLineas.forEach((linea: string) => {
    doc.text(linea, margin, yPos);
    yPos += 3.5;
  });

  if (observaciones) {
    yPos += 1;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('OBSERVACIONES:', margin, yPos);
    yPos += 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const obsLineas = doc.splitTextToSize(observaciones, pageWidth - 2 * margin);
    obsLineas.forEach((linea: string) => {
      doc.text(linea, margin, yPos);
      yPos += 3.5;
    });
  }

  yPos += 2;
  doc.setLineWidth(0.5);
  doc.line(margin, yPos, pageWidth - margin, yPos);
  yPos += 4;

  // ========== PRODUCTOS ==========
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('PRODUCTOS', centerX, yPos, { align: 'center' });
  yPos += 4;

  doc.setFontSize(10);
  productos.forEach((producto) => {
    doc.setFont('helvetica', 'bold');
    const cant = `${Number(producto.cantidad).toFixed(0)}`;
    const total = `$${formatearPrecio(producto.total)}`;

    const lineaProducto = `${cant} - ${producto.nombre}`;

    // Calcular ancho disponible para el nombre del producto (dejando espacio para el total)
    const anchoTotal = 18; // Espacio para el precio (aumentado para evitar cortes)
    const anchoDisponible = pageWidth - 2 * margin - anchoTotal;

    // Dividir el texto si es muy largo
    const lineasProducto = doc.splitTextToSize(lineaProducto, anchoDisponible);

    // Primera línea con el total alineado a la derecha
    doc.text(lineasProducto[0], margin, yPos);
    doc.setFont('helvetica', 'bold');
    doc.text(total, pageWidth - margin, yPos, { align: 'right' });
    yPos += 4;

    // Líneas adicionales si el nombre es muy largo (sin total)
    doc.setFont('helvetica', 'normal');
    for (let i = 1; i < lineasProducto.length; i++) {
      doc.text(lineasProducto[i], margin, yPos);
      yPos += 4;
    }

    yPos += 2;
  });

  yPos += 1;
  doc.setLineWidth(0.5);
  doc.line(margin, yPos, pageWidth - margin, yPos);
  yPos += 4;

  // ========== MÉTODOS DE PAGO ==========
  if (metodosePago && metodosePago.length > 0) {
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('MÉTODOS DE PAGO', centerX, yPos, { align: 'center' });
    yPos += 5;

    doc.setFontSize(10);
    metodosePago.forEach((metodo) => {
      doc.setFont('helvetica', 'bold');
      doc.text(metodo.tipo_pago + ':', margin, yPos);
      doc.text(`$${formatearPrecio(metodo.monto)}`, pageWidth - margin, yPos, { align: 'right' });
      yPos += 4;

      if (metodo.referencia) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.text(`Ref: ${metodo.referencia}`, margin + 2, yPos);
        yPos += 3.5;
      }

      if (metodo.notas) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        const notasLineas = doc.splitTextToSize(metodo.notas, pageWidth - 2 * margin - 2);
        notasLineas.forEach((linea: string) => {
          doc.text(linea, margin + 2, yPos);
          yPos += 3.5;
        });
      }
    });

    yPos += 2;
    doc.setLineWidth(0.3);
    doc.line(margin, yPos, pageWidth - margin, yPos);
    yPos += 4;

    const totalPagado = metodosePago.reduce((sum, m) => sum + (Number(m.monto) || 0), 0);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('TOTAL PAGADO:', margin, yPos);
    doc.text(`$${formatearPrecio(totalPagado)}`, pageWidth - margin, yPos, { align: 'right' });
    yPos += 4.5;

    if (cambio && Number(cambio) > 0) {
      doc.text('CAMBIO:', margin, yPos);
      doc.text(`$${formatearPrecio(cambio)}`, pageWidth - margin, yPos, { align: 'right' });
      yPos += 4.5;
    }

    yPos += 1;
    doc.setLineWidth(0.5);
    doc.line(margin, yPos, pageWidth - margin, yPos);
    yPos += 4;
  }

  // ========== TOTALES ==========
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');

  doc.text('Subtotal:', margin, yPos);
  doc.text(`$${formatearPrecio(subtotalProductos)}`, pageWidth - margin, yPos, { align: 'right' });
  yPos += 4.5;

  if (descuentoAplicado > 0.01) {
    doc.text('Descuento:', margin, yPos);
    doc.text(`-$${formatearPrecio(descuentoAplicado)}`, pageWidth - margin, yPos, { align: 'right' });
    yPos += 4.5;
  }

  yPos += 1;
  doc.setLineWidth(0.8);
  doc.line(margin, yPos, pageWidth - margin, yPos);
  yPos += 4.5;

  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL:', margin, yPos);
  doc.text(`$${formatearPrecio(totalVentaFinal)}`, pageWidth - margin, yPos, { align: 'right' });
  yPos += 6;

  // Método de pago tradicional (si no hay métodos múltiples)
  if (!metodosePago || metodosePago.length === 0) {
    yPos += 1;
    doc.setLineWidth(0.3);
    doc.line(margin, yPos, pageWidth - margin, yPos);
    yPos += 3.5;
    doc.setFontSize(8);
    doc.text('MÉTODO DE PAGO:', centerX, yPos, { align: 'center' });
    yPos += 3.5;
    doc.text(metodoPagoTradicional, centerX, yPos, { align: 'center' });
    yPos += 4;
  }

  // ========== FOOTER ==========
  yPos += 2;
  doc.setLineWidth(0.5);
  doc.line(margin, yPos, pageWidth - margin, yPos);
  yPos += 4;

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('¡GRACIAS POR SU COMPRA!', centerX, yPos, { align: 'center' });
  yPos += 5;

  doc.setFontSize(8);
  doc.text(sucursalNombre, centerX, yPos, { align: 'center' });
  yPos += 3.5;
  doc.setFont('helvetica', 'normal');

  doc.setFontSize(7);
  doc.text(sucursalNombre, centerX, yPos, { align: 'center' });
  yPos += 3;

  const direccionLineas = doc.splitTextToSize(sucursalDireccion, pageWidth - 2 * margin);
  direccionLineas.forEach((linea: string) => {
    doc.text(linea, centerX, yPos, { align: 'center' });
    yPos += 2.5;
  });

  if (sucursalTelefono) {
    yPos += 0.5;
    doc.text(`Tel: ${sucursalTelefono}`, centerX, yPos, { align: 'center' });
    yPos += 3;
  }

  yPos += 1;
  doc.setFont('helvetica', 'bold');
  doc.text('ESTA NOTA SERÁ CONSIDERADA EN', centerX, yPos, { align: 'center' });
  yPos += 2.5;
  doc.text('LA VENTA GLOBAL DEL DÍA.', centerX, yPos, { align: 'center' });

  return doc.output('blob');
};

export const descargarPDFTicket = (options: TicketPdfOptions) => {
  const blob = generarPDFTicket(options);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const nombreArchivo = `Ticket_${options.folio.toString().padStart(6, '0')}.pdf`;
  a.download = nombreArchivo;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};
