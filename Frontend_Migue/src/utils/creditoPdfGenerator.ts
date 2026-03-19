import jsPDF from 'jspdf';
import { Credito, PagoCredito, ESTADO_LABELS } from '../types/credito';

interface CreditoPdfOptions {
  credito: Credito;
  /** Fecha de la venta (por defecto fecha_credito) */
  fechaVenta?: Date;
  /** Fecha de impresión (por defecto ahora) */
  fechaImpresion?: Date;
  sucursalNombre?: string;
  sucursalDireccion?: string;
  sucursalTelefono?: string;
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

const formatearFecha = (fecha: string): string => {
  try {
    const date = new Date(fecha);
    return date.toLocaleDateString('es-MX', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
  } catch {
    return fecha;
  }
};

const formatearFechaHora = (fecha: string): string => {
  try {
    const date = new Date(fecha);
      return date.toLocaleString('es-MX', {
        year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return fecha;
  }
};

export const generarPDFCredito = (options: CreditoPdfOptions): Blob => {
  const {
    credito,
    fechaVenta = new Date(credito.fecha_credito),
    fechaImpresion = new Date(),
    sucursalNombre = credito.ticket?.sucursal?.nombre || 'PROVEEDORA ELÉCTRICA',
    sucursalDireccion = '',
    sucursalTelefono = ''
  } = options;

  // Crear documento PDF tamaño ticket (58mm de ancho)
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [58, 297]
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 4;
  const centerX = pageWidth / 2;
  let yPos = margin + 2;

  // ========== ENCABEZADO ==========
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(sucursalNombre, centerX, yPos, { align: 'center' });

  yPos += 5;
  doc.setFontSize(10);
  doc.text('COMPROBANTE DE CREDITO', centerX, yPos, { align: 'center' });

  yPos += 2;
  doc.setLineWidth(0.5);
  doc.line(margin, yPos, pageWidth - margin, yPos);
  yPos += 4;

  // ========== INFORMACION DEL CREDITO ==========
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(`CREDITO #${credito.id}`, margin, yPos);

  yPos += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);

  // Fecha de venta y fecha de impresión (tamaño reducido para ajustar al ticket)
  doc.text(`Fecha venta: ${formatearFechaHora(fechaVenta.toISOString())}`, margin, yPos);
  yPos += 3;
  doc.text(`Fecha impresión: ${formatearFechaHora(fechaImpresion.toISOString())}`, margin, yPos);
  yPos += 3;

  // Fecha de vencimiento
  doc.setFont('helvetica', 'bold');
  doc.text(`Vence: ${formatearFecha(credito.fecha_vencimiento)}`, margin, yPos);
  doc.setFont('helvetica', 'normal');
  yPos += 3.5;

  // Estado
  const estadoLabel = ESTADO_LABELS[credito.estado] || credito.estado;
  doc.text(`Estado: ${estadoLabel.toUpperCase()}`, margin, yPos);
  yPos += 4;

  // Sucursal
  if (sucursalNombre) {
    doc.setFontSize(8);
    const sucursalLineas = doc.splitTextToSize(sucursalNombre, pageWidth - 2 * margin);
    sucursalLineas.forEach((linea: string) => {
      doc.text(linea, margin, yPos);
      yPos += 3;
    });
  }

  if (sucursalTelefono) {
    doc.text(`Tel: ${sucursalTelefono}`, margin, yPos);
    yPos += 3.5;
  }

  yPos += 1;
  doc.setLineWidth(0.3);
  doc.line(margin, yPos, pageWidth - margin, yPos);
  yPos += 4;

  // ========== CLIENTE ==========
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('CLIENTE:', margin, yPos);
  yPos += 3.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);

  const clienteNombre = `${credito.cliente?.nombre || ''} ${credito.cliente?.apellidos || ''}`.trim() || 'Sin nombre';
  const clienteLineas = doc.splitTextToSize(clienteNombre, pageWidth - 2 * margin);
  clienteLineas.forEach((linea: string) => {
    doc.text(linea, margin, yPos);
    yPos += 3;
  });

  if (credito.cliente?.rfc) {
    doc.text(`RFC: ${credito.cliente.rfc}`, margin, yPos);
    yPos += 3;
  }

  if (credito.cliente?.telefono) {
    doc.text(`Tel: ${credito.cliente.telefono}`, margin, yPos);
    yPos += 3;
  }

  yPos += 1;
  doc.setLineWidth(0.3);
  doc.line(margin, yPos, pageWidth - margin, yPos);
  yPos += 4;

  // ========== TICKET / VENTA ASOCIADA ==========
  if (credito.ticket) {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('DETALLE DE VENTA', centerX, yPos, { align: 'center' });
    yPos += 3.5;

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text(`Ticket #${credito.ticket_id}`, margin, yPos);
    if (credito.ticket.folio) {
      doc.text(`Folio: ${credito.ticket.folio}`, pageWidth - margin, yPos, { align: 'right' });
    }
    yPos += 4;

    // Productos
    if (credito.ticket.detalles && credito.ticket.detalles.length > 0) {
      doc.setFontSize(8);

      credito.ticket.detalles.forEach((detalle) => {
        const cantidad = Number(detalle.cantidad) || 1;
        const nombreProducto = detalle.producto?.nombre || 'Producto';
        const subtotal = Number(detalle.subtotal) || 0;

        doc.setFont('helvetica', 'bold');
        const lineaProducto = `${cantidad} x ${nombreProducto}`;

        // Calcular ancho disponible
        const anchoTotal = 15;
        const anchoDisponible = pageWidth - 2 * margin - anchoTotal;
        const lineasProducto = doc.splitTextToSize(lineaProducto, anchoDisponible);

        // Primera linea con subtotal
        doc.text(lineasProducto[0], margin, yPos);
        doc.text(`$${formatearPrecio(subtotal)}`, pageWidth - margin, yPos, { align: 'right' });
        yPos += 3.5;

        // Lineas adicionales
        doc.setFont('helvetica', 'normal');
        for (let i = 1; i < lineasProducto.length; i++) {
          doc.text(lineasProducto[i], margin, yPos);
          yPos += 3;
        }
      });
    }
  }

  yPos += 1;
  doc.setLineWidth(0.3);
  doc.line(margin, yPos, pageWidth - margin, yPos);
  yPos += 4;

  // ========== MONTOS ==========
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');

  // Total del credito
  doc.text('Total del credito:', margin, yPos);
  doc.text(`$${formatearPrecio(credito.total)}`, pageWidth - margin, yPos, { align: 'right' });
  yPos += 4;

  // Abonado (total - saldo)
  const abonado = Number(credito.total) - Number(credito.saldo);
  if (abonado > 0) {
    doc.text('Total abonado:', margin, yPos);
    doc.setTextColor(0, 128, 0); // Verde
    doc.text(`-$${formatearPrecio(abonado)}`, pageWidth - margin, yPos, { align: 'right' });
    doc.setTextColor(0, 0, 0); // Negro
    yPos += 4;
  }

  yPos += 1;
  doc.setLineWidth(0.8);
  doc.line(margin, yPos, pageWidth - margin, yPos);
  yPos += 4;

  // Saldo pendiente - en dos lineas para que quepa bien
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('SALDO PENDIENTE:', centerX, yPos, { align: 'center' });
  yPos += 4;

  doc.setFontSize(12);
  if (Number(credito.saldo) > 0) {
    doc.setTextColor(255, 0, 0); // Rojo
  } else {
    doc.setTextColor(0, 128, 0); // Verde
  }
  doc.text(`$${formatearPrecio(credito.saldo)}`, centerX, yPos, { align: 'center' });
  doc.setTextColor(0, 0, 0); // Negro
  yPos += 5;

  // ========== HISTORIAL DE PAGOS ==========
  if (credito.pagos && credito.pagos.length > 0) {
    yPos += 1;
    doc.setLineWidth(0.3);
    doc.line(margin, yPos, pageWidth - margin, yPos);
    yPos += 4;

    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('HISTORIAL DE ABONOS', centerX, yPos, { align: 'center' });
    yPos += 4;

    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');

    credito.pagos.forEach((pago: PagoCredito, index: number) => {
      // Fecha y monto
      doc.setFont('helvetica', 'bold');
      doc.text(`${index + 1}. ${formatearFecha(pago.fecha_pago)}`, margin, yPos);
      doc.text(`$${formatearPrecio(pago.monto)}`, pageWidth - margin, yPos, { align: 'right' });
      yPos += 3;

      // Metodo de pago
      doc.setFont('helvetica', 'normal');
      doc.text(`   ${pago.metodo_pago}`, margin, yPos);
      yPos += 3;

      // Referencia si existe
      if (pago.referencia) {
        doc.text(`   Ref: ${pago.referencia}`, margin, yPos);
        yPos += 3;
      }

      yPos += 1;
    });
  }

  // ========== FOOTER ==========
  yPos += 2;
  doc.setLineWidth(0.5);
  doc.line(margin, yPos, pageWidth - margin, yPos);
  yPos += 4;

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');

  if (Number(credito.saldo) <= 0) {
    doc.text('CREDITO LIQUIDADO', centerX, yPos, { align: 'center' });
    yPos += 4;
    doc.setFont('helvetica', 'normal');
    doc.text('Gracias por su pago', centerX, yPos, { align: 'center' });
  } else {
    doc.text('FAVOR DE LIQUIDAR', centerX, yPos, { align: 'center' });
    yPos += 3;
    doc.text('ANTES DEL VENCIMIENTO', centerX, yPos, { align: 'center' });
    yPos += 4;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text(`Fecha limite: ${formatearFecha(credito.fecha_vencimiento)}`, centerX, yPos, { align: 'center' });
  }

  yPos += 5;
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.text(sucursalNombre, centerX, yPos, { align: 'center' });
  yPos += 3;

  if (sucursalNombre) {
    doc.text(sucursalNombre, centerX, yPos, { align: 'center' });
    yPos += 2.5;
  }

  if (sucursalDireccion) {
    const direccionLineas = doc.splitTextToSize(sucursalDireccion, pageWidth - 2 * margin);
    direccionLineas.forEach((linea: string) => {
      doc.text(linea, centerX, yPos, { align: 'center' });
      yPos += 2.5;
    });
  }

  if (sucursalTelefono) {
    doc.text(`Tel: ${sucursalTelefono}`, centerX, yPos, { align: 'center' });
    yPos += 3;
  }

  yPos += 2;
  doc.setFontSize(6);
  doc.text('Este documento es un comprobante', centerX, yPos, { align: 'center' });
  yPos += 2.5;
  doc.text('de credito otorgado.', centerX, yPos, { align: 'center' });

  return doc.output('blob');
};

export const descargarPDFCredito = (options: CreditoPdfOptions) => {
  const blob = generarPDFCredito(options);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const nombreArchivo = `Comprobante_Credito_${options.credito.id}.pdf`;
  a.download = nombreArchivo;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

export const abrirPDFCredito = (options: CreditoPdfOptions) => {
  const blob = generarPDFCredito(options);
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank');
  // Limpiar URL despues de un tiempo
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};
