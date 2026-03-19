import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

interface ProductoCotizacion {
  id_producto: number;
  nombre: string;
  cantidad: number;
  precio: number;
}

interface CotizacionPdfOptions {
  cliente: string | { id_cliente: number; nombre: string; apellidos: string; email?: string; rfc?: string };
  fecha: string;
  id_sucursal?: number;
  productos: ProductoCotizacion[];
  descuento?: number;
  porcentaje_garantia?: number;
  aplica_garantia?: boolean;
  tipo_garantia?: string | null;
  observaciones?: string;
  sucursalNombre?: string;
  sucursalDireccion?: string;
  sucursalTelefono?: string;
  folio?: number;
  // Total final guardado (cuando se usa total manual, este valor tiene prioridad sobre el cálculo)
  totalFinal?: number;
}

export const generarPDFCotizacion = (options: CotizacionPdfOptions): Blob => {
  const {
    cliente,
    fecha,
    productos,
    descuento = 0,
    porcentaje_garantia = 0,
    aplica_garantia = false,
    tipo_garantia,
    observaciones,
    sucursalNombre = 'PROVEEDORA ELÉCTRICA',
    sucursalDireccion = 'Villaflores, Chiapas',
    sucursalTelefono = '',
    folio,
    totalFinal
  } = options;

  // Crear nuevo documento PDF en tamaño carta
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 15;
  let yPos = margin;

  // ========== NÚMERO DE FOLIO EN ESQUINA SUPERIOR DERECHA ==========
  if (folio) {
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text(`#${folio.toString().padStart(6, '0')}`, pageWidth - margin, yPos, { align: 'right' });
  }

  // ========== ENCABEZADO ==========
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(231, 76, 60); // Color rojo (#e74c3c)
  doc.text(sucursalNombre, pageWidth / 2, yPos, { align: 'center' });

  yPos += 6;
  doc.setFontSize(12);
  doc.setTextColor(39, 174, 96); // Color verde (#27ae60)

  yPos += 8;
  doc.setFontSize(18);
  doc.setTextColor(44, 62, 80); // Color gris oscuro (#2c3e50)
  doc.text('COTIZACIÓN', pageWidth / 2, yPos, { align: 'center' });

  yPos += 10;

  // ========== INFORMACIÓN DE LA COTIZACIÓN ==========
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(0, 0, 0);
  doc.text('INFORMACIÓN DE LA COTIZACIÓN', margin, yPos);

  // Información de la sucursal y fecha (columnas)
  const colRight = pageWidth / 2 + 5;
  yPos += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Sucursal: ${sucursalNombre}`, margin, yPos);

  // Parsear fecha sin conversión de zona horaria
  const [year, month, day] = fecha.split('T')[0].split('-');
  const fechaObj = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
  const fechaFormateada = fechaObj.toLocaleDateString('es-MX', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
  doc.text(`Fecha: ${fechaFormateada}`, colRight, yPos);

  yPos += 4;
  // Truncar dirección si es muy larga
  const direccionMaxWidth = (pageWidth / 2) - margin - 5;
  const direccionLineas = doc.splitTextToSize(direccionMaxWidth ? sucursalDireccion : '', direccionMaxWidth);
  doc.text(direccionLineas[0], margin, yPos);
  if (direccionLineas.length > 1) {
    yPos += 4;
    doc.text(direccionLineas[1], margin, yPos);
  }

  // Agregar teléfono si está disponible
  if (sucursalTelefono) {
    yPos += 4;
    doc.text(`Tel: ${sucursalTelefono}`, margin, yPos);
  }

  yPos += 8;

  // ========== INFORMACIÓN DEL CLIENTE ==========
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('CLIENTE', margin, yPos);
  yPos += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const clienteNombre = typeof cliente === 'string'
    ? cliente
    : `${cliente.nombre} ${cliente.apellidos}`;
  doc.text(`Nombre: ${clienteNombre}`, margin, yPos);

  if (typeof cliente === 'object' && cliente.email) {
    yPos += 4;
    doc.text(`Email: ${cliente.email}`, margin, yPos);
  }

  if (typeof cliente === 'object' && cliente.rfc) {
    doc.text(`RFC: ${cliente.rfc}`, colRight, yPos - (cliente.email ? 0 : 4));
  }

  yPos += 10;

  // ========== TABLA DE PRODUCTOS ==========
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('DETALLE DE PRODUCTOS', margin, yPos);
  yPos += 5;

  // Calcular totales
  let subtotal = 0;
  const tableData = productos.map((producto) => {
    const cantidad = Number(producto.cantidad) || 0;
    const precio = Number(producto.precio) || 0;
    const total = cantidad * precio;
    subtotal += total;

    return [
      producto.nombre,
      cantidad.toString(),
      `$${precio.toFixed(2)}`,
      `$${total.toFixed(2)}`
    ];
  });

  // Generar tabla con autoTable
  autoTable(doc, {
    startY: yPos,
    head: [['Producto', 'Cantidad', 'Precio Unitario', 'Subtotal']],
    body: tableData,
    theme: 'grid',
    headStyles: {
      fillColor: [0, 0, 0],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
      halign: 'left'
    },
    bodyStyles: {
      fontSize: 8,
      textColor: [0, 0, 0]
    },
    columnStyles: {
      0: { halign: 'left', cellWidth: 'auto' },
      1: { halign: 'center', cellWidth: 25 },
      2: { halign: 'right', cellWidth: 30 },
      3: { halign: 'right', cellWidth: 30 }
    },
    margin: { left: margin, right: margin },
    styles: {
      lineColor: [200, 200, 200],
      lineWidth: 0.1
    }
  });

  // Actualizar yPos después de la tabla
  const finalY = (doc as any).lastAutoTable.finalY || yPos + 20;
  yPos = finalY + 8;

  // ========== TOTAL ==========
  const rightColumnX = pageWidth - margin - 65;

  // Calcular el total final (aplicando descuentos internamente sin mostrarlos)
  if (porcentaje_garantia > 0) {
    subtotal -= (subtotal * porcentaje_garantia) / 100;
  }
  if (descuento > 0) {
    subtotal -= (subtotal * descuento) / 100;
  }

  // Usar totalFinal si está disponible (cuando se editó manualmente)
  const totalFinalNumero = (totalFinal !== undefined && totalFinal !== null) ? Number(totalFinal) : null;
  const totalMostrar = (totalFinalNumero !== null && !isNaN(totalFinalNumero)) ? totalFinalNumero : subtotal;

  // Desglose de IVA
  const subtotalSinIVA = totalMostrar / 1.16;
  const montoIVA = totalMostrar - subtotalSinIVA;

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('Subtotal (sin IVA):', rightColumnX, yPos);
  doc.text(`$${subtotalSinIVA.toFixed(2)}`, rightColumnX + 45, yPos, { align: 'right' });
  yPos += 5;

  doc.text('IVA (16%):', rightColumnX, yPos);
  doc.text(`$${montoIVA.toFixed(2)}`, rightColumnX + 45, yPos, { align: 'right' });
  yPos += 7;

  doc.setFillColor(240, 240, 240);
  doc.rect(rightColumnX - 2, yPos - 4, 67, 10, 'F');

  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL:', rightColumnX, yPos);
  doc.text(`$ ${totalMostrar.toFixed(2)} MXN`, rightColumnX + 45, yPos, { align: 'right' });

  yPos += 10;

  // ========== INFORMACIÓN ADICIONAL ==========
  if (aplica_garantia && tipo_garantia) {
    doc.setFont('helvetica', 'bold');
    doc.text('GARANTÍA', margin, yPos);
    yPos += 4;
    doc.setFont('helvetica', 'normal');
    doc.text(`Tipo: ${tipo_garantia}`, margin, yPos);
    yPos += 4;
  }

  // ========== OBSERVACIONES ==========
  if (observaciones) {
    yPos += 5;
    doc.setFontSize(8);

    // Calcular líneas del texto para ajustar la altura del recuadro
    doc.setFont('helvetica', 'normal');
    const obsMaxWidth = pageWidth - 2 * margin - 6;
    const obsLineas = doc.splitTextToSize(observaciones, obsMaxWidth);
    const lineHeight = 3.5; // Altura aprox. por línea a 8pt
    const paddingTop = 5; // Espacio para el título "OBSERVACIONES:"
    const paddingBottom = 4;
    const textBlockHeight = obsLineas.length * lineHeight;
    const rectHeight = paddingTop + textBlockHeight + paddingBottom;

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.rect(margin, yPos, pageWidth - 2 * margin, rectHeight);

    doc.setFont('helvetica', 'bold');
    doc.text('OBSERVACIONES:', margin + 3, yPos + 5);

    doc.setFont('helvetica', 'normal');
    doc.text(obsLineas, margin + 3, yPos + paddingTop + lineHeight, {
      maxWidth: obsMaxWidth
    });

    yPos += rectHeight + 5;
  }

  // ========== DATOS BANCARIOS ==========
  yPos += 8;
  const bankBoxWidth = pageWidth - 2 * margin;
  const bankBoxHeight = 38;

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.3);
  doc.rect(margin, yPos, bankBoxWidth, bankBoxHeight);

  // Título
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(0, 0, 0);
  doc.text('DATOS BANCARIOS', margin + 3, yPos + 5);

  // Datos
  const bankLabelX = margin + 3;
  const bankValueX = margin + 40;
  let bankY = yPos + 10;
  const bankLineH = 4.5;

  doc.setFontSize(7.5);
  const bankData = [
    { label: 'Nombre:', value: sucursalNombre },
  ];

  for (const item of bankData) {
    doc.setFont('helvetica', 'bold');
    doc.text(item.label, bankLabelX, bankY);
    doc.setFont('helvetica', 'normal');
    doc.text(item.value, bankValueX, bankY);
    bankY += bankLineH;
  }

  yPos += bankBoxHeight + 5;

  // ========== NOTA AL PIE ==========
  yPos += 5;
  doc.setFontSize(7);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(100, 100, 100);
  const notaPie = 'Los precios están sujeto a cambio sin previo aviso';
  doc.text(notaPie, pageWidth / 2, yPos, { align: 'center' });

  // Retornar el PDF como Blob
  return doc.output('blob');
};

// Función auxiliar para descargar el PDF
export const descargarPDFCotizacion = (options: CotizacionPdfOptions) => {
  const blob = generarPDFCotizacion(options);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const nombreArchivo = `Cotizacion_${options.folio?.toString().padStart(6, '0') || new Date().getTime()}.pdf`;
  a.download = nombreArchivo;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};
