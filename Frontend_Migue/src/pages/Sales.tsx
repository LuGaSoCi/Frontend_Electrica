import React, { useState, useEffect, useRef, useCallback } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import {
  getVentasEfectivo,
  createVenta, 
  updateVenta,
  deleteVenta,
  cancelarVentaSimple,
  restaurarVenta,
  Venta,
} from "../services/ventasService";
import { getProductos, Producto } from "../services/productosService";
import { getSucursales } from "../services/sucursalesService";
import api from "../config/api";
import { getCreditos } from "../services/creditosService";
import { useAuth } from "../hooks/useAuth";

import { showSuccess, showError, showWarning, showConfirm, showInfo } from '../utils/sweetAlert';
import Swal from 'sweetalert2';
import { FacturacionGlobalModal } from '../components/FacturacionGlobalModal';
import { ClienteSearchSelect } from '../components/common/ClienteSearchSelect';
import { generarPDFCotizacion } from '../utils/cotizacionesPdfGenerator';
import { generarPDFTicket } from '../utils/ticketPdfGenerator';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import logoImage from '../assets/logo.jpeg';

// FUNCIÓN HELPER: Obtener fecha en formato YYYY-MM-DD (hora local del servidor/sistema)
const getFechaMexico = (): string => {
  return new Date().toLocaleDateString("en-CA");
};

// FUNCIÓN HELPER: Obtener timestamp ISO (UTC / hora del servidor)
const getTimestampMexico = (): string => {
  return new Date().toISOString();
};

// FUNCIÓN HELPER: Obtener objeto Date (hora actual del servidor/sistema)
const getDateMexico = (): Date => {
  return new Date();
};

// FUNCIÓN HELPER: Convertir cualquier fecha a formato YYYY-MM-DD (hora local del servidor/sistema)
const convertirFechaMexico = (fecha: Date | string): string => {
  try {
    const fechaObj = typeof fecha === 'string' ? new Date(fecha) : fecha;
    return fechaObj.toLocaleDateString('en-CA');
  } catch (error) {
    console.error('[REPORTE] Error convirtiendo fecha:', error, fecha);
    if (typeof fecha === 'string') {
      const match = fecha.match(/(\d{4}-\d{2}-\d{2})/);
      return match ? match[1] : new Date().toISOString().split('T')[0];
    }
    return new Date().toISOString().split('T')[0];
  }
};

/** Extrae la fecha YYYY-MM-DD tal como viene del backend (sin conversión a hora local).
 *  Usar al filtrar abonos/pagos para que el día coincida con el que devuelve la BD. */
const extraerFechaYMD = (fecha: string | Date): string => {
  if (typeof fecha === 'string') {
    const match = fecha.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
  }
  return convertirFechaMexico(fecha);
};

// Catálogo de Uso CFDI (para facturas/ingresos). Nota: NO incluye CP01/CN01 (son para pagos/nómina).
const USOS_CFDI_FACTURA = [
  { value: 'G01', label: 'G01 - Adquisición de mercancías' },
  { value: 'G02', label: 'G02 - Devoluciones, descuentos o bonificaciones' },
  { value: 'G03', label: 'G03 - Gastos en general' },
  { value: 'I01', label: 'I01 - Construcciones' },
  { value: 'I02', label: 'I02 - Mobilario y equipo de oficina por inversiones' },
  { value: 'I03', label: 'I03 - Equipo de transporte' },
  { value: 'I04', label: 'I04 - Equipo de cómputo y accesorios' },
  { value: 'I05', label: 'I05 - Dados, troqueles, moldes, matrices y herramental' },
  { value: 'I06', label: 'I06 - Comunicaciones telefónicas' },
  { value: 'I07', label: 'I07 - Comunicaciones satelitales' },
  { value: 'I08', label: 'I08 - Otra maquinaria y equipo' },
  { value: 'D01', label: 'D01 - Honorarios médicos, dentales y gastos hospitalarios' },
  { value: 'D02', label: 'D02 - Gastos médicos por incapacidad o discapacidad' },
  { value: 'D03', label: 'D03 - Gastos funerales' },
  { value: 'D04', label: 'D04 - Donativos' },
  { value: 'D05', label: 'D05 - Intereses reales efectivamente pagados por créditos hipotecarios' },
  { value: 'D06', label: 'D06 - Aportaciones voluntarias al SAR' },
  { value: 'D07', label: 'D07 - Primas por seguros de gastos médicos' },
  { value: 'D08', label: 'D08 - Gastos de transportación escolar obligatoria' },
  { value: 'D09', label: 'D09 - Depósitos en cuentas para el ahorro' },
  { value: 'D10', label: 'D10 - Pagos por servicios educativos' },
  { value: 'S01', label: 'S01 - Sin efectos fiscales' },
  { value: 'P01', label: 'P01 - Por definir' },
];

interface Cliente {
  id_cliente: number;
  nombre: string;
  apellidos: string;
  email: string;
  email2?: string;
  email3?: string;
  telefono?: string;
    rfc: string;
  razons: string;
  usocfdi: string;
  regimen: string;
  numregidtrib?: string;

  calle: string;
  numero_exterior: string;
  numero_interior?: string;
  colonia: string;
  ciudad: string;
  delegacion: string;
  localidad?: string;
  estado: string;
  codpos: string;
  pais: string;

  activo: boolean;
  es_mayorista?: boolean; // NUEVO: Indica si el cliente es mayorista

  // Campos de sincronización con Factura.com
  factura_com_uid?: string;
  factura_com_synced?: boolean;
  factura_com_sync_date?: Date;
}

interface ClienteCreate {
  nombre: string;
  apellidos: string;
  email: string;
  email2?: string;
  email3?: string;
  telefono?: string;
  rfc: string;
  razons: string;
  usocfdi: string;
  regimen: string;
  numregidtrib?: string;
  calle: string;
  numero_exterior: string;
  numero_interior?: string;
  colonia: string;
  ciudad: string;
  delegacion: string;
  localidad?: string;
  estado: string;
  codpos: string;
  pais: string;
}

// Tipo extendido para el formulario que incluye campos adicionales no enviados al backend
interface ClienteFormData extends ClienteCreate {
  forma_pago_preferida?: string;
  metodo_pago_preferido?: string;
  notas?: string;
}

interface MetodoPago {
  id: string;
  id_tipo_pago: number;
  tipo_pago: string;
  monto: number;
  referencia?: string;
  notas?: string;
}

interface PagoMultiple {
  metodos_pago: MetodoPago[];
  total_pagado: number;
  cambio: number;
  faltante: number;
}

// Reutiliza las interfaces existentes importadas
interface TipoPago {
  id_tipo_pago: number;
  tipo: string;
}


// Extender la interfaz Venta para incluir lo que realmente contiene
interface ExtendedVenta extends Omit<Venta, 'id_venta' | 'id_sucursal' | 'id_tipo_pago' | 'cliente' | 'fecha' | 'estado' | 'total' | 'detalles' | 'observaciones'> {
  folio: number;
  id_venta?: number;
  cliente:
    | {
        id_cliente: number;
        nombre: string;
        apellidos: string;
        email?: string;
        rfc?: string;
      }
    | string;
  fecha: string;
  estado?: "pendiente" | "completada" | "cancelada" | "cotizacion";
  total: number;
  detalles?: {
    id_detalle_venta?: number;
    id_producto: number;
    cantidad: number;
    precio_unitario: number;
    subtotal?: number;
    producto?: {
      id_producto: number;
      nombre: string;
      descripcion?: string;
      precio_venta: number;
      cliente_frecuente?: boolean;
      descuento?: number;
      total_manual?: number;
    };
  }[];
  productos?: {
    id_producto: number;
    nombre: string;
    cantidad: number;
    precio: number;
  }[];
  id_sucursal?: number;
  id_tipo_pago?: number;
  observaciones?: string;
  sucursal?: {
    id_sucursal: number;
    nombre: string;
  };
  tipoPago?: {
    id_tipo_pago: number;
    tipo: string;
  };
  // Nuevos campos para auditoría
  cambios_realizados?: string[];
  notificacion_admin?: boolean;


  metodos_pago?: {
    id: string;
    id_tipo_pago: number;
    tipo_pago: string;
    monto: number;
    referencia?: string;
    notas?: string;
  }[];
  total_pagado?: number;
  cambio_entregado?: number;

  // NUEVO: Campos para garantía
  aplica_garantia?: boolean;
  porcentaje_garantia?: number;
  descuento_garantia?: number;
  observaciones_garantia?: string;
}

// Item de abono para el reporte (pago a crédito en el rango de fechas)
interface AbonoReporteItem {
  id: number;
  credito_id: number;
  monto: number;
  metodo_pago: string;
  fecha_pago: string;
  cliente_nombre?: string;
  ticket_folio?: string | number;
}

// Interfaz para el reporte
interface ReporteData {
  modo: "single" | "range" | "multiple" | string;
  fechas: string[];
  fechaInicio: string;
  fechaFin: string;
  sucursal?: {
    id_sucursal: number;
    nombre: string;
  } | null;
  vendedor?: {
    nombre?: string;
    apellidos?: string;
  } | null;
  ventas: ExtendedVenta[];
  ventasPorFecha: { [fecha: string]: ExtendedVenta[] };
  /** Abonos a créditos por fecha (fecha YYYY-MM-DD -> lista de abonos) */
  abonosPorFecha?: { [fecha: string]: AbonoReporteItem[] };
  /** Abonos agrupados por método de pago (para tablas de detalle en el reporte) */
  abonosDetallePorTipoPago?: { [tipo: string]: AbonoReporteItem[] };
  /** Suma de todos los abonos en el rango del reporte */
  totalAbonos?: number;
  estadisticasGenerales: {
    cantidadVentas: number;
    cantidadCotizaciones: number;
    totalVentasReal: number;
    ticketPromedio: number;
    totalVentasEsperado: number;
    totalDescuentos: number;
    porcentajeDescuento: number;
    /** Suma de abonos a créditos en el periodo */
    totalAbonos?: number;
    /** totalVentasReal + totalAbonos */
    totalIngresos?: number;
    promedioVentasPorDia?: number;
    promedioTotalPorDia?: number;
    diasAnalizados?: number;
    fechaConMasVentas?: {
      fecha: string;
      cantidad: number;
    };
    fechaConMayorTotal?: {
      fecha: string;
      total: number;
    };
    ventasPorEstado?: { [key: string]: number };
    ventasPorTipoPago?: { [key: string]: number };
    ventasCanceladasPorTipoPago?: { [key: string]: number };
    montosCanceladosPorTipoPago?: { [key: string]: number };
    /** Montos por tipo de pago en abonos (para desglose) */
    abonosPorTipoPago?: { [key: string]: number };
  };
  estadisticasPorFecha: {
    [fecha: string]: {
      cantidadVentas: number;
      cantidadCotizaciones: number;
      totalVentasReal: number;
      ticketPromedio: number;
    };
  };
  generado: string;
}

// AGREGAR ESTAS INTERFACES DESPUÉS DE LAS EXISTENTES
interface MotivoCancelacion {
  id: string;
  descripcion: string;
  requiere_autorizacion: boolean;
}


// Función para obtener clientes del backend
const getClientes = async (): Promise<Cliente[]> => {
  try {
    const response = await api.get("/clientes");
    return response.data;
  } catch (error) {
    console.error("Error al obtener clientes:", error);
    throw new Error("No se pudieron cargar los clientes.");
  }
};

// Función para notificar cambios al admin
const notificarCambiosAdmin = async (
  ventaId: number,
  cambios: string[],
  tipoNotificacion: string
) => {
  try {
    await api.post("/admin/notificaciones", {
      venta_id: ventaId,
      cambios: cambios,
      tipo: tipoNotificacion,
      fecha: getTimestampMexico(),
      mensaje: `Se realizaron cambios en la venta ${ventaId}: ${cambios.join(
        ", "
      )}`,
    });
  } catch (error) {
    console.error("Error al notificar al admin:", error);
  }
};

const getTiposPago = async (): Promise<TipoPago[]> => {
  try {
    const response = await api.get("/tipos-pago");
    return response.data;
  } catch (error) {
    console.error("Error al obtener tipos de pago:", error);
    return [
      { id_tipo_pago: 1, tipo: "Efectivo" },
      { id_tipo_pago: 2, tipo: "Tarjeta" },
      { id_tipo_pago: 3, tipo: "Transferencia" },
    ];
  }
};

interface SaleFormData {
  cliente: string;
  fecha: string;
  estado: "pendiente" | "completada" | "cancelada" | "cotizacion";
  productos: {
    id_producto: number;
    nombre: string;
    cantidad: number;
    precio: number;
  }[];
}
// Modificar el esquema de validación Yup
const schema = yup.object().shape({
  cliente: yup.string().required("El cliente es requerido"),
  fecha: yup
    .string()
    .required("La fecha es requerida")
    .test(
      "fecha-no-pasada",
      "No se pueden registrar ventas con fechas pasadas",
      function (value) {
        // CORRECCIÓN: Permitir fechas pasadas para cotizaciones
        const { parent } = this;
        const esCotizacion = parent.estado === "cotizacion";

        if (!value || esCotizacion) return true;

        // Solo validar fechas para ventas normales
        const todayString = getFechaMexico();

        return value >= todayString;
      }
    ),

  // CORRECCIÓN: Incluir 'cotizacion' en los estados válidos
  estado: yup
    .mixed<"pendiente" | "completada" | "cancelada" | "cotizacion">()
    .required("El estado es requerido")
    .oneOf(
      ["pendiente", "completada", "cancelada", "cotizacion"],
      "Estado no válido"
    ),
  productos: yup
    .array()
    .of(
      yup.object().shape({
        id_producto: yup.number().required("El producto es requerido"),
        nombre: yup.string().required("El nombre del producto es requerido"),
        cantidad: yup
          .number()
          .required("La cantidad es requerida")
          .min(1, "La cantidad debe ser mayor a 0"),
        precio: yup
          .number()
          .required("El precio es requerido")
          .min(0, "El precio no puede ser negativo"),
      })
    )
    .min(1, "Debe agregar al menos un producto")
    .required("Los productos son requeridos"),
});

export default function Sales() {
  const { isAdmin, user } = useAuth();

  // Estados
  const [clienteFrecuente, setClienteFrecuente] = useState<boolean>(false);
  const [descuento, setDescuento] = useState<number>(0);
  const [totalConDescuento, setTotalConDescuento] = useState<number>(0);
  const [totalSinIVA, setTotalSinIVA] = useState<number>(0);
  const [montoIVA, setMontoIVA] = useState<number>(0);
  const [sales, setSales] = useState<ExtendedVenta[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [sucursales, setSucursales] = useState<any[]>([]);
  const [tiposPago, setTiposPago] = useState<TipoPago[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showClienteModal, setShowClienteModal] = useState(false);
  const [clienteEditando, setClienteEditando] = useState<Cliente | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sucursalFilter, setSucursalFilter] = useState<string>("all");
  // Orden de la tabla de ventas (columna y dirección)
  const [tableSortBy, setTableSortBy] = useState<string>("ticket");
  const [tableSortOrder, setTableSortOrder] = useState<'asc' | 'desc'>("desc");
  // Filtros de fecha (solo frontend) para la lista de ventas
  const [filtroFechaVentaPreset, setFiltroFechaVentaPreset] = useState<string>("");
  const [filtroFechaVentaInicio, setFiltroFechaVentaInicio] = useState<string>("");
  const [filtroFechaVentaFin, setFiltroFechaVentaFin] = useState<string>("");
  const [selectedSale, setSelectedSale] = useState<ExtendedVenta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [total, setTotal] = useState<number>(0);
  const [productosPorSucursal, setProductosPorSucursal] = useState<Producto[]>(
    []
  );


  const [totalManual, setTotalManual] = useState<string>("");
  const [aplicarTotalManual, setAplicarTotalManual] = useState<boolean>(false);

  const [selectedSucursal, setSelectedSucursal] = useState<number | null>(null);
  const [selectedTipoPago, setSelectedTipoPago] = useState<number>(0);
  const [observaciones, setObservaciones] = useState<string>("");
  // Estados para manejar ventanas emergentes bloqueadas
  const [showPopupWarning, setShowPopupWarning] = useState(false);
  const [cotizacionHtmlContent, setCotizacionHtmlContent] = useState("");
  const [showCotizacionesModal, setShowCotizacionesModal] = useState(false);
  const [cotizaciones, setCotizaciones] = useState<ExtendedVenta[]>([]);
  const [loadingCotizaciones, setLoadingCotizaciones] = useState(false);

  // Estados para modal de vista previa de PDF de cotización
  const [showCotizacionPdfModal, setShowCotizacionPdfModal] = useState(false);
  const [cotizacionPdfUrl, setCotizacionPdfUrl] = useState<string | null>(null);
  const [loadingCotizacionPdf, setLoadingCotizacionPdf] = useState(false);
  const [currentCotizacionData, setCurrentCotizacionData] = useState<any>(null);

  // Estados para modal de vista previa de PDF de ticket
  const [showTicketPdfModal, setShowTicketPdfModal] = useState(false);
  const [ticketPdfUrl, setTicketPdfUrl] = useState<string | null>(null);
  const [loadingTicketPdf, setLoadingTicketPdf] = useState(false);
  const [currentTicketData, setCurrentTicketData] = useState<ExtendedVenta | null>(null);

  // NUEVOS ESTADOS PARA LAS MEJORAS
  const [showProductModal, setShowProductModal] = useState(false);
  const [productSearchTerm, setProductSearchTerm] = useState("");
  const [activeProductRowIndex, setActiveProductRowIndex] =
    useState<number>(-1);
  const [cambiosRealizados, setCambiosRealizados] = useState<string[]>([]);
  const [esCotizacion, setEsCotizacion] = useState<boolean>(false);
  const [sucursalVendedor, setSucursalVendedor] = useState<number | null>(null);
  const [showReportsModal, setShowReportsModal] = useState(false);
  const [reportDate, setReportDate] = useState(getFechaMexico());
  const [generatingReport, setGeneratingReport] = useState(false);
  const [reportData, setReportData] = useState<ReporteData | null>(null);
  const [reportSucursalFilter, setReportSucursalFilter] = useState<string>("");
  const [analisisFinancieroExpanded, setAnalisisFinancieroExpanded] = useState(true);
  const [reportPdfUrl, setReportPdfUrl] = useState<string | null>(null);
  const [showReportPdfViewer, setShowReportPdfViewer] = useState(false);
  const [reportCardsOpen, setReportCardsOpen] = useState<{ ventasTipoPago: boolean; ventasEstado: boolean; abonos: boolean }>({ ventasTipoPago: true, ventasEstado: true, abonos: true });
  
  // Estados para modal de cancelaciones
  const [showCancelacionesModal, setShowCancelacionesModal] = useState<boolean>(false);
  const [ventasEfectivo, setVentasEfectivo] = useState<ExtendedVenta[]>([]);
  const [loadingVentasEfectivo, setLoadingVentasEfectivo] = useState<boolean>(false);
  const [conEfectosFiscales, setConEfectosFiscales] = useState<boolean>(true); // true = tipo A, false = tipo B


  const [descuentoPersonalizado, setDescuentoPersonalizado] =
    useState<number>(0);
  const [usarDescuentoPersonalizado, setUsarDescuentoPersonalizado] =
    useState<boolean>(false);
  
  // Estados para modal de verificación de clientes Factura.com
  const [showClienteFacturaModal, setShowClienteFacturaModal] = useState(false);
  const [ventaParaFacturar, setVentaParaFacturar] = useState<ExtendedVenta | null>(null);
  const [clientesFactura, setClientesFactura] = useState<any[]>([]);
  const [loadingClientesFactura, setLoadingClientesFactura] = useState(false);
  const [filtroRFC, setFiltroRFC] = useState<string>("");
  const [clienteSeleccionado, setClienteSeleccionado] = useState<any | null>(null);
  const [usoCfdiSeleccionado, setUsoCfdiSeleccionado] = useState<string>('G03');
  const [modoFacturacion, setModoFacturacion] = useState<'normal' | 'postGlobal'>('normal');
  // Ref para rastrear si el modal ya fue inicializado (evita resetear cuando se añaden productos)
  const modalInicializadoRef = useRef(false);
  // Ref para rastrear el selectedSale anterior y detectar cambios
  const prevSelectedSaleRef = useRef<ExtendedVenta | null>(null);

  // Estados para sistema de garantías
  const [aplicaGarantia, setAplicaGarantia] = useState<boolean>(false);
  const [tipoGarantia, setTipoGarantia] = useState<string>("DEFECTO_FABRICA");
  const [porcentajeGarantia, setPorcentajeGarantia] = useState<number>(0);
  const [folioVentaOriginal, setFolioVentaOriginal] = useState<string>("");
  const [observacionesGarantia, setObservacionesGarantia] = useState<string>("");

  // Estado para casilla Reembolsable (tipo_venta 'A' o 'B' se deriva de este en el payload)
  const [reembolsable, setReembolsable] = useState<boolean>(false);

  const [ventasConMetodosPago, setVentasConMetodosPago] = useState<
    Map<
      number,
      {
        metodos_pago: MetodoPago[];
        total_pagado: number;
        cambio: number;
      }
    >
  >(new Map());

// Reemplazar tu initialClienteForm con este completo:
const initialClienteForm: ClienteFormData = {
  // Datos básicos
  nombre: "",
  apellidos: "",
  email: "",
  email2: "",
  email3: "",
  telefono: "",
  // Datos fiscales
  rfc: "",
  razons: "",
  usocfdi: "",
  regimen: "601",
  numregidtrib: "",
  // Dirección
  calle: "",
  numero_exterior: "",
  numero_interior: "",
  colonia: "",
  ciudad: "",
  delegacion: "",
  localidad: "",
  estado: "",
  codpos: "",
  pais: "MEX"
};

const [clienteForm, setClienteForm] = useState<ClienteFormData>(initialClienteForm);
  const [clienteFormErrors, setClienteFormErrors] = useState<
    Partial<ClienteCreate>
  >({});
  const [creatingCliente, setCreatingCliente] = useState(false);
  const [esEmpresaCliente, setEsEmpresaCliente] = useState(false);

  const [reportMode, setReportMode] = useState("single"); // 'single', 'range', 'multiple'
  const [reportDateRange, setReportDateRange] = useState({
    start: getFechaMexico(),
    end: getFechaMexico(),
  });
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [tempDate, setTempDate] = useState("");

  const {
    register,
    handleSubmit,
    reset,
    control,
    watch,
    setValue,
    formState: { errors },
  } = useForm<SaleFormData>({
    resolver: yupResolver(schema) as any,
    defaultValues: {
      cliente: "",
      fecha: getFechaMexico(),
      estado: "pendiente",
      productos: [{ id_producto: 0, nombre: "", cantidad: 1, precio: 0 }],
    },
  });

  const [pagoMultiple, setPagoMultiple] = useState<PagoMultiple>({
    metodos_pago: [],
    total_pagado: 0,
    cambio: 0,
    faltante: 0,
  });

  // NUEVOS ESTADOS PARA CANCELACIONES - AGREGAR AQUÍ
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [ventaACancelar, setVentaACancelar] = useState<ExtendedVenta | null>(
    null
  );
  const [motivosCancelacion] = useState<MotivoCancelacion[]>([
    {
      id: "ERROR_CAPTURA",
      descripcion: "Error en la captura de datos",
      requiere_autorizacion: false,
    },
    {
      id: "CLIENTE_DESISTE",
      descripcion: "Cliente desiste de la compra",
      requiere_autorizacion: false,
    },
    {
      id: "PRODUCTO_AGOTADO",
      descripcion: "Producto agotado después de venta",
      requiere_autorizacion: false,
    },
    {
      id: "ERROR_PRECIO",
      descripcion: "Error en precio registrado",
      requiere_autorizacion: true,
    },
    {
      id: "VENTA_DUPLICADA",
      descripcion: "Venta duplicada por error",
      requiere_autorizacion: false,
    },
    {
      id: "PROBLEMA_PAGO",
      descripcion: "Problema con método de pago",
      requiere_autorizacion: false,
    },
    {
      id: "AJUSTE_FISCAL",
      descripcion: "Ajuste para cálculo fiscal/impuestos",
      requiere_autorizacion: true,
    },
    { id: "OTROS", descripcion: "Otros motivos", requiere_autorizacion: true },
  ]);

  const [cancelacionForm, setCancelacionForm] = useState({
    motivo_cancelacion: "",
    observaciones_cancelacion: "",
    password_autorizacion: "",
  });

  const [showPagoModal, setShowPagoModal] = useState(false);
  const [metodoPagoTemporal, setMetodoPagoTemporal] = useState({
    id_tipo_pago: 0,
    monto: 0,
    referencia: "",
    notas: "",
  });

  // Estado para facturación global
  const [showFacturacionGlobalModal, setShowFacturacionGlobalModal] = useState(false);
  

  const [preciosOriginales, setPreciosOriginales] = useState<
    Map<number, number>
  >(new Map());
  const [preciosModificados, setPreciosModificados] = useState<Set<number>>(
    new Set()
  );
  const [descuentoObligatorio, setDescuentoObligatorio] = useState<{
    activo: boolean;
    motivo: string;
    porcentaje: number;
  }>({ activo: false, motivo: "", porcentaje: 0 });

  const precioInputRefs = useRef<Record<number, HTMLInputElement>>({});

  // Estado local para los valores de los inputs de precio (evita pérdida de foco)
  const [precioInputValues, setPrecioInputValues] = useState<Record<number, string>>({});
  const [cantidadInputValues, setCantidadInputValues] = useState<Record<number, string>>({});

  const { fields, append, remove } = useFieldArray({
    control,
    name: "productos",
  });

  const resetearPreciosOriginales = () => {
    const productosActuales = watch("productos");

    productosActuales.forEach((producto, index) => {
      // Primero intentar obtener del Map de precios originales
      let precioOriginal = preciosOriginales.get(producto.id_producto);

      // Si no está en el Map, buscar el precio original del catálogo de productos
      if (precioOriginal === undefined || precioOriginal === null) {
        const productoOriginal = productos.find(p => p.id_producto === producto.id_producto);
        precioOriginal = Number(productoOriginal?.precio_venta) || 0;
      }

      // Restaurar el precio (incluso si es 0)
      if (precioOriginal !== undefined && precioOriginal !== null) {
        setValue(`productos.${index}.precio`, precioOriginal);
      }
    });

    // Limpiar valores locales de inputs de precio
    setPrecioInputValues({});
    setPreciosModificados(new Set());
    setDescuentoObligatorio({ activo: false, motivo: "", porcentaje: 0 });
    setClienteFrecuente(false);
    setDescuento(0);
  };

  // NUEVA FUNCIÓN: Validar precios modificados antes de enviar
  const validarPreciosModificados = async (): Promise<boolean> => {
    if (preciosModificados.size === 0) {
      return true; // No hay precios modificados
    }

    const mensaje = `¿Estás seguro de continuar?`;

    return await showConfirm(mensaje);
  };
  // NUEVA FUNCIÓN: Mostrar resumen visual de precios modificados
  const mostrarResumenPreciosModificados = () => {
    if (preciosModificados.size === 0) {
      return null;
    }

    const productosModificados = watch("productos")
      .filter((p) => preciosModificados.has(p.id_producto))
      .map((p) => ({
        ...p,
        precioOriginal: preciosOriginales.get(p.id_producto),
      }));

    return (
      <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
        <h4 className="font-medium text-yellow-800 mb-2">
          Precios Modificados ({productosModificados.length})
        </h4>
        <ul className="space-y-1">
          {productosModificados.map((producto) => (
            <li key={producto.id_producto} className="text-sm text-yellow-700">
              {producto.nombre}: ${producto.precioOriginal?.toFixed(2) || '0.00'} → ${Number(producto.precio || 0).toFixed(2)}
            </li>
          ))}
        </ul>
      </div>
    );
  };

  const productos_watch = watch("productos");


  useEffect(() => {
    if (tiposPago.length > 0 && metodoPagoTemporal.id_tipo_pago === 0) {
      setMetodoPagoTemporal((prev) => ({
        ...prev,
        id_tipo_pago: tiposPago[0].id_tipo_pago,
      }));
    }
  }, [tiposPago]);

  // Función para agregar un método de pago
  const agregarMetodoPago = async () => {
    if (metodoPagoTemporal.monto <= 0) {
      await showError("El monto debe ser mayor a 0");
      return;
    }

    const tipoPago = tiposPago.find(
      (t) => t.id_tipo_pago === metodoPagoTemporal.id_tipo_pago
    );
    if (!tipoPago) {
      await showError("Tipo de pago no válido");
      return;
    }

    const nuevoMetodo: MetodoPago = {
      id: Date.now().toString(),
      id_tipo_pago: metodoPagoTemporal.id_tipo_pago,
      tipo_pago: tipoPago.tipo,
      monto: metodoPagoTemporal.monto,
      referencia: metodoPagoTemporal.referencia || undefined,
      notas: metodoPagoTemporal.notas || undefined,
    };

    const nuevosMetodos = [...pagoMultiple.metodos_pago, nuevoMetodo];
    calcularTotalesPago(nuevosMetodos);

    // Limpiar formulario temporal
    setMetodoPagoTemporal({
      id_tipo_pago: tiposPago.length > 0 ? tiposPago[0].id_tipo_pago : 0,
      monto: 0,
      referencia: "",
      notas: "",
    });
  };

  // Función para eliminar un método de pago
  const eliminarMetodoPago = (id: string) => {
    const metodosActualizados = pagoMultiple.metodos_pago.filter(
      (m) => m.id !== id
    );
    calcularTotalesPago(metodosActualizados);
  };

  // Función para calcular totales de pago
  const calcularTotalesPago = (metodos: MetodoPago[]) => {
    const totalPagado = metodos.reduce((sum, metodo) => sum + metodo.monto, 0);
    // IMPORTANTE: Siempre usar totalConDescuento ya que incluye todos los descuentos aplicados
    const totalVenta = totalConDescuento;

    const faltante = Math.max(0, totalVenta - totalPagado);
    const cambio = Math.max(0, totalPagado - totalVenta);

    setPagoMultiple({
      metodos_pago: metodos,
      total_pagado: totalPagado,
      cambio: cambio,
      faltante: faltante,
    });

    // Actualizar el monto sugerido para el siguiente pago
    if (faltante > 0) {
      setMetodoPagoTemporal((prev) => ({
        ...prev,
        monto: Math.round(faltante * 100) / 100, // Redondear a 2 decimales
      }));
    }
  };

  // Función para resetear pagos múltiples
  const resetearPagosMultiples = () => {
    setPagoMultiple({
      metodos_pago: [],
      total_pagado: 0,
      cambio: 0,
      faltante: 0,
    });
    setMetodoPagoTemporal({
      id_tipo_pago: tiposPago.length > 0 ? tiposPago[0].id_tipo_pago : 0,
      monto: 0,
      referencia: "",
      notas: "",
    });
  };

  // Función para abrir modal de pagos
  const abrirModalPagos = async () => {
    // IMPORTANTE: Siempre usar totalConDescuento ya que incluye todos los descuentos aplicados
    const totalVenta = totalConDescuento;

    if (totalVenta <= 0) {
      await showError("No hay total válido para procesar el pago");
      return;
    }

    // Inicializar con el total completo como monto sugerido si no hay pagos previos
    if (pagoMultiple.metodos_pago.length === 0) {
      setMetodoPagoTemporal((prev) => ({
        ...prev,
        monto: Math.round(totalVenta * 100) / 100,
      }));
    }

    setShowPagoModal(true);
  };

  // Función para generar ticket con múltiples pagos:

  const generateTicketWithMultiplePayments = async (
    sale: ExtendedVenta,
    metodosePago?: MetodoPago[],
    cambio?: number
  ) => {
    // Abrir modal y mostrar loading
    setCurrentTicketData(sale);
    setShowTicketPdfModal(true);
    setLoadingTicketPdf(true);

    try {
      // Obtener información del cliente
      const clienteNombre =
        typeof sale.cliente === "object" && sale.cliente !== null
          ? sale.cliente.id_cliente === 0
            ? "PUBLICO EN GENERAL"
            : `${sale.cliente.nombre} ${sale.cliente.apellidos}`
          : String(sale.cliente || "PUBLICO EN GENERAL");

      // Obtener sucursal
      const sucursalInfo = sucursales.find(
        (s) => s.id_sucursal === sale.id_sucursal
      );
      const sucursalNombre = sucursalInfo?.nombre || "SUCURSAL NO ESPECIFICADA";
      const sucursalDireccion = sucursalInfo?.direccion || "DIRECCIÓN NO ESPECIFICADA";
      const sucursalTelefono = sucursalInfo?.telefono || "";

      // Calcular productos y totales
      let productosDetalle: any[] = [];
      let subtotalProductos = 0;

      // Procesamiento de detalles con validación de precios
      if (sale.detalles && Array.isArray(sale.detalles)) {
        productosDetalle = sale.detalles.map((detalle) => {
          const cantidad = Number(detalle.cantidad) || 0;
          const precio = Number(detalle.precio_unitario) || 0;
          const total = cantidad * precio;
          subtotalProductos += total;

          const productoOriginal = productos.find(
            (p) => p.id_producto === detalle.id_producto
          );

          let precioOriginal = 0;
          if (
            productoOriginal &&
            productoOriginal.precio_venta !== null &&
            productoOriginal.precio_venta !== undefined
          ) {
            const precioTemp = Number(productoOriginal.precio_venta);
            precioOriginal =
              isNaN(precioTemp) || !isFinite(precioTemp) ? 0 : precioTemp;
          }

          const fueModificado =
            precioOriginal > 0 && Math.abs(precioOriginal - precio) > 0.01;

          return {
            nombre: detalle.producto?.nombre || `PRODUCTO ${detalle.id_producto}`,
            cantidad,
            precio,
            total,
            fueModificado,
            precioOriginal,
          };
        });
      } else if (sale.productos && Array.isArray(sale.productos)) {
        productosDetalle = sale.productos.map((producto) => {
          const cantidad = Number(producto.cantidad) || 0;
          const precio = Number(producto.precio) || 0;
          const total = cantidad * precio;
          subtotalProductos += total;

          const productoOriginal = productos.find(
            (p) => p.id_producto === producto.id_producto
          );

          let precioOriginal = 0;
          if (
            productoOriginal &&
            productoOriginal.precio_venta !== null &&
            productoOriginal.precio_venta !== undefined
          ) {
            const precioTemp = Number(productoOriginal.precio_venta);
            precioOriginal =
              isNaN(precioTemp) || !isFinite(precioTemp) ? 0 : precioTemp;
          }

          const fueModificado =
            precioOriginal > 0 && Math.abs(precioOriginal - precio) > 0.01;

          return {
            nombre: producto.nombre,
            cantidad,
            precio,
            total,
            fueModificado,
            precioOriginal,
          };
        });
      }

      // El total de la venta SIEMPRE es el que viene del sistema
      const totalVentaFinal = Number(sale.total) || 0;

      const descuentoAplicado = Math.max(0, subtotalProductos - totalVentaFinal);

      // Método de pago tradicional (para ventas sin pagos múltiples)
      const metodoPagoTradicional =
        sale.tipoPago?.tipo?.toUpperCase() || "NO ESPECIFICADO";

      // Generar folio único basado en timestamp y ID de venta
      const folio: number = sale.folio ?? sale.id_venta ?? 0;

      // Limpiar observaciones si es una venta de casco o grupo
      const observacionesLimpias = sale.observaciones || '';

      // Generar PDF del ticket (fecha de venta + fecha de impresión)
      const blob = generarPDFTicket({
        folio,
        fecha: new Date(sale.fecha),
        fechaImpresion: getDateMexico(),
        clienteNombre,
        sucursalNombre,
        sucursalDireccion,
        sucursalTelefono,
        productos: productosDetalle,
        subtotalProductos,
        descuentoAplicado,
        totalVentaFinal,
        metodosePago,
        cambio,
        observaciones: observacionesLimpias,
        metodoPagoTradicional
      });

      // Crear URL del blob y mostrar en el modal
      const url = URL.createObjectURL(blob);
      setTicketPdfUrl((prevUrl) => {
        if (prevUrl) URL.revokeObjectURL(prevUrl);
        return url;
      });
    } catch (error) {
      console.error('Error al generar ticket PDF:', error);
      await showError('Error al generar el ticket. Por favor, intente nuevamente.');
    } finally {
      setLoadingTicketPdf(false);
    }
  };

  const closeTicketPdfModal = () => {
    setShowTicketPdfModal(false);
    setCurrentTicketData(null);
    if (ticketPdfUrl) {
      URL.revokeObjectURL(ticketPdfUrl);
      setTicketPdfUrl(null);
    }
  };

  // MEJORA: Obtener sucursal del vendedor al cargar

  const generateTicketFromSale = async (sale: ExtendedVenta) => {
    // Verificar si tenemos métodos de pago guardados para esta venta
    if (!sale.id_venta) {
      return; // No se puede generar ticket sin id_venta
    }

    // Generar ticket normal
    const metodosPagoGuardados = ventasConMetodosPago.get(sale.id_venta);

    if (metodosPagoGuardados && metodosPagoGuardados.metodos_pago.length > 0) {
      generateTicketWithMultiplePayments(
        sale,
        metodosPagoGuardados.metodos_pago,
        metodosPagoGuardados.cambio
      );
    } else {
      generateTicketWithMultiplePayments(sale);
    }
  };

  // MEJORA: Obtener sucursal del vendedor al cargar
  useEffect(() => {
    const obtenerSucursalVendedor = async () => {
      try {
        
        if (user && user.sucursal) {
          const sucursalId = Number(user.sucursal);
          

          setSucursalVendedor(sucursalId);
          setSelectedSucursal(sucursalId);
          filtrarProductosPorSucursal(sucursalId);
          
        } else {
          if (sucursales.length > 0) {
            setSucursalVendedor(sucursales[0].id_sucursal);
            setSelectedSucursal(sucursales[0].id_sucursal);
          }
        }
        
      } catch (error) {
        
      }
    };

    if (sucursales.length > 0 && user) {
      obtenerSucursalVendedor();
    }
  }, [user, sucursales, productos]);

  useEffect(() => {
    // Filtrar productos cuando cambie la sucursal seleccionada o los productos
    if (selectedSucursal && productos.length > 0) {
      filtrarProductosPorSucursal(selectedSucursal);
    }
  }, [selectedSucursal, productos, esCotizacion]);

  // Función mejorada para manejar descuentos con opciones fijas
  const handleDescuentoChange = async (
    e: React.ChangeEvent<HTMLSelectElement>
  ) => {
    const newDescuento = Number(e.target.value);
    const descuentoAnterior = descuento;

    // Si selecciona "personalizado", activar el modo personalizado
    if (newDescuento === -1) {
      setUsarDescuentoPersonalizado(true);
      setDescuento(descuentoPersonalizado); // Usar el valor personalizado actual
    } else {
      setUsarDescuentoPersonalizado(false);
      setDescuento(newDescuento);
    }

    // Registrar cambio si es una edición y el descuento cambió
    if (
      selectedSale &&
      newDescuento !== descuentoAnterior &&
      newDescuento !== -1
    ) {
      const cambio = `Descuento modificado de ${descuentoAnterior}% a ${newDescuento}%`;
      const nuevosCambios = [...cambiosRealizados, cambio];
      setCambiosRealizados(nuevosCambios);

      // Notificar al admin sobre el cambio de descuento
      if (isAdmin === false && selectedSale.id_venta) {
        try {
          await notificarCambiosAdmin(
            selectedSale.id_venta,
            [cambio],
            "descuento_modificado"
          );
        } catch (error) {
          console.error("Error al notificar cambio de descuento:", error);
        }
      }
    }

    // Recalcular el total con descuento
    const descuentoFinal =
      newDescuento === -1 ? descuentoPersonalizado : newDescuento;

    if (descuentoFinal > 0) {
      const nuevoTotalConDescuento = total * (1 - descuentoFinal / 100);
      setTotalConDescuento(nuevoTotalConDescuento);

      if (!aplicarTotalManual) {
        setTotalManual(nuevoTotalConDescuento.toFixed(2));
      }
    } else {
      setTotalConDescuento(total);

      if (!aplicarTotalManual) {
        setTotalManual(total.toFixed(2));
      }
    }
  };

  const handleDescuentoPersonalizadoChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const nuevoDescuentoPersonalizado = Number(e.target.value) || 0;
    const descuentoAnterior = descuentoPersonalizado;

    // Validar que el descuento no sea mayor al 100%
    if (nuevoDescuentoPersonalizado > 100) {
      return; // No permitir descuentos mayores al 100%
    }

    setDescuentoPersonalizado(nuevoDescuentoPersonalizado);

    // Si estamos usando descuento personalizado, actualizar el descuento activo
    if (usarDescuentoPersonalizado) {
      setDescuento(nuevoDescuentoPersonalizado);

      // Registrar cambio si es una edición
      if (selectedSale && nuevoDescuentoPersonalizado !== descuentoAnterior) {
        const cambio = `Descuento personalizado modificado de ${descuentoAnterior}% a ${nuevoDescuentoPersonalizado}%`;
        const nuevosCambios = [...cambiosRealizados, cambio];
        setCambiosRealizados(nuevosCambios);

        if (isAdmin === false && selectedSale.id_venta) {
          try {
            await notificarCambiosAdmin(
              selectedSale.id_venta,
              [cambio],
              "descuento_personalizado_modificado"
            );
          } catch (error) {
            console.error(
              "Error al notificar cambio de descuento personalizado:",
              error
            );
          }
        }
      }

      // Recalcular el total con descuento personalizado
      if (nuevoDescuentoPersonalizado > 0) {
        const nuevoTotalConDescuento =
          total * (1 - nuevoDescuentoPersonalizado / 100);
        setTotalConDescuento(nuevoTotalConDescuento);

        if (!aplicarTotalManual) {
          setTotalManual(nuevoTotalConDescuento.toFixed(2));
        }
      } else {
        setTotalConDescuento(total);

        if (!aplicarTotalManual) {
          setTotalManual(total.toFixed(2));
        }
      }
    }
  };

  const generateMultiDateReport = async () => {
    try {
      setGeneratingReport(true);
      setError(null);



      // 1. Validar y obtener fechas seleccionadas
      let fechasSeleccionadas: string[] = [];

      if (reportMode === "single") {
        if (!reportDate) {
          setError("Por favor selecciona una fecha para el reporte");
          return;
        }
        fechasSeleccionadas = [reportDate];

      } else if (reportMode === "range") {
        if (!reportDateRange.start || !reportDateRange.end) {
          setError("Por favor selecciona el rango de fechas completo");
          return;
        }
        if (new Date(reportDateRange.start) > new Date(reportDateRange.end)) {
          setError("La fecha de inicio debe ser anterior a la fecha final");
          return;
        }
        fechasSeleccionadas = generateDateRange(reportDateRange.start, reportDateRange.end);
    
      } else if (reportMode === "multiple") {
        if (selectedDates.length === 0) {
          setError("Por favor selecciona al menos una fecha para el reporte");
          return;
        }
        fechasSeleccionadas = [...selectedDates].sort();
   
      } else {
        setError("Modo de reporte no válido");
        return;
      }



      // 2. Obtener sucursal (si es admin y seleccionó una sucursal, usar esa; si no, usar la del usuario)
      let sucursalParaReporte: number;
      if (isAdmin && reportSucursalFilter && reportSucursalFilter !== "") {
        sucursalParaReporte = Number(reportSucursalFilter);
      } else {
        sucursalParaReporte = user?.sucursal ? Number(user.sucursal) : selectedSucursal!;
      }
      if (!sucursalParaReporte) {
        setError("No se pudo determinar la sucursal para el reporte");
        return;
      }

      
      const ventasDeLaSucursal = sales.filter(s => s.id_sucursal === sucursalParaReporte);

      const fechasUnicasSucursal: { [fecha: string]: number } = {};
      ventasDeLaSucursal.forEach(v => {
        const fechaConv = convertirFechaMexico(v.fecha);
        fechasUnicasSucursal[fechaConv] = (fechasUnicasSucursal[fechaConv] || 0) + 1;
      });

      console.log("📅 [REPORTE] Fechas únicas encontradas en la sucursal (últimas 30):", 
        Object.entries(fechasUnicasSucursal)
          .sort(([a], [b]) => b.localeCompare(a))
          .slice(0, 30)
          .map(([fecha, cantidad]) => `${fecha}: ${cantidad} ventas`)
      );
      console.log("📅 [REPORTE] Total de fechas únicas en la sucursal:", Object.keys(fechasUnicasSucursal).length);
      console.log("📅 [REPORTE] ¿La fecha buscada está en las fechas únicas?", fechasSeleccionadas.some(f => fechasUnicasSucursal.hasOwnProperty(f)));

      // Log detallado de algunas ventas que NO pasan el filtro de fecha
      const ventasQueNoPasanFecha: any[] = [];
      ventasDeLaSucursal.slice(0, 10).forEach(v => {
        const fechaConv = convertirFechaMexico(v.fecha);
        if (!fechasSeleccionadas.includes(fechaConv)) {
          ventasQueNoPasanFecha.push({
            id: v.id_venta,
            fecha_original: v.fecha,
            fecha_convertida: fechaConv,
            fecha_buscada: fechasSeleccionadas,
            estado: v.estado
          });
        }
      });
      if (ventasQueNoPasanFecha.length > 0) {
        console.log("⚠️ [REPORTE] Ejemplo de ventas que NO pasan el filtro de fecha (primeras 10):", ventasQueNoPasanFecha);
      }
      
      const ventasEnRango = sales.filter((sale) => {
        const fechaVenta = convertirFechaMexico(sale.fecha);
        const matchesFecha = fechasSeleccionadas.includes(fechaVenta);
        const matchesSucursal = sale.id_sucursal === sucursalParaReporte;
        const matchesStatus = statusFilter === "all" || sale.estado === statusFilter;
        const noEsCotizacion = sale.estado !== "cotizacion";
        
        // Log detallado para las primeras 10 ventas o si no pasa algún filtro
        const shouldLog = !matchesFecha || !matchesSucursal || !matchesStatus || !noEsCotizacion;
        
        if (shouldLog || sales.indexOf(sale) < 5) {
          console.log(`🔍 [REPORTE] Venta #${sale.id_venta}:`, {
            fecha_original: sale.fecha,
            fecha_convertida: fechaVenta,
            fecha_en_fechasSeleccionadas: matchesFecha,
            sucursal: sale.id_sucursal,
            sucursal_coincide: matchesSucursal,
            estado: sale.estado,
            estado_coincide: matchesStatus,
            no_es_cotizacion: noEsCotizacion,
            pasa_filtro: matchesFecha && matchesSucursal && matchesStatus && noEsCotizacion
          });
        }
        
        // APLICAR TODOS LOS FILTROS: fecha, sucursal, estado y excluir cotizaciones
        return matchesFecha && matchesSucursal && matchesStatus && noEsCotizacion;
      });

      console.log("✅ [REPORTE] Total de ventas después del filtro:", ventasEnRango.length);
      console.log("📋 [REPORTE] Ventas encontradas:", ventasEnRango.map(v => ({
        id: v.id_venta,
        fecha: v.fecha,
        fecha_convertida: convertirFechaMexico(v.fecha),
        estado: v.estado,
        sucursal: v.id_sucursal,
        total: v.total
      })));
      
      console.log("📊 [REPORTE] Resumen de ventas encontradas por estado:", {
        completadas: ventasEnRango.filter(v => v.estado === "completada").length,
        pendientes: ventasEnRango.filter(v => v.estado === "pendiente").length,
        canceladas: ventasEnRango.filter(v => v.estado === "cancelada").length,
        cotizaciones: ventasEnRango.filter(v => v.estado === "cotizacion").length
      });

      if (ventasEnRango.length === 0) {
        console.warn("⚠️ [REPORTE] No se encontraron ventas para las fechas seleccionadas");
        console.warn("⚠️ [REPORTE] Fechas buscadas:", fechasSeleccionadas);
        console.warn("⚠️ [REPORTE] Sucursal buscada:", sucursalParaReporte);
        console.warn("⚠️ [REPORTE] Filtro de estado:", statusFilter);
        setError(`No se encontraron ventas para las fechas seleccionadas en tu sucursal`);
        return;
      }

      // Obtener abonos a créditos en el rango de fechas (misma sucursal)
      let abonosPorFecha: { [fecha: string]: AbonoReporteItem[] } = {};
      let totalAbonos = 0;
      let abonosPorTipoPago: { [key: string]: number } = {};
      try {
        const creditos = await getCreditos({ sucursal_id: sucursalParaReporte });
        const setFechas = new Set(fechasSeleccionadas);
        creditos.forEach((credito: any) => {
          const pagos = credito.pagos || [];
          const clienteNombre = credito.cliente
            ? `${credito.cliente.nombre || ''} ${credito.cliente.apellidos || ''}`.trim()
            : undefined;
          const ticketFolio = credito.ticket?.folio ?? credito.venta?.folio ?? credito.ticket_id;
          pagos.forEach((pago: any) => {
            const fechaPagoYmd = extraerFechaYMD(pago.fecha_pago);
            if (!setFechas.has(fechaPagoYmd)) return;
            const monto = Number(pago.monto) || 0;
            totalAbonos += monto;
            const metodo = (pago.metodo_pago || 'No especificado').trim() || 'No especificado';
            abonosPorTipoPago[metodo] = (abonosPorTipoPago[metodo] || 0) + monto;
            const item: AbonoReporteItem = {
              id: pago.id,
              credito_id: credito.id,
              monto,
              metodo_pago: metodo,
              fecha_pago: pago.fecha_pago,
              cliente_nombre: clienteNombre,
              ticket_folio: ticketFolio
            };
            if (!abonosPorFecha[fechaPagoYmd]) abonosPorFecha[fechaPagoYmd] = [];
            abonosPorFecha[fechaPagoYmd].push(item);
          });
        });
        console.log("✅ [REPORTE] Abonos a créditos en el periodo:", totalAbonos, "en", Object.keys(abonosPorFecha).length, "fechas");
      } catch (errAbonos) {
        console.warn("⚠️ [REPORTE] No se pudieron cargar abonos a créditos:", errAbonos);
      }

      // Agrupar abonos por método de pago para tablas de detalle (como ventas por tipo de pago)
      const abonosDetallePorTipoPago: { [tipo: string]: AbonoReporteItem[] } = {};
      Object.values(abonosPorFecha).flat().forEach((item) => {
        const tipo = (item.metodo_pago || 'No especificado').trim().toUpperCase();
        if (!abonosDetallePorTipoPago[tipo]) abonosDetallePorTipoPago[tipo] = [];
        abonosDetallePorTipoPago[tipo].push(item);
      });

      // Agrupar ventas por fecha para análisis detallado
      const ventasPorFecha = agruparVentasPorFecha(ventasEnRango);

      // Calcular estadísticas generales y por fecha (incluir abonos en el objeto para cumplir ReporteData)
      const baseEstadisticas = calcularEstadisticasMultiFecha(ventasEnRango);
      const estadisticasGenerales = {
        ...baseEstadisticas,
        totalAbonos,
        totalIngresos: (baseEstadisticas.totalVentasReal || 0) + totalAbonos,
        abonosPorTipoPago: Object.keys(abonosPorTipoPago).length > 0 ? abonosPorTipoPago : undefined,
      };

      const estadisticasPorFecha: { [fecha: string]: { cantidadVentas: number; cantidadCotizaciones: number; totalVentasReal: number; ticketPromedio: number; totalVentasEsperado?: number; totalDescuentos?: number; porcentajeDescuento?: number; ventasPorTipoPago?: { [key: string]: number }; ventasPorEstado?: { [key: string]: number } } } = {};

      Object.keys(ventasPorFecha).forEach((fecha) => {
        estadisticasPorFecha[fecha] = calcularEstadisticasReporte(ventasPorFecha[fecha]);
      });

      // Obtener información de la sucursal
      const sucursalInfo = sucursales.find((s) => s.id_sucursal === sucursalParaReporte);

      console.log("📊 [REPORTE] Resumen final del reporte:", {
        modo: reportMode,
        fechas_analizadas: fechasSeleccionadas.length,
        fecha_inicio: fechasSeleccionadas[0],
        fecha_fin: fechasSeleccionadas[fechasSeleccionadas.length - 1],
        sucursal: sucursalInfo?.nombre || sucursalParaReporte,
        total_ventas_incluidas: ventasEnRango.length,
        ventas_por_estado: {
          completadas: ventasEnRango.filter(v => v.estado === "completada").length,
          pendientes: ventasEnRango.filter(v => v.estado === "pendiente").length,
          canceladas: ventasEnRango.filter(v => v.estado === "cancelada").length,
          cotizaciones: ventasEnRango.filter(v => v.estado === "cotizacion").length
        }
      });
      
      const reporte: ReporteData = {
        modo: reportMode,
        fechas: fechasSeleccionadas,
        fechaInicio: fechasSeleccionadas[0],
        fechaFin: fechasSeleccionadas[fechasSeleccionadas.length - 1],
        sucursal: sucursalInfo,
        vendedor: user || null,
        ventas: ventasEnRango,
        ventasPorFecha: ventasPorFecha,
        abonosPorFecha,
        abonosDetallePorTipoPago: Object.keys(abonosDetallePorTipoPago).length > 0 ? abonosDetallePorTipoPago : undefined,
        totalAbonos,
        estadisticasGenerales: estadisticasGenerales,
        estadisticasPorFecha: estadisticasPorFecha,
        generado: getTimestampMexico(),
      };

      console.log("✅ [REPORTE] Reporte generado exitosamente con", ventasEnRango.length, "ventas");
      setReportData(reporte);
      setReportCardsOpen({ ventasTipoPago: true, ventasEstado: true, abonos: true });

    } catch (err) {
      console.error("Error al generar reporte:", err);
      setError("Error al generar el reporte");
    } finally {
      setGeneratingReport(false);
    }
  };

  const generateDateRange = (startDate: string, endDate: string): string[] => {
    const dates = [];
    const [yearStart, monthStart, dayStart] = startDate.split('-').map(Number);
    const [yearEnd, monthEnd, dayEnd] = endDate.split('-').map(Number);
    const currentDate = new Date(yearStart, monthStart - 1, dayStart);
    const finalDate = new Date(yearEnd, monthEnd - 1, dayEnd);

    while (currentDate <= finalDate) {
      const year = currentDate.getFullYear();
      const month = String(currentDate.getMonth() + 1).padStart(2, '0');
      const day = String(currentDate.getDate()).padStart(2, '0');
      dates.push(`${year}-${month}-${day}`);
      currentDate.setDate(currentDate.getDate() + 1);
    }

    return dates;
  };

  // Agrupar ventas por fecha
  const agruparVentasPorFecha = (ventas: ExtendedVenta[]): { [fecha: string]: ExtendedVenta[] } => {
    return ventas.reduce((grupos: { [fecha: string]: ExtendedVenta[] }, venta: ExtendedVenta) => {
      const fecha = convertirFechaMexico(venta.fecha);
      if (!grupos[fecha]) {
        grupos[fecha] = [];
      }
      grupos[fecha].push(venta);
      return grupos;
    }, {});
  };

  // Calcular estadísticas para múltiples fechas
  const calcularEstadisticasMultiFecha = (ventas: ExtendedVenta[]) => {
    const stats = calcularEstadisticasReporte(ventas);

    // Agregar estadísticas adicionales para múltiples fechas
    const fechasUnicas = [
      ...new Set(
        ventas.map((v: ExtendedVenta) => convertirFechaMexico(v.fecha))
      ),
    ];
    const diasConVentas = fechasUnicas.length;
    const promedioVentasPorDia = ventas.length / diasConVentas;
    const promedioTotalPorDia = stats.totalVentasReal / diasConVentas;

    return {
      ...stats,
      diasAnalizados: diasConVentas,
      promedioVentasPorDia: promedioVentasPorDia,
      promedioTotalPorDia: promedioTotalPorDia,
      fechaConMasVentas: encontrarFechaConMasVentas(ventas),
      fechaConMayorTotal: encontrarFechaConMayorTotal(ventas),
    };
  };

  // Encontrar fecha con más ventas
  const encontrarFechaConMasVentas = (ventas: ExtendedVenta[]): { fecha: string; cantidad: number } | undefined => {
    const conteoFechas: { [fecha: string]: number } = {};
    ventas.forEach((venta: ExtendedVenta) => {
      const fecha = convertirFechaMexico(venta.fecha);
      conteoFechas[fecha] = (conteoFechas[fecha] || 0) + 1;
    });

    const resultado = Object.entries(conteoFechas).reduce(
      (max: { fecha: string; cantidad: number }, [fecha, cantidad]: [string, number]) =>
        cantidad > max.cantidad ? { fecha, cantidad } : max,
      { fecha: "", cantidad: 0 }
    );
    return resultado.fecha ? resultado : undefined;
  };

  // Encontrar fecha con mayor total
  const encontrarFechaConMayorTotal = (ventas: ExtendedVenta[]): { fecha: string; total: number } | undefined => {
    const totalesFechas: { [fecha: string]: number } = {};
    ventas.forEach((venta: ExtendedVenta) => {
      const fecha = convertirFechaMexico(venta.fecha);
      totalesFechas[fecha] = (totalesFechas[fecha] || 0) + Number(venta.total);
    });

    const resultado = Object.entries(totalesFechas).reduce(
      (max: { fecha: string; total: number }, [fecha, total]: [string, number]) => (total > max.total ? { fecha, total } : max),
      { fecha: "", total: 0 }
    );
    return resultado.fecha ? resultado : undefined;
  };

  // Agregar fecha a la selección múltiple
  const addDateToSelection = async () => {
    if (!tempDate) {
      await showWarning("Por favor selecciona una fecha");
      return;
    }

    if (selectedDates.includes(tempDate)) {
      await showWarning("Esta fecha ya está seleccionada");
      return;
    }

    const fechaHoy = getFechaMexico();
    if (tempDate > fechaHoy) {
      await showWarning("No puedes seleccionar fechas futuras");
      return;
    }

    setSelectedDates([...selectedDates, tempDate].sort());
    setTempDate("");
  };

  // Remover fecha de la selección
  const removeDateFromSelection = (dateToRemove: string) => {
    setSelectedDates(selectedDates.filter((date) => date !== dateToRemove));
  };

  // Limpiar todas las fechas seleccionadas
  const clearAllSelectedDates = () => {
    setSelectedDates([]);
  };

  // Función para calcular estadísticas del reporte
  const calcularEstadisticasReporte = (ventas: ExtendedVenta[]) => {
    let totalVentasReal = 0;
    let totalVentasEsperado = 0;
    let totalDescuentos = 0;
    let cantidadVentas = ventas.length;
    let cantidadCotizaciones = 0;
    let ventasPorTipoPago: { [key: string]: number } = {};
    let ventasCanceladasPorTipoPago: { [key: string]: number } = {};
    let montosCanceladosPorTipoPago: { [key: string]: number } = {};
    let ventasPorEstado: { [key: string]: number } = {
      pendiente: 0,
      completada: 0,
      cancelada: 0,
      cotizacion: 0,
    };

    ventas.forEach((venta: ExtendedVenta) => {
      // Contar por estado
      const estado = venta.estado || "pendiente";
      ventasPorEstado[estado] = (ventasPorEstado[estado] || 0) + 1;

      if (estado === "cotizacion") {
        cantidadCotizaciones++;
        return; // No contar cotizaciones en totales monetarios
      }

      // Contar ventas canceladas por tipo de pago y sumar su monto
      if (estado === "cancelada") {
        const totalCancelado = Number(venta.total) || 0;
        if (venta.metodos_pago && venta.metodos_pago.length > 0) {
          venta.metodos_pago.forEach((m: { tipo_pago?: string; monto?: number }) => {
            const tipo = (m.tipo_pago || "No especificado").trim() || "No especificado";
            montosCanceladosPorTipoPago[tipo] = (montosCanceladosPorTipoPago[tipo] || 0) + Number(m.monto || 0);
          });
          const tipoPrincipal = (venta.metodos_pago[0].tipo_pago || "No especificado").trim() || "No especificado";
          ventasCanceladasPorTipoPago[tipoPrincipal] = (ventasCanceladasPorTipoPago[tipoPrincipal] || 0) + 1;
        } else {
          const tipoPago = venta.tipoPago?.tipo || "No especificado";
          ventasCanceladasPorTipoPago[tipoPago] = (ventasCanceladasPorTipoPago[tipoPago] || 0) + 1;
          montosCanceladosPorTipoPago[tipoPago] = (montosCanceladosPorTipoPago[tipoPago] || 0) + totalCancelado;
        }
        return; // No contar canceladas en totales monetarios
      }

      // Calcular total real (con descuentos aplicados)
      const totalReal = Number(venta.total) || 0;
      totalVentasReal += totalReal;

      // Calcular total esperado (sin descuentos)
      let totalEsperado = 0;
      if (venta.detalles && Array.isArray(venta.detalles)) {
        totalEsperado = venta.detalles.reduce((sum: number, detalle: { cantidad: number; precio_unitario: number }) => {
          return sum + detalle.cantidad * Number(detalle.precio_unitario);
        }, 0);
      } else if (venta.productos && Array.isArray(venta.productos)) {
        totalEsperado = venta.productos.reduce((sum: number, producto: { cantidad: number; precio: number }) => {
          return sum + producto.cantidad * Number(producto.precio);
        }, 0);
      } else {
        totalEsperado = totalReal; // Si no hay detalles, asumir que no hay descuento
      }

      totalVentasEsperado += totalEsperado;
      totalDescuentos += totalEsperado - totalReal;

      // Contar por tipo de pago: distribuir montos según métodos de pago
      if (venta.metodos_pago && venta.metodos_pago.length > 0) {
        venta.metodos_pago.forEach((m: { tipo_pago?: string; monto?: number }) => {
          const tipo = (m.tipo_pago || "No especificado").trim() || "No especificado";
          ventasPorTipoPago[tipo] = (ventasPorTipoPago[tipo] || 0) + Number(m.monto || 0);
        });
      } else {
        const tipoPago = venta.tipoPago?.tipo || "No especificado";
        ventasPorTipoPago[tipoPago] = (ventasPorTipoPago[tipoPago] || 0) + totalReal;
      }
    });

    const porcentajeDescuento =
      totalVentasEsperado > 0
        ? (totalDescuentos / totalVentasEsperado) * 100
        : 0;

    return {
      cantidadVentas: cantidadVentas - cantidadCotizaciones,
      cantidadCotizaciones,
      totalVentasReal,
      totalVentasEsperado,
      totalDescuentos,
      porcentajeDescuento,
      ventasPorTipoPago,
      ventasPorEstado,
      ventasCanceladasPorTipoPago,
      montosCanceladosPorTipoPago,
      ticketPromedio:
        cantidadVentas > cantidadCotizaciones
          ? totalVentasReal / (cantidadVentas - cantidadCotizaciones)
          : 0,
    };
  };

  // Función para imprimir el reporte (genera PDF y lo abre para imprimir)
  const printReport = async (reportData: ReporteData) => {
    if (!reportData) {
      console.error(" ERROR: reportData es null o undefined");
      await showError("No hay datos del reporte para imprimir");
      return;
    }

    try {
      // Generar el PDF usando la misma lógica que downloadReport
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'letter'
      });

      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 15;
      let yPos = margin;

      // ========== ENCABEZADO ==========
      try {
        const response = await fetch(logoImage);
        const blob = await response.blob();
        const reader = new FileReader();

        await new Promise<void>((resolve) => {
          reader.onload = () => {
            try {
              const logoWidth = 30;
              const logoHeight = 20;
              const logoDataUrl = reader.result as string;
              doc.addImage(logoDataUrl, 'JPEG', margin, yPos, logoWidth, logoHeight);
              resolve();
            } catch {
              resolve();
            }
          };
          reader.onerror = () => resolve();
          reader.readAsDataURL(blob);
        });
      } catch {
        console.warn('No se pudo cargar el logo');
      }

      const titleStartY = yPos;

      doc.setFontSize(20);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(231, 76, 60);
      doc.text(sucursalNombre, pageWidth / 2, titleStartY, { align: 'center' });

      yPos += 6;
      doc.setFontSize(12);
      doc.setTextColor(39, 174, 96);

      yPos += 8;
      doc.setFontSize(18);
      doc.setTextColor(44, 62, 80);
      const tipoReporte = reportData.modo === 'single' ? 'Diario' : reportData.modo === 'range' ? 'por Rango' : 'Múltiples Fechas';
      doc.text(`Reporte de Ventas ${tipoReporte}`, pageWidth / 2, yPos, { align: 'center' });

      yPos = Math.max(yPos + 8, margin + 20);
      yPos += 8;

      // ========== INFORMACIÓN DEL REPORTE ==========
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(0, 0, 0);
      doc.text('INFORMACIÓN DEL REPORTE', margin, yPos);

      yPos += 5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);

      const fechaTexto = reportData.modo === 'single'
        ? formatMexicoDate(reportData.fechas[0], {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
          })
        : `${formatMexicoDate(reportData.fechaInicio)} - ${formatMexicoDate(reportData.fechaFin)}`;

      doc.text(`Fecha: ${fechaTexto}`, margin, yPos);
      doc.text(`Sucursal: ${reportData.sucursal?.nombre || 'No especificada'}`, pageWidth / 2 + 5, yPos);

      yPos += 4;
      doc.text(`Vendedor: ${reportData.vendedor?.nombre || ''} ${reportData.vendedor?.apellidos || ''}`, margin, yPos);

      if (reportData.modo !== 'single' && reportData.estadisticasGenerales.diasAnalizados) {
        doc.text(`Días analizados: ${reportData.estadisticasGenerales.diasAnalizados}`, pageWidth / 2 + 5, yPos);
      }

      yPos += 10;

      // ========== ESTADÍSTICAS PRINCIPALES ==========
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text('ESTADÍSTICAS PRINCIPALES', margin, yPos);

      yPos += 6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);

      const totalAbonosPdf = reportData.estadisticasGenerales.totalAbonos ?? reportData.totalAbonos ?? 0;
      const totalIngresosPdf = reportData.estadisticasGenerales.totalIngresos ?? (reportData.estadisticasGenerales.totalVentasReal + totalAbonosPdf);
      const stats: [string, string][] = [
        ['Ventas Totales', reportData.estadisticasGenerales.cantidadVentas.toString()],
        ['Total Real (ventas)', `$${reportData.estadisticasGenerales.totalVentasReal.toFixed(2)}`],
        ['Descuentos', `$${reportData.estadisticasGenerales.totalDescuentos.toFixed(2)}`],
        ['Ticket Promedio', `$${reportData.estadisticasGenerales.ticketPromedio.toFixed(2)}`],
        ['Abonos a créditos', `$${totalAbonosPdf.toFixed(2)}`],
        ['Total ingresos', `$${totalIngresosPdf.toFixed(2)}`]
      ];

      const colWidth = (pageWidth - 2 * margin) / 2;
      let col = 0;
      let row = 0;

      stats.forEach(([label, value]) => {
        const x = margin + col * colWidth;
        const y = yPos + row * 5;

        doc.setFont('helvetica', 'normal');
        doc.text(`${label}:`, x, y);
        doc.setFont('helvetica', 'bold');
        doc.text(value, x + 40, y);

        col++;
        if (col >= 2) {
          col = 0;
          row++;
        }
      });

      yPos += row * 5 + 8;

      // ========== TABLAS DE VENTAS POR TIPO DE PAGO ==========
      if (reportData.ventas && reportData.ventas.length > 0) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.text('DETALLE DE VENTAS POR MÉTODO DE PAGO', margin, yPos);
        yPos += 5;

        type Contribucion = { venta: ExtendedVenta; monto: number };
        const contribucionesPorTipoPago: { [tipo: string]: Contribucion[] } = {};

        reportData.ventas.forEach(venta => {
          if (venta.metodos_pago && venta.metodos_pago.length > 0) {
            venta.metodos_pago.forEach((m: { tipo_pago?: string; monto?: number }) => {
              const tipo = (m.tipo_pago || 'MÚLTIPLE').toUpperCase();
              if (!contribucionesPorTipoPago[tipo]) contribucionesPorTipoPago[tipo] = [];
              contribucionesPorTipoPago[tipo].push({ venta, monto: Number(m.monto || 0) });
            });
          } else {
            const tipo = (venta.tipoPago?.tipo || 'SIN ESPECIFICAR').toUpperCase();
            if (!contribucionesPorTipoPago[tipo]) contribucionesPorTipoPago[tipo] = [];
            contribucionesPorTipoPago[tipo].push({ venta, monto: Number(venta.total) });
          }
        });

        const coloresTipoPago: { [key: string]: [number, number, number] } = {
          'EFECTIVO': [39, 174, 96],
          'TARJETA CREDITO': [155, 89, 182],
          'TARJETA DEBITO': [52, 152, 219],
          'TRANSFERENCIA': [230, 126, 34],
          'MÚLTIPLE': [241, 196, 15],
        };

        const ordenTiposPago = ['EFECTIVO', 'TARJETA DEBITO', 'TARJETA CREDITO', 'TRANSFERENCIA', 'MÚLTIPLE'];

        const tiposPagoOrdenados = Object.keys(contribucionesPorTipoPago)
          .sort((a, b) => {
          const indexA = ordenTiposPago.indexOf(a);
          const indexB = ordenTiposPago.indexOf(b);
          if (indexA === -1 && indexB === -1) return a.localeCompare(b);
          if (indexA === -1) return 1;
          if (indexB === -1) return -1;
          return indexA - indexB;
        });

        for (const tipoPago of tiposPagoOrdenados) {
          const contribuciones = contribucionesPorTipoPago[tipoPago];
          const subtotalTipo = contribuciones.reduce((sum, c) => sum + c.monto, 0);

          if (yPos > 250) {
            doc.addPage();
            yPos = margin;
          }

          const colorHeader = coloresTipoPago[tipoPago] || [52, 73, 94];

          const tableData = contribuciones.map(({ venta, monto }) => [
            venta.folio?.toString() || venta.id_venta?.toString() || 'N/A',
            formatMexicoDate(venta.fecha),
            `$${monto.toFixed(2)}`,
            venta.estado || 'pendiente'
          ]);

          tableData.push([
            { content: 'SUBTOTAL', colSpan: 2, styles: { fontStyle: 'bold', halign: 'right' } } as any,
            { content: `$${subtotalTipo.toFixed(2)}`, styles: { fontStyle: 'bold' } } as any,
            { content: `${contribuciones.length} venta(s)`, styles: { fontStyle: 'bold', fontSize: 6 } } as any
          ]);

          autoTable(doc, {
            startY: yPos,
            head: [[{ content: `${tipoPago} (${contribuciones.length})`, colSpan: 4, styles: { halign: 'center' } }], ['Folio', 'Fecha', 'Total', 'Estado']],
            body: tableData,
            theme: 'striped',
            headStyles: { fillColor: colorHeader, textColor: 255, fontStyle: 'bold', fontSize: 8 },
            styles: { fontSize: 7, cellPadding: 2 },
            margin: { left: margin, right: margin },
            didDrawPage: (data: any) => {
              yPos = data.cursor.y;
            }
          });

          yPos = (doc as any).lastAutoTable.finalY + 8;
        }
      }

      // ========== TABLA CONSOLIDADA ABONOS A CRÉDITOS ==========
      const totalAbonosReporte = reportData.totalAbonos ?? 0;
      const abonosPorFechaReporte = reportData.abonosPorFecha || {};
      const todosAbonosLista = Object.values(abonosPorFechaReporte).flat();
      if (totalAbonosReporte > 0 && todosAbonosLista.length > 0) {
        if (yPos > 248) {
          doc.addPage();
          yPos = margin;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.text('ABONOS A CRÉDITOS', margin, yPos);
        yPos += 8;
        const sortedAbonos = [...todosAbonosLista].sort((a, b) => new Date(a.fecha_pago).getTime() - new Date(b.fecha_pago).getTime());
        const tableDataAbonosConsolidada = sortedAbonos.map((item) => [
          formatMexicoDate(item.fecha_pago),
          (item.cliente_nombre || String(item.ticket_folio ?? '—')).length > 22 ? (item.cliente_nombre || String(item.ticket_folio ?? '—')).substring(0, 22) + '...' : item.cliente_nombre || String(item.ticket_folio ?? '—'),
          (item.metodo_pago || '—').length > 18 ? (item.metodo_pago || '—').substring(0, 18) + '...' : (item.metodo_pago || '—'),
          `$${item.monto.toFixed(2)}`,
        ]);
        tableDataAbonosConsolidada.push([
          { content: 'TOTAL', colSpan: 3, styles: { fontStyle: 'bold', halign: 'right' } } as any,
          { content: `$${totalAbonosReporte.toFixed(2)}`, styles: { fontStyle: 'bold' } } as any,
        ]);
        autoTable(doc, {
          startY: yPos,
          head: [['Fecha', 'Cliente / Ticket', 'Método de pago', 'Monto']],
          body: tableDataAbonosConsolidada,
          theme: 'striped',
          headStyles: { fillColor: [20, 184, 166], textColor: 255, fontStyle: 'bold', fontSize: 8 },
          styles: { fontSize: 7, cellPadding: 2 },
          margin: { left: margin, right: margin },
          tableWidth: pageWidth - 2 * margin,
          columnStyles: {
            0: { cellWidth: (pageWidth - 2 * margin) * 0.18 },
            1: { cellWidth: (pageWidth - 2 * margin) * 0.38 },
            2: { cellWidth: (pageWidth - 2 * margin) * 0.24 },
            3: { cellWidth: (pageWidth - 2 * margin) * 0.2, halign: 'right' },
          },
          didDrawPage: (data: any) => {
            yPos = data.cursor.y;
          }
        });
        yPos = (doc as any).lastAutoTable.finalY + 8;
      }

      // ========== ANÁLISIS FINANCIERO ==========
      if (yPos > 230) {
        doc.addPage();
        yPos = margin;
      }

      const anchoDisponible = pageWidth - 2 * margin;
      const espacioEntreTablas = 3;
      const anchoTabla = (anchoDisponible - 2 * espacioEntreTablas) / 3;

      const xPos1 = margin;
      const xPos2 = margin + anchoTabla + espacioEntreTablas;
      const xPos3 = margin + 2 * (anchoTabla + espacioEntreTablas);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('ANÁLISIS Y DESGLOSE', pageWidth / 2, yPos, { align: 'center' });
      const startYForTables = yPos + 8;

      const analisisFinancieroData: [string, string][] = [
        ['Total Esperado', `$${reportData.estadisticasGenerales.totalVentasEsperado.toFixed(2)}`],
        ['Total Real (ventas)', `$${reportData.estadisticasGenerales.totalVentasReal.toFixed(2)}`],
        ['Descuentos', `$${reportData.estadisticasGenerales.totalDescuentos.toFixed(2)}`],
        ['% Descuento', `${reportData.estadisticasGenerales.porcentajeDescuento.toFixed(2)}%`]
      ];
      const totalAbonosAnalisis = reportData.estadisticasGenerales.totalAbonos ?? reportData.totalAbonos ?? 0;
      if (totalAbonosAnalisis > 0) {
        analisisFinancieroData.push(['Abonos a créditos', `$${totalAbonosAnalisis.toFixed(2)}`]);
        analisisFinancieroData.push(['Total ingresos', `$${(reportData.estadisticasGenerales.totalIngresos ?? reportData.estadisticasGenerales.totalVentasReal + totalAbonosAnalisis).toFixed(2)}`]);
      }

      let ventasPorTipoPagoData: any[][] = [];
      if (reportData.estadisticasGenerales.ventasPorTipoPago) {
        const todosLosTipos = new Set([
          ...Object.keys(reportData.estadisticasGenerales.ventasPorTipoPago || {}),
          ...Object.keys(reportData.estadisticasGenerales.montosCanceladosPorTipoPago || {})
        ]);

        ventasPorTipoPagoData = Array.from(todosLosTipos)
          .map(tipo => {
            const total = reportData.estadisticasGenerales.ventasPorTipoPago?.[tipo] || 0;
            const montoCancelado = reportData.estadisticasGenerales.montosCanceladosPorTipoPago?.[tipo] || 0;
            const monto = total > 0 ? total : montoCancelado;
            return [tipo.length > 15 ? tipo.substring(0, 15) + '...' : tipo, `$${Number(monto).toFixed(2)}`];
          });
      }

      let ventasPorEstadoData: any[][] = [];
      if (reportData.estadisticasGenerales.ventasPorEstado) {
        ventasPorEstadoData = Object.entries(reportData.estadisticasGenerales.ventasPorEstado).map(([estado, cantidad]) => [
          estado.charAt(0).toUpperCase() + estado.slice(1),
          cantidad.toString()
        ]);
      }

      let maxY = startYForTables;

      autoTable(doc, {
        startY: startYForTables,
        head: [['Análisis Financiero', '']],
        body: analisisFinancieroData,
        theme: 'striped',
        headStyles: { fillColor: [231, 76, 60], textColor: 255, fontStyle: 'bold', fontSize: 9 },
        bodyStyles: { fontSize: 7, cellPadding: 2.5 },
        columnStyles: {
          0: { cellWidth: anchoTabla * 0.5, fontStyle: 'bold' },
          1: { cellWidth: anchoTabla * 0.5, halign: 'right' }
        },
        margin: { left: xPos1, right: pageWidth - xPos1 - anchoTabla },
        tableWidth: anchoTabla,
        showHead: 'firstPage',
        didParseCell: (data: any) => {
          if (data.section === 'head') {
            data.cell.colSpan = 2;
          }
        },
        didDrawPage: (data: any) => {
          maxY = Math.max(maxY, data.cursor.y);
        }
      });

      autoTable(doc, {
        startY: startYForTables,
        head: [['Tipo de Pago', 'Monto']],
        body: ventasPorTipoPagoData.length > 0 ? ventasPorTipoPagoData : [['Sin datos', '-']],
        theme: 'striped',
        headStyles: { fillColor: [39, 174, 96], textColor: 255, fontStyle: 'bold', fontSize: 9 },
        bodyStyles: { fontSize: 7, cellPadding: 2.5 },
        columnStyles: {
          0: { cellWidth: anchoTabla * 0.6 },
          1: { cellWidth: anchoTabla * 0.4, halign: 'right' }
        },
        margin: { left: xPos2, right: pageWidth - xPos2 - anchoTabla },
        tableWidth: anchoTabla,
        showHead: 'firstPage',
        didDrawPage: (data: any) => {
          maxY = Math.max(maxY, data.cursor.y);
        }
      });

      autoTable(doc, {
        startY: startYForTables,
        head: [['Estado', 'Cantidad']],
        body: ventasPorEstadoData.length > 0 ? ventasPorEstadoData : [['Sin datos', '-']],
        theme: 'striped',
        headStyles: { fillColor: [52, 152, 219], textColor: 255, fontStyle: 'bold', fontSize: 9 },
        bodyStyles: { fontSize: 7, cellPadding: 2.5 },
        columnStyles: {
          0: { cellWidth: anchoTabla * 0.6 },
          1: { cellWidth: anchoTabla * 0.4, halign: 'right' }
        },
        margin: { left: xPos3, right: margin },
        tableWidth: anchoTabla,
        showHead: 'firstPage',
        didDrawPage: (data: any) => {
          maxY = Math.max(maxY, data.cursor.y);
        }
      });

      // ========== FOOTER ==========
      const totalPages = doc.getNumberOfPages();
      for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(127, 140, 141);
        doc.text(
          `Página ${i} de ${totalPages}`,
          pageWidth / 2,
          doc.internal.pageSize.getHeight() - 10,
          { align: 'center' }
        );
        doc.text(
          `Generado: ${new Date().toLocaleString('es-MX')}`,
          pageWidth - margin,
          doc.internal.pageSize.getHeight() - 10,
          { align: 'right' }
        );
      }

      // Generar URL del PDF y mostrar en el visor embebido (output('bloburl') devuelve URL)
      const blobUrl = doc.output('bloburl');
      const pdfBlobUrl = typeof blobUrl === 'string' ? blobUrl : blobUrl.toString();
      setReportPdfUrl(pdfBlobUrl);
      setShowReportPdfViewer(true);
    } catch (error) {
      console.error("ERROR en printReport:", error);
      const errorMessage = error instanceof Error ? error.message : "Error desconocido";
      await showError("Error al generar el reporte: " + errorMessage);
    }
  };

  // Función para descargar el reporte como PDF
  const downloadReport = async (reportData: ReporteData) => {
    if (!reportData) {
      console.error(" ERROR: reportData es null o undefined");
      await showError("No hay datos del reporte para descargar");
      return;
    }

    try {
      // Crear nuevo documento PDF
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'letter'
      });

      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 15;
      let yPos = margin;

      // ========== ENCABEZADO ==========
      // Cargar y agregar logo del lado izquierdo
      let logoLoaded = false;
      try {
        // Convertir la imagen a base64 para jsPDF
        const response = await fetch(logoImage);
        const blob = await response.blob();
        const reader = new FileReader();
        
        await new Promise<void>((resolve, reject) => {
          reader.onload = () => {
            try {
              const logoWidth = 30; // Ancho del logo en mm
              const logoHeight = 20; // Alto del logo en mm
              const logoDataUrl = reader.result as string;
              doc.addImage(logoDataUrl, 'JPEG', margin, yPos, logoWidth, logoHeight);
              logoLoaded = true;
              resolve();
            } catch (error) {
              console.warn('No se pudo agregar el logo al PDF:', error);
              resolve(); // Continuar sin logo
            }
          };
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      } catch (error) {
        console.warn('No se pudo cargar el logo:', error);
      }

      // Título centrado en la página (el logo está a la izquierda)
      const titleStartY = yPos;
      
      doc.setFontSize(20);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(231, 76, 60); // Color rojo (#e74c3c)
      doc.text(sucursalNombre, pageWidth / 2, titleStartY, { align: 'center' });

      yPos += 6;
      doc.setFontSize(12);
      doc.setTextColor(39, 174, 96); // Color verde (#27ae60)

      yPos += 8;
      doc.setFontSize(18);
      doc.setTextColor(44, 62, 80); // Color gris oscuro (#2c3e50)
      const tipoReporte = reportData.modo === 'single' ? 'Diario' : reportData.modo === 'range' ? 'por Rango' : 'Múltiples Fechas';
      doc.text(`Reporte de Ventas ${tipoReporte}`, pageWidth / 2, yPos, { align: 'center' });
      
      // Ajustar yPos para que el siguiente contenido no se superponga con el logo
      yPos = Math.max(yPos + 8, margin + 20);

      yPos += 8;

      // ========== INFORMACIÓN DEL REPORTE ==========
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(0, 0, 0);
      doc.text('INFORMACIÓN DEL REPORTE', margin, yPos);

      yPos += 5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      
      const fechaTexto = reportData.modo === 'single'
        ? formatMexicoDate(reportData.fechas[0], {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
          })
        : `${formatMexicoDate(reportData.fechaInicio)} - ${formatMexicoDate(reportData.fechaFin)}`;
      
      doc.text(`Fecha: ${fechaTexto}`, margin, yPos);
      doc.text(`Sucursal: ${reportData.sucursal?.nombre || 'No especificada'}`, pageWidth / 2 + 5, yPos);
      
      yPos += 4;
      doc.text(`Vendedor: ${reportData.vendedor?.nombre || ''} ${reportData.vendedor?.apellidos || ''}`, margin, yPos);
      
      if (reportData.modo !== 'single' && reportData.estadisticasGenerales.diasAnalizados) {
        doc.text(`Días analizados: ${reportData.estadisticasGenerales.diasAnalizados}`, pageWidth / 2 + 5, yPos);
      }

      yPos += 10;

      // ========== ESTADÍSTICAS PRINCIPALES ==========
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text('ESTADÍSTICAS PRINCIPALES', margin, yPos);

      yPos += 6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);

      const totalAbonosDownload = reportData.estadisticasGenerales.totalAbonos ?? reportData.totalAbonos ?? 0;
      const totalIngresosDownload = reportData.estadisticasGenerales.totalIngresos ?? (reportData.estadisticasGenerales.totalVentasReal + totalAbonosDownload);
      const statsDownload: [string, string][] = [
        ['Ventas Totales', reportData.estadisticasGenerales.cantidadVentas.toString()],
        ['Total Real (ventas)', `$${reportData.estadisticasGenerales.totalVentasReal.toFixed(2)}`],
        ['Descuentos', `$${reportData.estadisticasGenerales.totalDescuentos.toFixed(2)}`],
        ['Ticket Promedio', `$${reportData.estadisticasGenerales.ticketPromedio.toFixed(2)}`],
        ['Abonos a créditos', `$${totalAbonosDownload.toFixed(2)}`],
        ['Total ingresos', `$${totalIngresosDownload.toFixed(2)}`]
      ];

      const colWidth = (pageWidth - 2 * margin) / 2;
      let col = 0;
      let row = 0;

      statsDownload.forEach(([label, value]) => {
        const x = margin + col * colWidth;
        const y = yPos + row * 5;
        
        doc.setFont('helvetica', 'normal');
        doc.text(`${label}:`, x, y);
        doc.setFont('helvetica', 'bold');
        doc.text(value, x + 40, y);
        
        col++;
        if (col >= 2) {
          col = 0;
          row++;
        }
      });

      yPos += row * 5 + 8;

      // ========== TABLAS DE VENTAS POR TIPO DE PAGO ==========
      if (reportData.ventas && reportData.ventas.length > 0) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.text('DETALLE DE VENTAS POR MÉTODO DE PAGO', margin, yPos);
        yPos += 5;

        // Agrupar contribuciones por tipo de pago (desglose de montos por método)
        type Contribucion = { venta: ExtendedVenta; monto: number };
        const contribucionesPorTipoPago: { [tipo: string]: Contribucion[] } = {};

        reportData.ventas.forEach(venta => {
          if (venta.metodos_pago && venta.metodos_pago.length > 0) {
            venta.metodos_pago.forEach((m: { tipo_pago?: string; monto?: number }) => {
              const tipo = (m.tipo_pago || 'MÚLTIPLE').toUpperCase();
              if (!contribucionesPorTipoPago[tipo]) contribucionesPorTipoPago[tipo] = [];
              contribucionesPorTipoPago[tipo].push({ venta, monto: Number(m.monto || 0) });
            });
          } else {
            const tipo = (venta.tipoPago?.tipo || 'SIN ESPECIFICAR').toUpperCase();
            if (!contribucionesPorTipoPago[tipo]) contribucionesPorTipoPago[tipo] = [];
            contribucionesPorTipoPago[tipo].push({ venta, monto: Number(venta.total) });
          }
        });

        // Colores para cada tipo de pago
        const coloresTipoPago: { [key: string]: [number, number, number] } = {
          'EFECTIVO': [39, 174, 96],        // Verde
          'TARJETA CREDITO': [155, 89, 182], // Morado
          'TARJETA DEBITO': [52, 152, 219],  // Azul
          'TRANSFERENCIA': [230, 126, 34],   // Naranja
          'MÚLTIPLE': [241, 196, 15],        // Amarillo
        };

        // Orden preferido de tipos de pago (sin "por definir" ni "sin especificar")
        const ordenTiposPago = ['EFECTIVO', 'TARJETA DEBITO', 'TARJETA CREDITO', 'TRANSFERENCIA', 'MÚLTIPLE'];

        const tiposPagoOrdenados = Object.keys(contribucionesPorTipoPago)
          .sort((a, b) => {
          const indexA = ordenTiposPago.indexOf(a);
          const indexB = ordenTiposPago.indexOf(b);
          if (indexA === -1 && indexB === -1) return a.localeCompare(b);
          if (indexA === -1) return 1;
          if (indexB === -1) return -1;
          return indexA - indexB;
        });

        // Generar una tabla por cada tipo de pago
        for (const tipoPago of tiposPagoOrdenados) {
          const contribuciones = contribucionesPorTipoPago[tipoPago];
          const subtotalTipo = contribuciones.reduce((sum, c) => sum + c.monto, 0);

          // Verificar si necesitamos nueva página
          if (yPos > 250) {
            doc.addPage();
            yPos = margin;
          }

          // Obtener color para este tipo de pago
          const colorHeader = coloresTipoPago[tipoPago] || [52, 73, 94];

          const tableData = contribuciones.map(({ venta, monto }) => [
            venta.folio?.toString() || venta.id_venta?.toString() || 'N/A',
            formatMexicoDate(venta.fecha),
            `$${monto.toFixed(2)}`,
            venta.estado || 'pendiente'
          ]);

          // Agregar fila de subtotal
          tableData.push([
            { content: 'SUBTOTAL', colSpan: 2, styles: { fontStyle: 'bold', halign: 'right' } } as any,
            { content: `$${subtotalTipo.toFixed(2)}`, styles: { fontStyle: 'bold' } } as any,
            { content: `${contribuciones.length} venta(s)`, styles: { fontStyle: 'bold', fontSize: 6 } } as any
          ]);

          autoTable(doc, {
            startY: yPos,
            head: [[{ content: `${tipoPago} (${contribuciones.length})`, colSpan: 4, styles: { halign: 'center' } }], ['Folio', 'Fecha', 'Total', 'Estado']],
            body: tableData,
            theme: 'striped',
            headStyles: { fillColor: colorHeader, textColor: 255, fontStyle: 'bold', fontSize: 8 },
            styles: { fontSize: 7, cellPadding: 2 },
            margin: { left: margin, right: margin },
            didDrawPage: (data: any) => {
              yPos = data.cursor.y;
            }
          });

          yPos = (doc as any).lastAutoTable.finalY + 8;
        }
      }

      // ========== TABLA CONSOLIDADA ABONOS A CRÉDITOS (download) ==========
      const totalAbonosReporteD = reportData.totalAbonos ?? 0;
      const abonosPorFechaReporteD = reportData.abonosPorFecha || {};
      const todosAbonosListaD = Object.values(abonosPorFechaReporteD).flat();
      if (totalAbonosReporteD > 0 && todosAbonosListaD.length > 0) {
        if (yPos > 248) {
          doc.addPage();
          yPos = margin;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.text('ABONOS A CRÉDITOS', margin, yPos);
        yPos += 8;
        const sortedAbonosD = [...todosAbonosListaD].sort((a, b) => new Date(a.fecha_pago).getTime() - new Date(b.fecha_pago).getTime());
        const tableDataAbonosConsolidadaD = sortedAbonosD.map((item) => [
          formatMexicoDate(item.fecha_pago),
          (item.cliente_nombre || String(item.ticket_folio ?? '—')).length > 22 ? (item.cliente_nombre || String(item.ticket_folio ?? '—')).substring(0, 22) + '...' : item.cliente_nombre || String(item.ticket_folio ?? '—'),
          (item.metodo_pago || '—').length > 18 ? (item.metodo_pago || '—').substring(0, 18) + '...' : (item.metodo_pago || '—'),
          `$${item.monto.toFixed(2)}`,
        ]);
        tableDataAbonosConsolidadaD.push([
          { content: 'TOTAL', colSpan: 3, styles: { fontStyle: 'bold', halign: 'right' } } as any,
          { content: `$${totalAbonosReporteD.toFixed(2)}`, styles: { fontStyle: 'bold' } } as any,
        ]);
        autoTable(doc, {
          startY: yPos,
          head: [['Fecha', 'Cliente / Ticket', 'Método de pago', 'Monto']],
          body: tableDataAbonosConsolidadaD,
          theme: 'striped',
          headStyles: { fillColor: [20, 184, 166], textColor: 255, fontStyle: 'bold', fontSize: 8 },
          styles: { fontSize: 7, cellPadding: 2 },
          margin: { left: margin, right: margin },
          tableWidth: pageWidth - 2 * margin,
          columnStyles: {
            0: { cellWidth: (pageWidth - 2 * margin) * 0.18 },
            1: { cellWidth: (pageWidth - 2 * margin) * 0.38 },
            2: { cellWidth: (pageWidth - 2 * margin) * 0.24 },
            3: { cellWidth: (pageWidth - 2 * margin) * 0.2, halign: 'right' },
          },
          didDrawPage: (data: any) => {
            yPos = data.cursor.y;
          }
        });
        yPos = (doc as any).lastAutoTable.finalY + 8;
      }

      // ========== ANÁLISIS FINANCIERO, VENTAS POR TIPO DE PAGO Y VENTAS POR ESTADO ==========
      if (yPos > 230) {
        doc.addPage();
        yPos = margin;
      }

      // Calcular ancho disponible y dividir en 3 columnas
      const anchoDisponible = pageWidth - 2 * margin;
      const espacioEntreTablas = 3;
      const anchoTabla = (anchoDisponible - 2 * espacioEntreTablas) / 3;
      
      const xPos1 = margin;
      const xPos2 = margin + anchoTabla + espacioEntreTablas;
      const xPos3 = margin + 2 * (anchoTabla + espacioEntreTablas);

      // Título de la sección
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('ANÁLISIS Y DESGLOSE', pageWidth / 2, yPos, { align: 'center' });
      const startYForTables = yPos + 8;

      // Preparar datos
      const analisisFinancieroDataDownload: [string, string][] = [
        ['Total Esperado', `$${reportData.estadisticasGenerales.totalVentasEsperado.toFixed(2)}`],
        ['Total Real (ventas)', `$${reportData.estadisticasGenerales.totalVentasReal.toFixed(2)}`],
        ['Descuentos', `$${reportData.estadisticasGenerales.totalDescuentos.toFixed(2)}`],
        ['% Descuento', `${reportData.estadisticasGenerales.porcentajeDescuento.toFixed(2)}%`]
      ];
      const totalAbonosAnalisisD = reportData.estadisticasGenerales.totalAbonos ?? reportData.totalAbonos ?? 0;
      if (totalAbonosAnalisisD > 0) {
        analisisFinancieroDataDownload.push(['Abonos a créditos', `$${totalAbonosAnalisisD.toFixed(2)}`]);
        analisisFinancieroDataDownload.push(['Total ingresos', `$${(reportData.estadisticasGenerales.totalIngresos ?? reportData.estadisticasGenerales.totalVentasReal + totalAbonosAnalisisD).toFixed(2)}`]);
      }

      let ventasPorTipoPagoData: any[][] = [];
      if (reportData.estadisticasGenerales.ventasPorTipoPago) {
        const todosLosTipos = new Set([
          ...Object.keys(reportData.estadisticasGenerales.ventasPorTipoPago || {}),
          ...Object.keys(reportData.estadisticasGenerales.montosCanceladosPorTipoPago || {})
        ]);
        
        ventasPorTipoPagoData = Array.from(todosLosTipos)
          .map(tipo => {
            const total = reportData.estadisticasGenerales.ventasPorTipoPago?.[tipo] || 0;
            const montoCancelado = reportData.estadisticasGenerales.montosCanceladosPorTipoPago?.[tipo] || 0;
            const monto = total > 0 ? total : montoCancelado;
            return [tipo.length > 15 ? tipo.substring(0, 15) + '...' : tipo, `$${Number(monto).toFixed(2)}`];
          });
      }

      let ventasPorEstadoData: any[][] = [];
      if (reportData.estadisticasGenerales.ventasPorEstado) {
        ventasPorEstadoData = Object.entries(reportData.estadisticasGenerales.ventasPorEstado).map(([estado, cantidad]) => [
          estado.charAt(0).toUpperCase() + estado.slice(1),
          cantidad.toString()
        ]);
      }

      // Dibujar las 3 tablas una al lado de la otra en la misma posición Y
      let maxY = startYForTables;

      // Tabla 1: Análisis Financiero (Rojo)
      autoTable(doc, {
        startY: startYForTables,
        head: [['Análisis Financiero', '']],
        body: analisisFinancieroDataDownload,
        theme: 'striped',
        headStyles: { fillColor: [231, 76, 60], textColor: 255, fontStyle: 'bold', fontSize: 9 },
        bodyStyles: { fontSize: 7, cellPadding: 2.5 },
        columnStyles: {
          0: { cellWidth: anchoTabla * 0.5, fontStyle: 'bold' },
          1: { cellWidth: anchoTabla * 0.5, halign: 'right' }
        },
        margin: { left: xPos1, right: pageWidth - xPos1 - anchoTabla },
        tableWidth: anchoTabla,
        showHead: 'firstPage',
        didParseCell: (data: any) => {
          if (data.section === 'head') {
            data.cell.colSpan = 2;
          }
        },
        didDrawPage: (data: any) => {
          maxY = Math.max(maxY, data.cursor.y);
        }
      });

      // Tabla 2: Ventas por Tipo de Pago (Verde)
      autoTable(doc, {
        startY: startYForTables,
        head: [['Tipo de Pago', 'Monto']],
        body: ventasPorTipoPagoData.length > 0 ? ventasPorTipoPagoData : [['Sin datos', '-']],
        theme: 'striped',
        headStyles: { fillColor: [39, 174, 96], textColor: 255, fontStyle: 'bold', fontSize: 9 },
        bodyStyles: { fontSize: 7, cellPadding: 2.5 },
        columnStyles: {
          0: { cellWidth: anchoTabla * 0.6 },
          1: { cellWidth: anchoTabla * 0.4, halign: 'right' }
        },
        margin: { left: xPos2, right: pageWidth - xPos2 - anchoTabla },
        tableWidth: anchoTabla,
        showHead: 'firstPage',
        didDrawPage: (data: any) => {
          maxY = Math.max(maxY, data.cursor.y);
        }
      });

      // Tabla 3: Ventas por Estado (Azul)
      autoTable(doc, {
        startY: startYForTables,
        head: [['Estado', 'Cantidad']],
        body: ventasPorEstadoData.length > 0 ? ventasPorEstadoData : [['Sin datos', '-']],
        theme: 'striped',
        headStyles: { fillColor: [52, 152, 219], textColor: 255, fontStyle: 'bold', fontSize: 9 },
        bodyStyles: { fontSize: 7, cellPadding: 2.5 },
        columnStyles: {
          0: { cellWidth: anchoTabla * 0.6 },
          1: { cellWidth: anchoTabla * 0.4, halign: 'right' }
        },
        margin: { left: xPos3, right: margin },
        tableWidth: anchoTabla,
        showHead: 'firstPage',
        didDrawPage: (data: any) => {
          maxY = Math.max(maxY, data.cursor.y);
        }
      });

      // Actualizar posición Y con la tabla más alta
      yPos = Math.max(
        (doc as any).lastAutoTable?.finalY || maxY,
        maxY
      ) + 8;

      // ========== FOOTER ==========
      const totalPages = doc.getNumberOfPages();
      for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(127, 140, 141);
        doc.text(
          `Página ${i} de ${totalPages}`,
          pageWidth / 2,
          doc.internal.pageSize.getHeight() - 10,
          { align: 'center' }
        );
        doc.text(
          `Generado: ${new Date().toLocaleString('es-MX')}`,
          pageWidth - margin,
          doc.internal.pageSize.getHeight() - 10,
          { align: 'right' }
        );
      }

      // Descargar PDF
      const fechaActual = getFechaMexico();
      const tipoReporteNombre = reportData.modo === 'single' ? 'diario' : reportData.modo === 'range' || reportData.modo === 'multiple' ? 'rango' : 'personalizado';
      const nombreArchivo = `reporte_ventas_${tipoReporteNombre}_${fechaActual}.pdf`;
      
      doc.save(nombreArchivo);
      await showSuccess("Reporte descargado como PDF correctamente");
    } catch (error) {
      console.error("ERROR en downloadReport:", error);
      const errorMessage = error instanceof Error ? error.message : "Error desconocido";
      await showError("Error al descargar el reporte: " + errorMessage);
    }
  };

  // Función helper para formatear fechas. Strings "YYYY-MM-DD" se parsean como mediodía local
  // para que la fecha no se desfase un día (p. ej. al mostrar la fecha del reporte).
  const formatMexicoDate = (dateString: string | Date, options?: Intl.DateTimeFormatOptions) => {
    let date: Date;
    if (typeof dateString === 'string') {
      const s = dateString.trim();
      date = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T12:00:00') : new Date(s);
    } else {
      date = dateString;
    }
    return date.toLocaleDateString('es-MX', options);
  };


  // Función para abrir modal de vista previa de PDF de cotización
  const handleGenerateCotizacionPDF = (data: {
    cliente: string | { id_cliente: number; nombre: string; apellidos: string; email?: string; rfc?: string };
    fecha: string;
    id_sucursal?: number;
    productos: { id_producto: number; nombre: string; cantidad: number; precio: number }[];
    descuento?: number;
    porcentaje_garantia?: number;
    aplica_garantia?: boolean;
    tipo_garantia?: string | null;
    observaciones?: string;
    folio?: number;
  }) => {
    setCurrentCotizacionData(data);
    setShowCotizacionPdfModal(true);
    setLoadingCotizacionPdf(true);

    try {
      // Obtener información de sucursal
      const sucursalInfo = sucursales.find(s => s.id_sucursal === data.id_sucursal);
      const sucursalNombre = sucursalInfo?.nombre || 'PROVEEDORA ELÉCTRICA';
      const sucursalDireccion = sucursalInfo?.direccion || 'Villaflores, Chiapas';
      const sucursalTelefono = sucursalInfo?.telefono || '';

      // Generar PDF
      const blob = generarPDFCotizacion({
        ...data,
        sucursalNombre,
        sucursalDireccion,
        sucursalTelefono
      });

      // Crear URL del blob
      const url = URL.createObjectURL(blob);
      setCotizacionPdfUrl((prevUrl) => {
        if (prevUrl) URL.revokeObjectURL(prevUrl);
        return url;
      });
    } catch (err) {
      console.error('Error al generar PDF de cotización:', err);
      showError('Error al generar el PDF de la cotización');
    } finally {
      setLoadingCotizacionPdf(false);
    }
  };

  // Función para cerrar modal de PDF
  const closeCotizacionPdfModal = () => {
    setShowCotizacionPdfModal(false);
    setCurrentCotizacionData(null);
    if (cotizacionPdfUrl) {
      URL.revokeObjectURL(cotizacionPdfUrl);
      setCotizacionPdfUrl(null);
    }
  };

  // Mantener función antigua para compatibilidad (deprecated)
  const generateCotizacionPDF = (data: {
    cliente: string | { id_cliente: number; nombre: string; apellidos: string; email?: string; rfc?: string };
    fecha: string;
    id_sucursal?: number;
    productos: { id_producto: number; nombre: string; cantidad: number; precio: number }[];
    descuento?: number;
    porcentaje_garantia?: number;
    aplica_garantia?: boolean;
    tipo_garantia?: string | null;
    observaciones?: string;
    folio?: number;
    totalFinal?: number;
  }) => {
    // Redirigir a la nueva función con modal
    handleGenerateCotizacionPDF(data);
  };

  // Versión antigua con HTML (comentada, mantener por si se necesita)
  const generateCotizacionPDF_OLD_HTML = (data: {
    cliente: string | { id_cliente: number; nombre: string; apellidos: string; email?: string; rfc?: string };
    fecha: string;
    id_sucursal?: number;
    productos: { id_producto: number; nombre: string; cantidad: number; precio: number }[];
    descuento?: number;
    porcentaje_garantia?: number;
    aplica_garantia?: boolean;
    tipo_garantia?: string | null;
    observaciones?: string;
  }) => {
    const clienteNombre =
      data.cliente === "Público en general"
        ? "Público en general"
        : data.cliente;
    const fechaCotizacion = new Date(data.fecha).toLocaleDateString("es-ES", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });

    // Obtener información de sucursal
    const sucursalInfo = sucursales.find(
      (s) => s.id_sucursal === data.id_sucursal
    );
    const sucursalNombre = sucursalInfo?.nombre || "SUCURSAL NO ESPECIFICADA";
    const sucursalDireccion = sucursalInfo?.direccion || "Villaflores, Chiapas";

    // Filtrar productos vacíos antes de calcular totales
    const productosValidos = data.productos.filter((p: { id_producto: number; nombre: string }) =>
      p.id_producto &&
      p.id_producto !== 0 &&
      p.nombre &&
      p.nombre.trim() !== ''
    );

    // Calcular totales
    let subtotal = 0;
    const productosDetalle = productosValidos.map((producto: { id_producto: number; nombre: string; cantidad: number; precio: number }) => {
      const cantidad = Number(producto.cantidad) || 0;
      const precio = Number(producto.precio) || 0;
      const total = cantidad * precio;
      subtotal += total;
      return {
        ...producto,
        cantidad,
        precio,
        total,
      };
    });

    // NUEVO: Calcular descuento de garantía PRIMERO (sobre el subtotal)
    const porcentajeGarantiaData = Number(data.porcentaje_garantia) || 0;
    const descuentoGarantia = porcentajeGarantiaData > 0 ? (subtotal * porcentajeGarantiaData) / 100 : 0;
    const subtotalConGarantia = subtotal - descuentoGarantia;


    // FIX: Usar data.descuento si está disponible (desde BD), sino usar estado local
    const descuentoUsado = data.descuento !== undefined && data.descuento !== null
      ? data.descuento
      : descuento;
    // Aplicar descuento % sobre el subtotal con garantía aplicada
    const descuentoAplicado = descuentoUsado > 0 ? (subtotalConGarantia * descuentoUsado) / 100 : 0;
    const totalFinal =
      aplicarTotalManual && totalManual
        ? parseFloat(totalManual)
        : subtotalConGarantia - descuentoAplicado;

    const cotizacionHTML = `
    <!DOCTYPE html>
    <html>
    <head>
        <title>Cotización - ${sucursalNombre}</title>
        <style>
            body { 
                font-family: Arial, sans-serif; 
                margin: 20px; 
                font-size: 12px; 
                line-height: 1.4;
                color: #333;
            }
            .header { 
                text-align: center; 
                margin-bottom: 30px; 
                border: 2px solid #e74c3c;
                border-radius: 10px;
                padding: 20px;
                background: linear-gradient(135deg, #ffffff 0%, #f8f9fa 100%);
                box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
                position: relative;
            }
            .company-name {
                font-size: 28px;
                font-weight: bold;
                color: #e74c3c;
                text-transform: uppercase;
                letter-spacing: 1px;
                margin: 0 0 5px 0;
                text-shadow: 1px 1px 2px rgba(0,0,0,0.1);
            }
            .company-subtitle {
                font-size: 14px;
                color: #27ae60;
                font-weight: bold;
                margin: 0 0 15px 0;
            }
            .document-title {
                font-size: 24px;
                color: #2c3e50;
                font-weight: bold;
                margin: 10px 0;
                border-bottom: 2px solid #3498db;
                padding-bottom: 5px;
                display: inline-block;
            }
            .cotizacion-info {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 20px;
                margin: 20px 0;
                background: #f8f9fa;
                padding: 15px;
                border-radius: 8px;
                border: 1px solid #e9ecef;
            }
            .info-section {
                background: white;
                padding: 12px;
                border-radius: 6px;
                border-left: 4px solid #3498db;
            }
            .info-title {
                font-weight: bold;
                color: #2c3e50;
                margin-bottom: 8px;
                font-size: 14px;
            }
            .info-item {
                margin: 4px 0;
                font-size: 12px;
            }
            .productos-table {
                width: 100%;
                border-collapse: collapse;
                margin: 20px 0;
                background: white;
                border-radius: 8px;
                overflow: hidden;
                box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            }
            .productos-table th {
                background: linear-gradient(135deg, #34495e 0%, #2c3e50 100%);
                color: white;
                padding: 12px 8px;
                text-align: left;
                font-weight: bold;
                font-size: 11px;
                text-transform: uppercase;
            }
            .productos-table td {
                padding: 10px 8px;
                border-bottom: 1px solid #ecf0f1;
                font-size: 11px;
            }
            .productos-table tr:nth-child(even) {
                background: #f8f9fa;
            }
            .productos-table tr:hover {
                background: #e8f4fd;
            }
            .totales-section {
                margin-top: 20px;
                background: linear-gradient(135deg, #fff3cd 0%, #ffeaa7 100%);
                padding: 15px;
                border-radius: 8px;
                border: 1px solid #ffc107;
            }
            .totales-grid {
                display: grid;
                grid-template-columns: 1fr auto;
                gap: 10px;
                align-items: center;
            }
            .total-row {
                display: contents;
            }
            .total-label {
                font-weight: bold;
                text-align: right;
                color: #2c3e50;
            }
            .total-value {
                font-weight: bold;
                text-align: right;
                color: #2c3e50;
                min-width: 100px;
            }
            .final-total {
                font-size: 18px;
                color: #e74c3c;
                border-top: 2px solid #e74c3c;
                padding-top: 8px;
                margin-top: 8px;
            }
            .datos-bancarios {
                margin-top: 20px;
                padding: 15px;
                background: linear-gradient(135deg, #e8f5e8 0%, #d4edda 100%);
                border-radius: 8px;
                border: 1px solid #28a745;
                border-left: 4px solid #28a745;
            }
            .datos-bancarios h4 {
                color: #155724;
                margin: 0 0 15px 0;
                font-size: 16px;
                display: flex;
                align-items: center;
            }
            .datos-bancarios h4:before {
                content: "";
                margin-right: 8px;
                font-size: 18px;
            }
            .datos-grid {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 15px;
            }
            .dato-item {
                background: white;
                padding: 8px 12px;
                border-radius: 4px;
                border: 1px solid #c3e6cb;
                display: flex;
                justify-content: space-between;
                align-items: center;
            }
            .dato-label {
                font-weight: bold;
                color: #155724;
                font-size: 11px;
            }
            .dato-value {
                font-family: 'Courier New', monospace;
                font-weight: bold;
                color: #2c3e50;
                font-size: 12px;
                background: #f8f9fa;
                padding: 2px 6px;
                border-radius: 3px;
                border: 1px solid #dee2e6;
            }
            .transferencia-note {
                margin-top: 10px;
                padding: 8px;
                background: #fff3cd;
                border-radius: 4px;
                border: 1px solid #ffc107;
                font-size: 11px;
                color: #856404;
                text-align: center;
            }
            .terms {
                margin-top: 30px;
                padding: 15px;
                background: #e8f4fd;
                border-radius: 8px;
                border-left: 4px solid #3498db;
            }
            .terms h4 {
                color: #2c3e50;
                margin: 0 0 10px 0;
                font-size: 14px;
            }
            .terms ul {
                margin: 0;
                padding-left: 20px;
                color: #34495e;
            }
            .terms li {
                margin: 5px 0;
                font-size: 11px;
            }
            .footer {
                margin-top: 30px;
                text-align: center;
                padding: 15px;
                border-top: 2px solid #e74c3c;
                background: linear-gradient(135deg, #f8f9fa 0%, #ffffff 100%);
                border-radius: 8px;
                font-size: 10px;
                color: #7f8c8d;
            }
            .highlight {
                background: #fff3cd;
                padding: 2px 4px;
                border-radius: 3px;
            }
            @media print {
                body { margin: 0; font-size: 10px; }
                .header { margin-bottom: 15px; }
                .company-name { font-size: 24px; }
                .document-title { font-size: 20px; }
                .datos-grid { grid-template-columns: 1fr; gap: 8px; }
            }
        </style>
    </head>
    <body>
        <div class="header">
            <div class="company-name">${sucursalNombre}</div>
            <div class="document-title">COTIZACIÓN</div>
        </div>

        <div class="cotizacion-info">
            <div class="info-section">
                <div class="info-title"> Información de la Cotización</div>
                <div class="info-item"><strong>Número:</strong> <span class="highlight">COT-${Date.now()}</span></div>
                <div class="info-item"><strong>Fecha:</strong> ${fechaCotizacion}</div>
                <div class="info-item"><strong>Vigencia:</strong> 30 días</div>
                <div class="info-item"><strong>Sucursal:</strong> ${
                  sucursales.find((s) => s.id_sucursal === selectedSucursal)
                    ?.nombre || "No especificada"
                }</div>
                
                <div style="margin-top: 15px; padding-top: 10px; border-top: 1px solid #e9ecef;">
                    <div class="info-title" style="font-size: 12px; color: #27ae60;"> Datos para Transferencia</div>
                    <div class="info-item" style="font-size: 10px;"><strong>Nombre:</strong> ${sucursalNombre}</div>
                </div>
            </div>
            <div class="info-section">
                <div class="info-title"> Información del Cliente</div>
                <div class="info-item"><strong>Cliente:</strong> ${clienteNombre}</div>
                <div class="info-item"><strong>Fecha de cotización:</strong> ${new Date().toLocaleDateString(
                  "es-ES"
                )}</div>
                ${
                  observaciones
                    ? `<div class="info-item"><strong>Observaciones:</strong> ${observaciones}</div>`
                    : ""
                }
            </div>
        </div>

        <h3 style="color: #2c3e50; margin: 20px 0 10px 0; font-size: 16px;"> Productos Cotizados</h3>
        <table class="productos-table">
            <thead>
                <tr>
                    <th style="width: 50px;">Cant.</th>
                    <th>Descripción del Producto</th>
                    <th style="width: 100px;">Precio Unit.</th>
                    <th style="width: 100px;">Total</th>
                </tr>
            </thead>
            <tbody>
                ${productosDetalle
                  .map(
                    (producto: { id_producto: number; nombre: string; cantidad: number; precio: number; total: number }) => `
                    <tr>
                        <td style="text-align: center; font-weight: bold;">${
                          producto.cantidad
                        }</td>
                        <td>
                            <strong>${producto.nombre}</strong>
                            <br><small style="color: #666;">Código: ${
                              producto.id_producto
                            }</small>
                        </td>
                        <td style="text-align: right;">$${Number(producto.precio || 0).toFixed(
                          2
                        )}</td>
                        <td style="text-align: right; font-weight: bold;">$${Number(producto.total || 0).toFixed(
                          2
                        )}</td>
                    </tr>
                `
                  )
                  .join("")}
            </tbody>
        </table>

        <div class="totales-section">
            <h4 style="margin: 0 0 15px 0; color: #2c3e50; font-size: 16px;"> Resumen de Totales</h4>
            <div class="totales-grid">
                ${
                  descuentoGarantia > 0
                    ? `
                    <div class="total-row">
                        <div class="total-label">Subtotal Productos:</div>
                        <div class="total-value">$${subtotal.toFixed(2)}</div>
                    </div>
                    <div class="total-row">
                        <div class="total-label">Descuento Garantía ${data.tipo_garantia ? `(${data.tipo_garantia.replace(/_/g, ' ')})` : ''} (${porcentajeGarantiaData}%):</div>
                        <div class="total-value" style="color: #10b981;">-$${descuentoGarantia.toFixed(
                          2
                        )}</div>
                    </div>
                `
                    : ""
                }
                ${
                  descuentoUsado > 0
                    ? `
                    <div class="total-row">
                        <div class="total-label">Descuento (${descuentoUsado}%):</div>
                        <div class="total-value" style="color: #e74c3c;">-$${descuentoAplicado.toFixed(
                          2
                        )}</div>
                    </div>
                `
                    : ""
                }
                <div class="total-row" style="border-top: 1px solid #ddd; padding-top: 8px; margin-top: 8px;">
                    <div class="total-label">Subtotal (sin IVA):</div>
                    <div class="total-value">$${(totalFinal / 1.16).toFixed(2)}</div>
                </div>
                <div class="total-row">
                    <div class="total-label">IVA (16%):</div>
                    <div class="total-value">$${(totalFinal - (totalFinal / 1.16)).toFixed(2)}</div>
                </div>
                <div class="total-row final-total">
                    <div class="total-label">TOTAL:</div>
                    <div class="total-value">$${totalFinal.toFixed(2)}</div>
                </div>
            </div>
        </div>

        <div class="terms">
            <h4> Términos y Condiciones</h4>
            <ul>
                <li>Esta cotización tiene una vigencia de 30 días a partir de la fecha de emisión.</li>
                <li>Los precios están sujetos a cambios sin previo aviso.</li>
                <li>Para proceder con la compra, favor de confirmar disponibilidad.</li>
                <li>Garantía de 12 meses en productos nuevos.</li>
                <li>Para proceder con la compra, favor de confirmar disponibilidad</li>
            </ul>
        </div>

        <div class="footer">
            <p><strong>${sucursalNombre}</strong></p>
            <p>${sucursalDireccion}</p>
            <p>Cotización generada el ${new Date().toLocaleString("es-ES")}</p>
        </div>
    </body>
    </html>
  `;

    // NUEVA LÓGICA: Manejo de ventanas emergentes bloqueadas
    try {
      const printWindow = window.open(
        "",
        "_blank",
        "width=800,height=600,scrollbars=yes"
      );

      // Verificar si la ventana se abrió correctamente
      if (
        !printWindow ||
        printWindow.closed ||
        typeof printWindow.closed === "undefined"
      ) {
        // Ventanas emergentes bloqueadas
        setCotizacionHtmlContent(cotizacionHTML);
        setShowPopupWarning(true);
        return;
      }

      // Si la ventana se abrió correctamente
      printWindow.document.write(cotizacionHTML);
      printWindow.document.close();
      printWindow.print();
    } catch (error) {
      // Error al intentar abrir la ventana
      setCotizacionHtmlContent(cotizacionHTML);
      setShowPopupWarning(true);
    }
  };


  const abrirModalCancelacion = async (venta: ExtendedVenta) => {
    if (venta.estado === "cancelada") {
      await showError("Esta venta ya está cancelada");
      return;
    }

    const estaFacturada = (venta as any).cfdi_status === "timbrado" && (venta as any).cfdi_uuid;
    if (estaFacturada) {
      await showError(
        "No se puede cancelar una venta ya facturada (timbrada). Debe cancelar el CFDI en el SAT si aplica."
      );
      return;
    }

    const fechaVenta = convertirFechaMexico(venta.fecha);
    const fechaHoy = getFechaMexico();

    if (fechaVenta !== fechaHoy && !isAdmin) {
      await showError(
        "Solo se pueden cancelar ventas del día actual. Contacte al administrador."
      );
      return;
    }

    setVentaACancelar(venta);
    setCancelacionForm({
      motivo_cancelacion: "",
      observaciones_cancelacion: "",
      password_autorizacion: "",
    });
    setShowCancelModal(true);
  };

  const cancelarVenta = async () => {
    if (!ventaACancelar) return;

    try {
      if (!cancelacionForm.motivo_cancelacion) {
        await showError("Debe seleccionar un motivo de cancelación");
        return;
      }

      const motivoSeleccionado = motivosCancelacion.find(
        (m) => m.id === cancelacionForm.motivo_cancelacion
      );

      if (motivoSeleccionado?.requiere_autorizacion && !isAdmin) {
        if (!cancelacionForm.password_autorizacion) {
          await showError("Este motivo requiere autorización administrativa");
          return;
        }

        const autorizacionValida = await validarAutorizacionAdmin(
          cancelacionForm.password_autorizacion
        );
        if (!autorizacionValida) {
          await showError("Contraseña de autorización incorrecta");
          return;
        }
      }

      const confirmacion = await showConfirm(`
CONFIRMAR CANCELACIÓN DE VENTA

Ticket: #${ventaACancelar.id_venta}
Cliente: ${getClientName(ventaACancelar)}
Total: $${formatTotal(ventaACancelar.total)}
Motivo: ${motivoSeleccionado?.descripcion}

IMPORTANTE:
- La venta será marcada como CANCELADA
- El folio se mantendrá para auditoría
- Esta acción NO se puede deshacer
- Se guardará registro completo para auditoría

¿Confirma la cancelación?`);

      if (!confirmacion) return;

      setLoading(true);

      const datosCancelacion = {
        id_venta: ventaACancelar.id_venta,
        motivo_cancelacion: cancelacionForm.motivo_cancelacion,
        descripcion_motivo: motivoSeleccionado?.descripcion,
        observaciones_cancelacion: cancelacionForm.observaciones_cancelacion,
        fecha_cancelacion: getTimestampMexico(),
        usuario_cancelo: user?.nombre || "",
        autorizado_por: motivoSeleccionado?.requiere_autorizacion
          ? "Administrador"
          : null,
        venta_original: JSON.stringify(ventaACancelar),
        sucursal_cancelacion: user?.sucursal || selectedSucursal,
      };

      const response = await api.post(
        `/ventas/${ventaACancelar.id_venta}/cancelar`,
        datosCancelacion
      );

      if (response.status === 200) {
        await fetchVentas();
        // Recargar también el listado de ventas en efectivo si el modal está abierto
        if (showCancelacionesModal) {
          await cargarVentasEfectivo();
        }
        setShowCancelModal(false);
        setVentaACancelar(null);
        await showSuccess(`Venta #${ventaACancelar.id_venta} cancelada exitosamente`);

        if (await showConfirm("¿Desea imprimir comprobante de cancelación?")) {
          generateCancelationReceipt({
            venta: ventaACancelar,
            motivo: motivoSeleccionado?.descripcion || "",
            fecha_cancelacion: getTimestampMexico(),
            usuario: user?.nombre || "",
            observaciones: cancelacionForm.observaciones_cancelacion,
          });
        }
      }
    } catch (error) {
      console.error("Error al cancelar venta:", error);
      const errorMessage = error instanceof Error ? error.message : "Error desconocido";
      await showError(
        `Error al cancelar la venta: ${errorMessage}`
      );
    } finally {
      setLoading(false);
    }
  };

  const validarAutorizacionAdmin = async (
    password: string
  ): Promise<boolean> => {
    try {
      const response = await api.post("/auth/validar-admin", { password });
      return response.status === 200;
    } catch (error) {
      console.error("Error validando autorización:", error);
      return false;
    }
  };

  const generateCancelationReceipt = (datos: any) => {
    const clienteNombre = getClientName(datos.venta);

    const receiptHTML = `
<!DOCTYPE html>
<html>
<head>
    <title>Comprobante de Cancelación - ${sucursalNombre}</title>
    <style>
        body { font-family: 'Courier New', monospace; font-size: 12px; line-height: 1.4; margin: 20px; }
        .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 15px; }
        .company-name { font-size: 18px; font-weight: bold; margin-bottom: 5px; }
        .document-title { font-size: 14px; font-weight: bold; color: #d32f2f; }
        .section { margin: 15px 0; padding: 10px; border: 1px solid #ddd; }
        .label { font-weight: bold; }
        .canceled-stamp { 
            font-size: 24px; 
            font-weight: bold; 
            color: #d32f2f; 
            text-align: center; 
            border: 3px solid #d32f2f; 
            padding: 10px; 
            margin: 20px 0;
            transform: rotate(-15deg);
        }
        .footer { text-align: center; margin-top: 20px; border-top: 1px solid #000; padding-top: 10px; }
    </style>
</head>
<body>
    <div class="header">
        <div class="company-name">${sucursalNombre}</div>
        <div class="document-title">COMPROBANTE DE CANCELACIÓN</div>
    </div>

    <div class="canceled-stamp">VENTA CANCELADA</div>

    <div class="section">
        <div><span class="label">Folio Cancelado:</span> #${
          datos.venta.id_venta
        }</div>
        <div><span class="label">Cliente:</span> ${clienteNombre}</div>
        <div><span class="label">Fecha Venta Original:</span> ${new Date(
          datos.venta.fecha
        ).toLocaleString("es-ES")}</div>
        <div><span class="label">Total Original:</span> $${formatTotal(
          datos.venta.total
        )}</div>
    </div>

    <div class="section">
        <div><span class="label">Fecha de Cancelación:</span> ${datos.fecha_cancelacion.toLocaleString(
          "es-ES"
        )}</div>
        <div><span class="label">Cancelado por:</span> ${datos.usuario}</div>
        <div><span class="label">Motivo:</span> ${datos.motivo}</div>
        ${
          datos.observaciones
            ? `<div><span class="label">Observaciones:</span> ${datos.observaciones}</div>`
            : ""
        }
    </div>

    <div class="section">
        <div class="label">Productos Cancelados:</div>
        ${getProductsList(datos.venta)}
    </div>

    <div class="footer">
        <p><strong>IMPORTANTE:</strong></p>
        <p>Esta venta ha sido cancelada y no es válida para efectos fiscales.</p>
        <p>El folio se mantiene para fines de auditoría y control interno.</p>
        <p>Comprobante generado: ${new Date().toLocaleString("es-ES")}</p>
    </div>
</body>
</html>`;

    const printWindow = window.open("", "_blank");
    if (printWindow) {
      printWindow.document.write(receiptHTML);
      printWindow.document.close();
      printWindow.print();
    }
  };

  // REEMPLAZAR la función onSubmit con esta versión:
  const onSubmit = async (data: SaleFormData) => {
    setError(null);

    // Ya no se requiere esta validación ya que los cascos se manejan por producto

    // VALIDACIÓN MEJORADA: Precios modificados
    // Solo confirmar con el usuario si hay precios modificados, pero NO obligar descuento
    if (preciosModificados.size > 0) {
      // Confirmar cambios con el usuario
      if (!(await validarPreciosModificados())) {
        return; // Usuario canceló
      }
      // Ya no se obliga a aplicar descuento de cliente frecuente
      // El usuario puede editar precios libremente sin descuento adicional
    }

    // Validación de pagos
    if (!validarPagosAntesDEnviar()) {
      return;
    }

    try {
      // Validar productos
      const productsValid = data.productos.every(
        (p) => p.id_producto && p.nombre && p.cantidad > 0 && p.precio > 0
      );

      if (!productsValid) {
        setError(
          "Por favor completa todos los datos de los productos correctamente"
        );
        return;
      }

      // CORRECCIÓN: Validación de fecha SOLO para ventas normales
      if (!selectedSale && !esCotizacion) {
        const todayString = getFechaMexico();

        if (data.fecha < todayString) {
          setError("No se pueden registrar ventas con fechas pasadas");
          return;
        }
      }

      // Buscar cliente: primero por ID si estamos editando, luego por nombre
      let clienteEncontrado: Cliente | undefined;

      const clienteSale = selectedSale?.cliente;
      if (selectedSale && typeof clienteSale === 'object' && clienteSale !== null && 'id_cliente' in clienteSale) {
        // Modo edición: buscar por ID para evitar problemas si el nombre cambió
        clienteEncontrado = clientes.find(c => c.id_cliente === clienteSale.id_cliente);
      }

      // Si no se encontró por ID (o no estamos editando), buscar por nombre
      if (!clienteEncontrado) {
        clienteEncontrado = clientes.find(
          (c) => formatClientName(c) === data.cliente
        );
      }

      if (!clienteEncontrado) {
        setError(
          "Cliente no encontrado. Por favor, selecciona un cliente válido"
        );
        return;
      }

      await procesarVenta(data);
    } catch (error: any) {
      console.error("Error en onSubmit:", error);
      setError(error.message || "Error al procesar la venta");
      setLoading(false);
    }
  };

  const procesarVenta = async (data: SaleFormData) => {
    setError(null);

    const clienteEncontrado = clientes.find(
      (c) => formatClientName(c) === data.cliente
    );
    if (!clienteEncontrado) {
      setError(
        "Cliente no encontrado. Por favor, selecciona un cliente válido"
      );
      return;
    }

    const productosValidos = data.productos.filter((p) =>
      p.id_producto &&
      p.id_producto !== 0 &&
      p.nombre &&
      p.nombre.trim() !== ''
    );

    const detalles = productosValidos.map((p) => ({
      id_producto: Number(p.id_producto),
      cantidad: Number(p.cantidad),
      precio_unitario: Number(p.precio),
    }));

    

      const totalFinal = totalConDescuento;

      const observacionesFinales = observaciones || "";

      // Validar que selectedSucursal no sea null
      if (selectedSucursal === null) {
        await showError("Debes seleccionar una sucursal antes de guardar");
        setLoading(false);
        return;
      }

    try {      

      const ventaData = {
        id_cliente: clienteEncontrado.id_cliente,
        id_sucursal: selectedSucursal,
        fecha: data.fecha,
        id_tipo_pago: esCotizacion ? null : selectedTipoPago,
        observaciones: observacionesFinales,
        estado: esCotizacion ? "cotizacion" : data.estado,
        tipo_venta: esCotizacion ? null : (reembolsable ? 'A' : 'B'), // 'A' si está marcada, 'B' si no está marcada
        detalles: detalles,
        total: totalFinal, // SIEMPRE el total calculado automáticamente
        cliente_frecuente: clienteFrecuente,
        descuento: descuento > 0 ? descuento : null,
        // RESTAURADO: total_manual - Permite sobrescribir el total calculado
        total_manual: aplicarTotalManual && totalManual ? parseFloat(totalManual) : null,


        // NUEVO: Campos de garantía
        aplica_garantia: aplicaGarantia,
        tipo_garantia: aplicaGarantia 
          ? (tipoGarantia as 'DEFECTO_FABRICA' | 'REEMPLAZO_PRODUCTO' | 'AJUSTE_PRECIO' | 'OTRO')
          : undefined,
        porcentaje_garantia: aplicaGarantia && porcentajeGarantia > 0 ? porcentajeGarantia : undefined,
        folio_venta_original: aplicaGarantia && folioVentaOriginal && folioVentaOriginal.trim() !== ""
          ? folioVentaOriginal.trim().substring(0, 50)
          : undefined,
        observaciones_garantia: aplicaGarantia && observacionesGarantia && observacionesGarantia.trim() !== ""
          ? observacionesGarantia.trim()
          : undefined,
        fecha_garantia: aplicaGarantia ? getTimestampMexico() : undefined,
        id_usuario_autoriza: aplicaGarantia ? undefined : undefined, // TODO: Agregar ID del usuario cuando esté disponible

        // Métodos de pago (sin cambios)
        metodos_pago:
          !esCotizacion && pagoMultiple.metodos_pago.length > 0
            ? pagoMultiple.metodos_pago
            : null,
        total_pagado:
          !esCotizacion && pagoMultiple.total_pagado > 0
            ? pagoMultiple.total_pagado
            : null,
        cambio_entregado:
          !esCotizacion && pagoMultiple.cambio > 0 ? pagoMultiple.cambio : null,

        // NUEVO: Campos de IVA
        subtotal_sin_iva: totalSinIVA,
        monto_iva: montoIVA,
      };

      // LOG: rastreo de fecha enviada al backend (diagnóstico zona horaria)
      console.log("[VENTA FRONT] fecha que se envía al backend:", {
        dataFecha: data.fecha,
        tipo: typeof data.fecha,
        ventaDataFecha: ventaData.fecha,
      });

      // VALIDACIÓN PREVENTIVA: Verificar stock antes de enviar (solo para ventas, no cotizaciones)
      if (!esCotizacion) {
        for (const detalle of detalles) {
          // Buscar el producto en el estado global que contiene inventarios
          const productoConInventario = productos.find((p) => p.id_producto === detalle.id_producto);

          if (productoConInventario && productoConInventario.inventarios && Array.isArray(productoConInventario.inventarios)) {
            const inventarioSucursal = productoConInventario.inventarios.find(
              (inv: any) => inv.id_sucursal === selectedSucursal
            );

            if (inventarioSucursal) {
              const stockDisponible = Number(inventarioSucursal.stock) || 0;
              const cantidadSolicitada = Number(detalle.cantidad);

              // Si estamos editando una venta, obtener la cantidad original
              let cantidadOriginal = 0;
              if (selectedSale && selectedSale.detalles && Array.isArray(selectedSale.detalles)) {
                const detalleOriginal = selectedSale.detalles.find(
                  (d: any) => d.id_producto === detalle.id_producto
                );
                if (detalleOriginal) {
                  cantidadOriginal = Number(detalleOriginal.cantidad) || 0;
                }
              }

              // Calcular cuánto stock adicional se necesita
              const stockAdicionalNecesario = cantidadSolicitada - cantidadOriginal;

              // Solo validar si se está solicitando más stock del que había originalmente
              if (stockAdicionalNecesario > 0 && stockDisponible < stockAdicionalNecesario) {
                await showWarning(
                  `Stock insuficiente para ${productoConInventario.nombre}. ` +
                  `Disponible: ${stockDisponible}, Adicional necesario: ${stockAdicionalNecesario}`
                );
                return;
              }

              // Si es venta nueva (no edición), validar contra el stock total
              if (!selectedSale && stockDisponible < cantidadSolicitada) {
                await showWarning(
                  `Stock insuficiente para ${productoConInventario.nombre}. ` +
                  `Disponible: ${stockDisponible}, Solicitado: ${cantidadSolicitada}`
                );
                return;
              }
            }
          }
        }
      }

      setLoading(true);

      let response;
      if (selectedSale) {
        // Validar que id_venta exista antes de actualizar
        if (!selectedSale.id_venta) {
          await showError("Error: No se puede actualizar una venta sin ID");
          setLoading(false);
          return;
        }

        // NUEVO: Agregar información de cambios de precios para auditoría
        if (preciosModificados.size > 0 && !isAdmin && selectedSale.id_venta) {
          const cambiosPrecios = Array.from(preciosModificados).map((id) => {
            const producto = data.productos.find((p) => p.id_producto === id);
            const precioOriginal = preciosOriginales.get(id);
            return `Precio de ${producto?.nombre}: ${precioOriginal?.toFixed(
              2
            )} → ${Number(producto?.precio || 0).toFixed(2)}`;
          });

          await notificarCambiosAdmin(
            selectedSale.id_venta,
            [...cambiosRealizados, ...cambiosPrecios],
            "precios_modificados"
          );
        }

        response = await updateVenta(selectedSale.id_venta, ventaData);
      } else {
        response = await createVenta(ventaData);
      }

      await fetchVentas();

      // NUEVO: Recargar productos para actualizar stock en tiempo real
      await fetchProductos();

      // Guardar métodos de pago solo para ventas nuevas (no cotizaciones)
      if (
        !selectedSale &&
        !esCotizacion &&
        response &&
        pagoMultiple.metodos_pago.length > 0
      ) {
        const ventaId = response.id_venta || Date.now();
        setVentasConMetodosPago((prev) =>
          new Map(prev).set(ventaId, {
            metodos_pago: pagoMultiple.metodos_pago,
            total_pagado: pagoMultiple.total_pagado,
            cambio: pagoMultiple.cambio,
          })
        );
      }

      // Lógica de éxito (sin cambios en esta parte)
      if (esCotizacion) {
        if (!selectedSale) {
          const generarPDF = await showConfirm(
            "Cotización guardada correctamente. ¿Deseas generar el PDF ahora?"
          );
          if (generarPDF) {
            generateCotizacionPDF({
              ...data,
              descuento: descuento > 0 ? descuento : 0,
              // NUEVO: Agregar datos de garantía
              aplica_garantia: aplicaGarantia,
              tipo_garantia: aplicaGarantia ? tipoGarantia : null,
              porcentaje_garantia: aplicaGarantia && porcentajeGarantia > 0 ? porcentajeGarantia : undefined,
              // FIX: Pasar el total real para que el PDF muestre el valor correcto
              totalFinal: aplicarTotalManual && totalManual ? parseFloat(totalManual) : totalConDescuento,
              // FIX: Incluir observaciones en el PDF
              observaciones: observaciones || '',
            });
          }
        } else {
          await showSuccess("Cotización actualizada correctamente");
        }
      } else {
        if (!selectedSale && response) {
          // Crear objeto de venta para ticket con total calculado
          const ventaParaTicket: ExtendedVenta = {
            id_venta: response.id_venta || Date.now(),
            folio: response.folio || Date.now(),
            id_cliente: clienteEncontrado.id_cliente,
            cliente:
              clienteEncontrado.id_cliente === 0
                ? "Público en general"
                : {
                    id_cliente: clienteEncontrado.id_cliente,
                    nombre: clienteEncontrado.nombre || "",
                    apellidos: clienteEncontrado.apellidos || "",
                    email: clienteEncontrado.email,
                  },
            fecha: data.fecha,
            estado: data.estado as "pendiente" | "completada" | "cancelada",
            total: totalFinal, // Usar el total calculado
            detalles: detalles.map((det, index) => ({
              id_detalle_venta: index + 1,
              id_producto: det.id_producto,
              cantidad: det.cantidad,
              precio_unitario: det.precio_unitario,
              subtotal: det.cantidad * det.precio_unitario,
              producto: {
                id_producto: det.id_producto,
                nombre:
                  data.productos.find((p) => p.id_producto === det.id_producto)
                    ?.nombre || "",
                precio_venta: det.precio_unitario,
              },
            })),
            id_sucursal: selectedSucursal,
            id_tipo_pago: selectedTipoPago,
            observaciones: observacionesFinales,
            sucursal: sucursales.find(
              (s) => s.id_sucursal === selectedSucursal
            ),
            tipoPago: tiposPago.find(
              (t) => t.id_tipo_pago === selectedTipoPago
            ),
          };

          const imprimirTicket = await showConfirm(
            "Venta registrada correctamente! ¿Deseas imprimir el ticket?"
          );
          if (imprimirTicket) {
            if (pagoMultiple.metodos_pago.length > 0) {
              await generateTicketWithMultiplePayments(
                ventaParaTicket,
                pagoMultiple.metodos_pago,
                pagoMultiple.cambio
              );
            } else {
              await generateTicketWithMultiplePayments(ventaParaTicket);
            }
          }
        } else {
          await showSuccess("Venta actualizada correctamente");
        }
      }

      // Cerrar modal y limpiar formulario
      setIsModalOpen(false);
      setSelectedSale(null);
      reset();

      
      setPreciosOriginales(new Map());
      setPreciosModificados(new Set());
      setDescuentoObligatorio({ activo: false, motivo: "", porcentaje: 0 });
      setDescuentoPersonalizado(0);
      setUsarDescuentoPersonalizado(false);

      // Reiniciar valores (sin cambios)
      setSelectedSucursal(sucursalVendedor);
      if (tiposPago.length > 0) {
        setSelectedTipoPago(tiposPago[0].id_tipo_pago);
      }

      setClienteFrecuente(false);
      setDescuento(0);
      setObservaciones("");
      setCambiosRealizados([]);
      setEsCotizacion(false);
      // NUEVO: Resetear campos de garantía
      setAplicaGarantia(false);
      setTipoGarantia("DEFECTO_FABRICA");
      setPorcentajeGarantia(0);
      setFolioVentaOriginal("");
      setObservacionesGarantia("");
      resetearPagosMultiples();
    } catch (err: any) {
      console.error("Error creating/updating venta:", err);

      let errorMessage =
        "Error al guardar. Por favor, verifica los datos e intenta nuevamente.";

      // Manejar errores específicos de stock/inventario
      if (err.message) {
        if (err.message.includes('Error de inventario:') ||
            err.message.includes('No hay suficiente stock') ||
            err.message.includes('Stock insuficiente') ||
            err.message.includes('No se puede reducir el stock')) {
          // Extraer el mensaje limpio del error
          errorMessage = err.message.replace('Error de inventario:', '').trim();
          setError(errorMessage);
          await showWarning(errorMessage);
          return;
        }
        errorMessage = err.message;
      } else if (err.response && err.response.data) {
        errorMessage = err.response.data.message || errorMessage;
      }

      setError(errorMessage);
      await showError(`Error: ${errorMessage}`);
    } finally {
      setLoading(false);
    }
  };

  
  // Funciones para manejar ventanas emergentes bloqueadas
  const abrirCotizacionEnNuevaPestana = async () => {
    try {
      const printWindow = window.open("", "_blank");

      if (printWindow) {
        printWindow.document.write(cotizacionHtmlContent);
        printWindow.document.close();
        printWindow.focus();

        setShowPopupWarning(false);
        setCotizacionHtmlContent("");

        setTimeout(() => {
          printWindow.print();
        }, 500);
      } else {
        await showWarning(
          "No se pudo abrir la ventana. Por favor, habilita las ventanas emergentes en tu navegador."
        );
      }
    } catch (error) {
      await showError("Error al abrir la ventana de impresión");
    }
  };

  const descargarCotizacionHTML = async () => {
    try {
      const blob = new Blob([cotizacionHtmlContent], { type: "text/html" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");

      a.href = url;
      a.download = `cotizacion-${Date.now()}.html`;
      document.body.appendChild(a);
      a.click();

      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setShowPopupWarning(false);
      setCotizacionHtmlContent("");

      await showSuccess(
        "Cotización descargada como archivo HTML. Puedes abrirla en cualquier navegador para imprimir."
      );
    } catch (error) {
      await showError("Error al descargar la cotización");
    }
  };

  const ReportsModal = () => (
    <div className="fixed z-40 inset-0 overflow-y-auto">
      <div className="flex items-start justify-center min-h-screen pt-2 px-4 pb-20 sm:pt-4 sm:pb-8">
        <div className="fixed inset-0 transition-opacity" aria-hidden="true">
          <div className="absolute inset-0 bg-gray-500 dark:bg-black opacity-75 dark:opacity-60"></div>
        </div>

        <div className="relative inline-block w-full max-w-5xl bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all mt-2 sm:mt-4 max-h-[90vh] flex flex-col">
          {/* Header fijo */}
          <div className="bg-white dark:bg-dark-elevated px-4 sm:px-6 pt-2 pb-2 border-b border-gray-200 dark:border-dark-border flex-shrink-0">
            <div className="flex justify-between items-center">
              <h3 className="text-sm sm:text-base leading-5 font-medium text-gray-900 dark:text-dark-text">
                Generador de Reportes de Ventas
              </h3>
              <button
                onClick={() => {
                  setShowReportsModal(false);
                  setReportData(null);
                  setError(null);
                  setReportMode("single");
                  setSelectedDates([]);
                  setReportSucursalFilter("");
                }}
                className="text-gray-400 dark:text-dark-muted hover:text-gray-500 dark:hover:text-dark-subtle"
              >
                <svg
                  className="h-4 w-4 sm:h-5 sm:w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
            </div>

          {/* Contenido con scroll */}
          <div className="overflow-y-auto flex-1 px-4 sm:px-6 pb-4 sm:pb-6">
            {!reportData ? (
              <div className="space-y-4 sm:space-y-6">
                {/* Selector de modo de reporte */}
                <div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 sm:gap-3">
                    <button
                      onClick={() => setReportMode("single")}
                      className={`p-3 sm:p-4 border rounded-lg text-left transition-all ${
                        reportMode === "single"
                          ? "border-blue-500 bg-blue-50 ring-2 ring-blue-200"
                          : "border-gray-300 dark:border-dark-border hover:border-gray-400 dark:hover:border-dark-border"
                      }`}
                    >
                      <div className="flex items-center">
                        <div
                          className={`w-3 h-3 sm:w-4 sm:h-4 rounded-full border-2 mr-2 sm:mr-3 ${
                            reportMode === "single"
                              ? "border-blue-500 bg-blue-500"
                              : "border-gray-300 dark:border-dark-border"
                          }`}
                        >
                          {reportMode === "single" && (
                            <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-white dark:bg-dark-elevated rounded-full mx-auto mt-0.5"></div>
                          )}
                        </div>
                        <div>
                          <div className="text-sm sm:text-base font-medium">Día Específico</div>
                          <div className="text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
                            Un solo día
                          </div>
                        </div>
                      </div>
                    </button>

                    <button
                      onClick={() => setReportMode("range")}
                      className={`p-3 sm:p-4 border rounded-lg text-left transition-all ${
                        reportMode === "range"
                          ? "border-green-500 bg-green-50 ring-2 ring-green-200"
                          : "border-gray-300 dark:border-dark-border hover:border-gray-400 dark:hover:border-dark-border"
                      }`}
                    >
                      <div className="flex items-center">
                        <div
                          className={`w-3 h-3 sm:w-4 sm:h-4 rounded-full border-2 mr-2 sm:mr-3 ${
                            reportMode === "range"
                              ? "border-green-500 bg-green-500"
                              : "border-gray-300 dark:border-dark-border"
                          }`}
                        >
                          {reportMode === "range" && (
                            <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-white dark:bg-dark-elevated rounded-full mx-auto mt-0.5"></div>
                          )}
                        </div>
                        <div>
                          <div className="text-sm sm:text-base font-medium">Rango de Fechas</div>
                          <div className="text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
                            Período continuo
                          </div>
                        </div>
                      </div>
                    </button>

                    <button
                      onClick={() => setReportMode("multiple")}
                      className={`p-3 sm:p-4 border rounded-lg text-left transition-all ${
                        reportMode === "multiple"
                          ? "border-purple-500 bg-purple-50 ring-2 ring-purple-200"
                          : "border-gray-300 dark:border-dark-border hover:border-gray-400 dark:hover:border-dark-border"
                      }`}
                    >
                      <div className="flex items-center">
                        <div
                          className={`w-3 h-3 sm:w-4 sm:h-4 rounded-full border-2 mr-2 sm:mr-3 ${
                            reportMode === "multiple"
                              ? "border-purple-500 bg-purple-500"
                              : "border-gray-300 dark:border-dark-border"
                          }`}
                        >
                          {reportMode === "multiple" && (
                            <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-white dark:bg-dark-elevated rounded-full mx-auto mt-0.5"></div>
                          )}
                        </div>
                        <div>
                          <div className="text-sm sm:text-base font-medium">Días Múltiples</div>
                          <div className="text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
                            Fechas específicas
                          </div>
                        </div>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Configuración según el modo seleccionado */}
                {reportMode === "single" && (
                  <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-700 rounded-lg p-3 sm:p-4">
                    <h4 className="text-sm sm:text-base font-medium text-blue-900 dark:text-blue-300 mb-2 sm:mb-3">
                      Seleccionar Día Específico
                    </h4>
                    <div>
                      <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                        Fecha del Reporte
                      </label>
                      <input
                        type="date"
                        value={reportDate}
                        onChange={(e) => setReportDate(e.target.value)}
                        max={getFechaMexico()}
                        className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 text-xs sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                      />
                    </div>
                  </div>
                )}

                {reportMode === "range" && (
                  <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-700 rounded-lg p-3 sm:p-4">
                    <h4 className="text-sm sm:text-base font-medium text-green-900 dark:text-green-300 mb-2 sm:mb-3">
                      Seleccionar Rango de Fechas
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                      <div>
                        <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                          Fecha de Inicio
                        </label>
                        <input
                          type="date"
                          value={reportDateRange.start}
                          onChange={(e) =>
                            setReportDateRange((prev) => ({
                              ...prev,
                              start: e.target.value,
                            }))
                          }
                          max={getFechaMexico()}
                          className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-green-500 focus:border-green-500 text-xs sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                        />
                      </div>
                      <div>
                        <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                          Fecha Final
                        </label>
                        <input
                          type="date"
                          value={reportDateRange.end}
                          onChange={(e) =>
                            setReportDateRange((prev) => ({
                              ...prev,
                              end: e.target.value,
                            }))
                          }
                          min={reportDateRange.start}
                          max={getFechaMexico()}
                          className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-green-500 focus:border-green-500 text-xs sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                        />
                      </div>
                    </div>

                    {reportDateRange.start && reportDateRange.end && (
                      <div className="mt-3 p-3 bg-white dark:bg-dark-surface rounded border border-green-200 dark:border-green-700">
                        <div className="text-sm text-green-800">
                          <span className="font-medium">Días a analizar:</span>{" "}
                          {
                            generateDateRange(
                              reportDateRange.start,
                              reportDateRange.end
                            ).length
                          }{" "}
                          días
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {reportMode === "multiple" && (
                  <div className="bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-700 rounded-lg p-3 sm:p-4">
                    <h4 className="text-sm sm:text-base font-medium text-purple-900 dark:text-purple-300 mb-2 sm:mb-3">
                      Seleccionar Días Múltiples
                    </h4>

                    {/* Agregar nueva fecha */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3 mb-3 sm:mb-4">
                      <div className="sm:col-span-2 md:col-span-2">
                        <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                          Agregar Fecha
                        </label>
                        <input
                          type="date"
                          value={tempDate}
                          onChange={(e) => setTempDate(e.target.value)}
                          max={getFechaMexico()}
                          className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-purple-500 focus:border-purple-500 text-xs sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                        />
                      </div>
                      <div className="flex items-end">
                        <button
                          onClick={addDateToSelection}
                          disabled={!tempDate}
                          className="w-full inline-flex justify-center items-center px-3 sm:px-4 py-2 border border-transparent text-xs sm:text-sm font-medium rounded-md text-white bg-purple-600 hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Agregar
                        </button>
                      </div>
                      <div className="flex items-end">
                        <button
                          onClick={clearAllSelectedDates}
                          disabled={selectedDates.length === 0}
                          className="w-full inline-flex justify-center items-center px-3 sm:px-4 py-2 border border-red-300 dark:border-red-700 text-xs sm:text-sm font-medium rounded-md text-red-700 dark:text-red-400 bg-white dark:bg-dark-elevated hover:bg-red-50 dark:hover:bg-red-900/20 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Limpiar
                        </button>
                      </div>
                    </div>

                    {/* Lista de fechas seleccionadas */}
                    {selectedDates.length > 0 ? (
                      <div className="bg-white dark:bg-dark-surface border border-purple-200 dark:border-purple-700 rounded-lg p-3">
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-sm font-medium text-purple-900 dark:text-purple-300">
                            Fechas Seleccionadas ({selectedDates.length})
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {selectedDates.map((date) => (
                            <div
                              key={date}
                              className="flex items-center justify-between bg-purple-100 dark:bg-purple-900/30 rounded-md px-3 py-2"
                            >
                              <span className="text-sm font-medium text-purple-800 dark:text-purple-300">
                                {new Date(
                                  date + "T00:00:00"
                                ).toLocaleDateString("es-ES", {
                                  weekday: "short",
                                  day: "2-digit",
                                  month: "2-digit",
                                  year: "2-digit",
                                })}
                              </span>
                              <button
                                onClick={() => removeDateFromSelection(date)}
                                className="text-purple-600 hover:text-purple-800 ml-2"
                              >
                                X
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="text-center py-6 text-gray-500 dark:text-dark-muted">
                        No hay fechas seleccionadas. Agrega una fecha para
                        comenzar.
                      </div>
                    )}
                  </div>
                )}

                {/* Información de la sucursal */}
                <div className="bg-gray-50 dark:bg-dark-surface border border-gray-200 dark:border-dark-border rounded-md p-4">
                  <h4 className="font-medium text-gray-900 dark:text-dark-text mb-2">
                    {" "}
                    Información del Reporte
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-gray-600 dark:text-dark-subtle">Sucursal:</span>
                      {isAdmin ? (
                        <select
                          value={reportSucursalFilter}
                          onChange={(e) => setReportSucursalFilter(e.target.value)}
                          className="mt-1 block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-sm dark:bg-dark-input dark:text-dark-text"
                        >
                          <option value="">Seleccionar sucursal</option>
                          {sucursales.filter(s => s.activo).map((sucursal) => (
                            <option key={sucursal.id_sucursal} value={sucursal.id_sucursal}>
                              {sucursal.nombre}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className="font-medium">
                          {sucursales.find(
                            (s) =>
                              s.id_sucursal ===
                              (user?.sucursal ? Number(user.sucursal) : selectedSucursal)
                          )?.nombre || "No especificada"}
                        </div>
                      )}
                    </div>
                    <div>
                      <span className="text-gray-600 dark:text-dark-subtle">Vendedor:</span>
                      <div className="font-medium">
                        {isAdmin ? "Administrador" : user?.nombre}
                      </div>
                    </div>
                  </div>
                </div>

                {error && (
                  <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 rounded-md p-4">
                    <div className="flex">
                      <div className="flex-shrink-0">
                        <svg
                          className="h-5 w-5 text-red-400"
                          viewBox="0 0 20 20"
                          fill="currentColor"
                        >
                          <path
                            fillRule="evenodd"
                            d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </div>
                      <div className="ml-3">
                        <p className="text-sm text-red-800 dark:text-red-400">{error}</p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row justify-end gap-2 sm:gap-3">
                  <button
                    onClick={() => {
                      setShowReportsModal(false);
                      setReportData(null);
                      setError(null);
                      setReportMode("single");
                      setSelectedDates([]);
                      setReportSucursalFilter("");
                    }}
                    className="w-full sm:w-auto px-3 sm:px-4 py-2 border border-gray-300 dark:border-dark-border rounded-md shadow-sm text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={generateMultiDateReport}
                    disabled={
                      generatingReport ||
                      (reportMode === "single" && !reportDate) ||
                      (reportMode === "range" &&
                        (!reportDateRange.start || !reportDateRange.end)) ||
                      (reportMode === "multiple" && selectedDates.length === 0) ||
                      (isAdmin && !reportSucursalFilter)
                    }
                    className="w-full sm:w-auto px-3 sm:px-4 py-2 border border-transparent rounded-md shadow-sm text-xs sm:text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {generatingReport ? (
                      <span className="flex items-center">
                        <svg
                          className="animate-spin -ml-1 mr-2 h-4 w-4 text-white"
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                        >
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                          ></circle>
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                          ></path>
                        </svg>
                        Generando...
                      </span>
                    ) : (
                      " Generar Reporte"
                    )}
                  </button>
                </div>
              </div>
            ) : (
              // Vista previa del reporte generado (tu código existente pero mejorado)
              <div className="space-y-4">
                <div className="bg-white dark:bg-dark-elevated border border-gray-200 dark:border-dark-border rounded-lg p-3 sticky top-0 z-10 shadow-sm">
                  <div className="text-center border-b border-gray-200 dark:border-dark-border pb-2 mb-3">
                    <h2 className="text-lg font-bold text-gray-900 dark:text-dark-text">
                      Reporte de Ventas{" "}
                      {reportData.modo === "single"
                        ? "Diario"
                        : reportData.modo === "range"
                        ? "por Rango"
                        : "Múltiples Fechas"}
                    </h2>
                    <p className="text-sm text-gray-600 dark:text-dark-subtle mt-1">
                      {reportData.modo === "single"
                        ? formatMexicoDate(reportData.fechas[0], {
                              weekday: "long",
                              year: "numeric",
                              month: "long",
                              day: "numeric",
                            })
                        : `${formatMexicoDate(reportData.fechaInicio)} - ${formatMexicoDate(reportData.fechaFin)}`}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-dark-muted mt-1">
                      <strong>Sucursal:</strong>{" "}
                      {reportData.sucursal?.nombre || "No especificada"} |
                      <strong> Vendedor:</strong> {reportData.vendedor?.nombre}{" "}
                      {reportData.vendedor?.apellidos}
                      {reportData.modo !== "single" && (
                        <span>
                          {" "}
                          | <strong>Días analizados:</strong>{" "}
                          {reportData.estadisticasGenerales.diasAnalizados}
                        </span>
                      )}
                    </p>
                  </div>

                  {/* Estadísticas principales: una fila en desktop, compacto en móvil */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3 mb-4">
                    <div className="bg-blue-50 p-2 sm:p-3 rounded-lg text-center min-w-0">
                      <div className="text-base sm:text-xl font-bold text-blue-600 truncate" title={String(reportData.estadisticasGenerales.cantidadVentas)}>
                        {reportData.estadisticasGenerales.cantidadVentas}
                      </div>
                      <div className="text-xs text-blue-800">Ventas Totales</div>
                      {reportData.modo !== "single" &&
                        reportData.estadisticasGenerales.promedioVentasPorDia !== undefined && (
                        <div className="text-xs text-blue-600 mt-0.5 sm:mt-1">
                          Promedio: {reportData.estadisticasGenerales.promedioVentasPorDia.toFixed(1)}/día
                        </div>
                      )}
                    </div>
                    <div className="bg-green-50 p-2 sm:p-3 rounded-lg text-center min-w-0">
                      <div className="text-base sm:text-xl font-bold text-green-600 truncate" title={`$${reportData.estadisticasGenerales.totalVentasReal.toFixed(2)}`}>
                        ${reportData.estadisticasGenerales.totalVentasReal.toFixed(2)}
                      </div>
                      <div className="text-xs text-green-800">Total Real</div>
                      {reportData.modo !== "single" &&
                        reportData.estadisticasGenerales.promedioTotalPorDia !== undefined && (
                        <div className="text-xs text-green-600 mt-0.5 sm:mt-1">
                          Promedio: ${reportData.estadisticasGenerales.promedioTotalPorDia.toFixed(2)}/día
                        </div>
                      )}
                    </div>
                    <div className="bg-orange-50 p-2 sm:p-3 rounded-lg text-center min-w-0">
                      <div className="text-base sm:text-xl font-bold text-orange-600 truncate" title={`$${reportData.estadisticasGenerales.totalDescuentos.toFixed(2)}`}>
                        ${reportData.estadisticasGenerales.totalDescuentos.toFixed(2)}
                      </div>
                      <div className="text-xs text-orange-800">Descuentos</div>
                      <div className="text-xs text-orange-600 mt-0.5 sm:mt-1">
                        {reportData.estadisticasGenerales.porcentajeDescuento.toFixed(1)}%
                      </div>
                    </div>
                    <div className="bg-purple-50 p-2 sm:p-3 rounded-lg text-center min-w-0">
                      <div className="text-base sm:text-xl font-bold text-purple-600 truncate" title={`$${reportData.estadisticasGenerales.ticketPromedio.toFixed(2)}`}>
                        ${reportData.estadisticasGenerales.ticketPromedio.toFixed(2)}
                      </div>
                      <div className="text-xs text-purple-800">Ticket Promedio</div>
                      {reportData.modo !== "single" &&
                        reportData.estadisticasGenerales.diasAnalizados && (
                          <div className="text-xs text-purple-600 mt-0.5 sm:mt-1">
                            {reportData.estadisticasGenerales.diasAnalizados} días
                          </div>
                        )}
                    </div>
                    <div className="bg-teal-50 p-2 sm:p-3 rounded-lg text-center min-w-0">
                      <div className="text-base sm:text-xl font-bold text-teal-600 truncate" title={`$${(reportData.estadisticasGenerales.totalAbonos ?? reportData.totalAbonos ?? 0).toFixed(2)}`}>
                        ${(reportData.estadisticasGenerales.totalAbonos ?? reportData.totalAbonos ?? 0).toFixed(2)}
                      </div>
                      <div className="text-xs text-teal-800">Abonos a créditos</div>
                    </div>
                    <div className="bg-emerald-50 p-2 sm:p-3 rounded-lg text-center min-w-0">
                      <div className="text-base sm:text-xl font-bold text-emerald-600 truncate" title={`$${(reportData.estadisticasGenerales.totalIngresos ?? (reportData.estadisticasGenerales.totalVentasReal + (reportData.estadisticasGenerales.totalAbonos ?? reportData.totalAbonos ?? 0))).toFixed(2)}`}>
                        ${(reportData.estadisticasGenerales.totalIngresos ?? (reportData.estadisticasGenerales.totalVentasReal + (reportData.estadisticasGenerales.totalAbonos ?? reportData.totalAbonos ?? 0))).toFixed(2)}
                      </div>
                      <div className="text-xs text-emerald-800">Total ingresos</div>
                    </div>
                  </div>
                  </div>

                  {/* Estadísticas adicionales para múltiples fechas */}
                  {reportData.modo !== "single" && (
                    <div className="bg-gradient-to-r from-indigo-50 to-purple-50 border border-indigo-200 rounded-lg p-4 mb-6">
                      <h3 className="font-medium text-indigo-900 mb-4">
                        {" "}
                        Análisis de Tendencias
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {reportData.estadisticasGenerales.fechaConMasVentas
                          ?.fecha && (
                          <div className="bg-white dark:bg-dark-elevated rounded-lg p-3 border border-indigo-100">
                            <div className="text-sm text-gray-600 dark:text-dark-subtle">
                              Día con más ventas
                            </div>
                            <div className="font-bold text-indigo-800">
                              {formatMexicoDate(
                                reportData.estadisticasGenerales.fechaConMasVentas.fecha
                              )}
                            </div>
                            <div className="text-sm text-indigo-600">
                              {
                                reportData.estadisticasGenerales
                                  .fechaConMasVentas.cantidad
                              }{" "}
                              ventas
                            </div>
                          </div>
                        )}
                        {reportData.estadisticasGenerales.fechaConMayorTotal
                          ?.fecha && (
                          <div className="bg-white dark:bg-dark-elevated rounded-lg p-3 border border-indigo-100">
                            <div className="text-sm text-gray-600 dark:text-dark-subtle">
                              Día con mayor total
                            </div>
                            <div className="font-bold text-indigo-800">
                              {formatMexicoDate(
                                reportData.estadisticasGenerales.fechaConMayorTotal.fecha
                              )}
                            </div>
                            <div className="text-sm text-indigo-600">
                              $
                              {reportData.estadisticasGenerales.fechaConMayorTotal.total.toFixed(
                                2
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Comparación de ventas */}
                  <div className="bg-yellow-50 border border-yellow-200 rounded-md p-2 mb-3">
                    <button
                      onClick={() => setAnalisisFinancieroExpanded(!analisisFinancieroExpanded)}
                      className="w-full flex justify-between items-center text-xs font-medium text-yellow-800 mb-1 hover:text-yellow-900 transition-colors"
                    >
                      <span>Análisis Financiero</span>
                      <svg
                        className={`w-4 h-4 transition-transform ${analisisFinancieroExpanded ? 'transform rotate-180' : ''}`}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 9l-7 7-7-7"
                        />
                      </svg>
                    </button>
                    {analisisFinancieroExpanded && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
                      <div className="space-y-0.5">
                        <p className="leading-tight">
                          <strong>Total Esperado:</strong> $
                          {reportData.estadisticasGenerales.totalVentasEsperado.toFixed(
                            2
                          )}
                        </p>
                        <p className="leading-tight">
                          <strong>Total Real (ventas):</strong> $
                          {reportData.estadisticasGenerales.totalVentasReal.toFixed(
                            2
                          )}
                        </p>
                        {(reportData.estadisticasGenerales.totalAbonos ?? reportData.totalAbonos ?? 0) > 0 && (
                          <>
                            <p className="leading-tight">
                              <strong>Abonos a créditos:</strong> $
                              {(reportData.estadisticasGenerales.totalAbonos ?? reportData.totalAbonos ?? 0).toFixed(2)}
                            </p>
                            <p className="leading-tight">
                              <strong>Total ingresos:</strong> $
                              {(reportData.estadisticasGenerales.totalIngresos ?? reportData.estadisticasGenerales.totalVentasReal + (reportData.estadisticasGenerales.totalAbonos ?? reportData.totalAbonos ?? 0)).toFixed(2)}
                            </p>
                          </>
                        )}
                      </div>
                      <div className="space-y-0.5">
                        <p className="leading-tight">
                          <strong>Descuentos:</strong>{" "}
                          <span className="text-red-600">
                            -$
                            {reportData.estadisticasGenerales.totalDescuentos.toFixed(
                              2
                            )}
                          </span>
                        </p>
                        <p className="leading-tight">
                          <strong>% Descuento:</strong>{" "}
                          <span className="text-red-600">
                            {reportData.estadisticasGenerales.porcentajeDescuento.toFixed(
                              2
                            )}
                            %
                          </span>
                        </p>
                      </div>
                      <div className="space-y-0.5">
                        <p className="leading-tight">
                          <strong>Eficiencia:</strong>{" "}
                          <span
                            className={
                              reportData.estadisticasGenerales
                                .porcentajeDescuento < 10
                                ? "text-green-600"
                                : "text-orange-600"
                            }
                          >
                            {reportData.estadisticasGenerales
                              .porcentajeDescuento < 10
                              ? "Excelente"
                              : reportData.estadisticasGenerales
                                  .porcentajeDescuento < 20
                              ? "Aceptable"
                              : "Revisar"}
                          </span>
                        </p>
                        {reportData.modo !== "single" && (
                          <p className="leading-tight">
                            <strong>Consistencia:</strong>{" "}
                            <span className="text-blue-600">
                              {reportData.estadisticasGenerales.promedioVentasPorDia !== undefined &&
                              reportData.estadisticasGenerales.diasAnalizados !== undefined
                                ? Math.abs(
                                    reportData.estadisticasGenerales
                                      .promedioVentasPorDia -
                                      reportData.estadisticasGenerales
                                        .cantidadVentas /
                                        reportData.estadisticasGenerales
                                          .diasAnalizados
                                  ) < 2
                                  ? "Alta"
                                  : "Variable"
                                : "N/A"}
                            </span>
                          </p>
                        )}
                      </div>
                    </div>
                    )}
                  </div>

                  {/* Desglose por fechas (solo para modo múltiple/rango) */}
                  {reportData.modo !== "single" &&
                    Object.keys(reportData.ventasPorFecha).length > 1 && (
                      <div className="mb-6">
                        <h3 className="font-medium text-gray-900 dark:text-dark-text mb-3">
                          {" "}
                          Desglose por Fecha
                        </h3>
                        <div className="max-h-60 overflow-y-auto border border-gray-200 dark:border-dark-border rounded">
                          <table className="min-w-full text-sm">
                            <thead className="bg-gray-50 dark:bg-dark-surface sticky top-0">
                              <tr>
                                <th className="px-4 py-2 text-left font-medium text-gray-900 dark:text-dark-text">
                                  Fecha
                                </th>
                                <th className="px-4 py-2 text-center font-medium text-gray-900 dark:text-dark-text">
                                  Ventas
                                </th>
                                <th className="px-4 py-2 text-center font-medium text-gray-900 dark:text-dark-text">
                                  Cotizaciones
                                </th>
                                <th className="px-4 py-2 text-right font-medium text-gray-900 dark:text-dark-text">
                                  Total
                                </th>
                                <th className="px-4 py-2 text-right font-medium text-gray-900 dark:text-dark-text">
                                  Ticket Prom.
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200 dark:divide-dark-border">
                              {Object.entries(reportData.estadisticasPorFecha)
                                .sort(
                                  ([a], [b]) =>
                                    new Date(b).getTime() -
                                    new Date(a).getTime()
                                )
                                .map(([fecha, stats]) => {
                                  const statsData = stats as {
                                    cantidadVentas: number;
                                    cantidadCotizaciones: number;
                                    totalVentasReal: number;
                                    ticketPromedio: number;
                                  };
                                  return (
                                    <tr key={fecha} className="hover:bg-gray-50 dark:hover:bg-dark-hover">
                                      <td className="px-4 py-2 font-medium">
                                        {formatMexicoDate(fecha, {
                                            weekday: "short",
                                            day: "2-digit",
                                            month: "2-digit",
                                          })}
                                      </td>
                                      <td className="px-4 py-2 text-center">
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                                          {statsData.cantidadVentas}
                                        </span>
                                      </td>
                                      <td className="px-4 py-2 text-center">
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800">
                                          {statsData.cantidadCotizaciones}
                                        </span>
                                      </td>
                                      <td className="px-4 py-2 text-right font-medium">
                                        ${statsData.totalVentasReal.toFixed(2)}
                                      </td>
                                      <td className="px-4 py-2 text-right text-gray-600">
                                        ${statsData.ticketPromedio.toFixed(2)}
                                      </td>
                                    </tr>
                                  );
                                })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                  {/* Resumen de tickets */}
                  <div className="mb-6">
                    <h3 className="font-medium text-gray-900 dark:text-dark-text mb-3">
                      {" "}
                      Resumen de Tickets ({reportData.ventas.length})
                    </h3>
                    <div className="max-h-96 overflow-y-auto border border-gray-200 dark:border-dark-border rounded">
                      <table className="min-w-full text-sm">
                        <thead className="bg-gray-50 dark:bg-dark-surface sticky top-0">
                          <tr>
                            <th className="px-3 py-2 text-left font-medium text-gray-900 dark:text-dark-text">
                              Ticket
                            </th>
                            <th className="px-3 py-2 text-left font-medium text-gray-900 dark:text-dark-text">
                              Cliente
                            </th>
                            <th className="px-3 py-2 text-left font-medium text-gray-900 dark:text-dark-text">
                              Fecha
                            </th>
                            <th className="px-3 py-2 text-right font-medium text-gray-900 dark:text-dark-text">
                              Total
                            </th>
                            <th className="px-3 py-2 text-left font-medium text-gray-900 dark:text-dark-text">
                              Estado
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200 dark:divide-dark-border">
                          {reportData.ventas
                            .sort(
                              (a, b) =>
                                new Date(b.fecha).getTime() -
                                new Date(a.fecha).getTime()
                            )
                            .map((venta) => (
                              <tr
                                key={venta.id_venta}
                                className="hover:bg-gray-50 dark:hover:bg-dark-hover"
                              >
                                <td className="px-3 py-2 font-medium text-blue-600">
                                  #{venta.id_venta}
                                </td>
                                <td className="px-3 py-2">
                                  {getClientName(venta)}
                                </td>
                                <td className="px-3 py-2 text-gray-600">
                                  {formatMexicoDate(venta.fecha)}
                                </td>
                                <td className="px-3 py-2 text-right font-bold">
                                  ${Number(venta.total).toFixed(2)}
                                </td>
                                <td className="px-3 py-2">
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(
                                      venta.estado
                                    )}`}
                                  >
                                    {venta.estado || "pendiente"}
                                  </span>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

              </div>
            )}
          </div>

          {/* Footer fijo con cards y botones */}
          {reportData && (
            <div className="bg-white dark:bg-dark-elevated border-t border-gray-200 dark:border-dark-border px-4 sm:px-6 py-2 flex-shrink-0">
              <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-end">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 flex-1 min-w-0">
                {/* Card Ventas por Tipo de Pago - colapsable */}
                <div className="bg-green-50 border border-green-200 rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setReportCardsOpen((prev) => ({ ...prev, ventasTipoPago: !prev.ventasTipoPago }))}
                    className="w-full flex items-center justify-between p-2 text-left hover:bg-green-100/70 transition-colors"
                  >
                    <h4 className="text-sm font-medium text-green-900">Ventas por Tipo de Pago</h4>
                    <svg className={`w-4 h-4 text-green-700 shrink-0 transition-transform ${reportCardsOpen.ventasTipoPago ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                  {reportCardsOpen.ventasTipoPago && (
                    <div className="px-2 pb-2 space-y-1 max-h-32 overflow-y-auto">
                        {(() => {
                          const todosLosTipos = new Set([
                            ...Object.keys(reportData.estadisticasGenerales.ventasPorTipoPago || {}),
                            ...Object.keys(reportData.estadisticasGenerales.montosCanceladosPorTipoPago || {})
                          ]);
                          return Array.from(todosLosTipos)
                            .map((tipo) => {
                            const total = reportData.estadisticasGenerales.ventasPorTipoPago?.[tipo] || 0;
                            const montoCancelado = reportData.estadisticasGenerales.montosCanceladosPorTipoPago?.[tipo] || 0;
                            return (
                              <React.Fragment key={tipo}>
                                {total > 0 && (
                                  <div className="flex justify-between items-center">
                                    <span className="text-xs text-green-800">{tipo}:</span>
                                    <span className="text-xs font-medium text-green-900">${Number(total).toFixed(2)}</span>
                                  </div>
                                )}
                                {montoCancelado > 0 && (
                                  <div className="flex justify-between items-center">
                                    <span className="text-xs text-red-600">{tipo} (CANCELADAS):</span>
                                    <span className="text-xs font-medium text-red-600">${Number(montoCancelado).toFixed(2)}</span>
                                  </div>
                                )}
                              </React.Fragment>
                            );
                          });
                        })()}
                    </div>
                  )}
                </div>

                {/* Card Ventas por Estado - colapsable */}
                <div className="bg-blue-50 border border-blue-200 rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setReportCardsOpen((prev) => ({ ...prev, ventasEstado: !prev.ventasEstado }))}
                    className="w-full flex items-center justify-between p-2 text-left hover:bg-blue-100/70 transition-colors"
                  >
                    <h4 className="text-sm font-medium text-blue-900">Ventas por Estado</h4>
                    <svg className={`w-4 h-4 text-blue-700 shrink-0 transition-transform ${reportCardsOpen.ventasEstado ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                  {reportCardsOpen.ventasEstado && (
                    <div className="px-2 pb-2 space-y-1 max-h-32 overflow-y-auto">
                        {reportData?.estadisticasGenerales?.ventasPorEstado &&
                          Object.entries(reportData.estadisticasGenerales.ventasPorEstado).map(([estado, cantidad]) => {
                            const cantidadNumero = Number(cantidad) || 0;
                            return (
                              <div key={estado} className="flex justify-between items-center">
                                <span className="text-xs text-blue-800">{estado.charAt(0).toUpperCase() + estado.slice(1)}:</span>
                                <span className="text-xs font-medium text-blue-900">{cantidadNumero}</span>
                              </div>
                            );
                          })}
                    </div>
                  )}
                </div>

                {/* Card Abonos por método de pago - colapsable */}
                <div className="bg-teal-50 border border-teal-200 rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setReportCardsOpen((prev) => ({ ...prev, abonos: !prev.abonos }))}
                    className="w-full flex items-center justify-between p-2 text-left hover:bg-teal-100/70 transition-colors"
                  >
                    <h4 className="text-sm font-medium text-teal-900">Abonos por método de pago</h4>
                    <svg className={`w-4 h-4 text-teal-700 shrink-0 transition-transform ${reportCardsOpen.abonos ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                  {reportCardsOpen.abonos && (
                    <div className="px-2 pb-2 space-y-1 max-h-32 overflow-y-auto">
                      {reportData?.estadisticasGenerales?.abonosPorTipoPago && Object.entries(reportData.estadisticasGenerales.abonosPorTipoPago).length > 0 ? (
                        Object.entries(reportData.estadisticasGenerales.abonosPorTipoPago).map(([tipo, monto]) => (
                          <div key={tipo} className="flex justify-between items-center">
                            <span className="text-xs text-teal-800">{tipo}:</span>
                            <span className="text-xs font-medium text-teal-900">${Number(monto).toFixed(2)}</span>
                          </div>
                        ))
                      ) : (
                        <div className="text-xs text-teal-600">No hay abonos en este periodo</div>
                      )}
                    </div>
                  )}
                </div>
                </div>

                {/* Botones alineados a la derecha, menos anchos */}
                <div className="flex flex-row flex-wrap justify-end gap-2 shrink-0">
                  <button
                    onClick={() => setReportData(null)}
                    className="px-3 py-1.5 whitespace-nowrap border border-gray-300 dark:border-dark-border rounded-md shadow-sm text-xs font-medium text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                  >
                    Generar Otro
                  </button>
                  <button
                    onClick={() => reportData && downloadReport(reportData)}
                    className="px-3 py-1.5 whitespace-nowrap border border-transparent rounded-md shadow-sm text-xs font-medium text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 inline-flex items-center justify-center gap-1.5"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    Descargar
                  </button>
                  <button
                    onClick={() => reportData && printReport(reportData)}
                    className="px-3 py-1.5 whitespace-nowrap border border-transparent rounded-md shadow-sm text-xs font-medium text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 inline-flex items-center justify-center gap-1.5"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                    </svg>
                    Imprimir
                  </button>
                </div>
              </div>

              {/* Detalle de abonos por método de pago (tablas) */}
              {reportData.abonosDetallePorTipoPago && Object.keys(reportData.abonosDetallePorTipoPago).length > 0 && (
                <div className="mt-4 border-t border-gray-200 pt-4">
                  <h4 className="text-sm font-semibold text-teal-900 mb-3">Detalle de abonos a créditos por método de pago</h4>
                  <div className="space-y-4 max-h-64 overflow-y-auto">
                    {Object.entries(reportData.abonosDetallePorTipoPago)
                      .map(([tipo, items]) => {
                        const subtotal = items.reduce((s, i) => s + i.monto, 0);
                        return (
                          <div key={tipo} className="bg-teal-50/50 border border-teal-200 rounded-lg overflow-hidden">
                            <div className="px-2 py-1.5 bg-teal-100 text-teal-900 text-xs font-medium">
                              {tipo} ({items.length} abono(s)) — Subtotal: ${subtotal.toFixed(2)}
                            </div>
                            <div className="overflow-x-auto max-h-32 overflow-y-auto">
                              <table className="min-w-full text-xs">
                                <thead>
                                  <tr className="bg-teal-100/80">
                                    <th className="px-2 py-1 text-left">Fecha</th>
                                    <th className="px-2 py-1 text-left">Cliente / Ticket</th>
                                    <th className="px-2 py-1 text-right">Monto</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {items.map((item, idx) => (
                                    <tr key={item.id || idx} className="border-t border-teal-100">
                                      <td className="px-2 py-1">{formatMexicoDate(item.fecha_pago)}</td>
                                      <td className="px-2 py-1 truncate max-w-[120px]" title={item.cliente_nombre || String(item.ticket_folio ?? '—')}>
                                        {item.cliente_nombre || String(item.ticket_folio ?? '—')}
                                      </td>
                                      <td className="px-2 py-1 text-right font-medium">${item.monto.toFixed(2)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>
            )}
        </div>
      </div>
    </div>
  );

  // Modal del visor de PDF para imprimir reporte
  const ReportPdfViewerModal = () => {
    if (!showReportPdfViewer || !reportPdfUrl) return null;

    const handlePrint = () => {
      const iframe = document.getElementById('report-pdf-iframe') as HTMLIFrameElement;
      if (iframe && iframe.contentWindow) {
        iframe.contentWindow.print();
      }
    };

    const handleClose = () => {
      setShowReportPdfViewer(false);
      // Limpiar la URL del blob para liberar memoria
      if (reportPdfUrl) {
        URL.revokeObjectURL(reportPdfUrl);
        setReportPdfUrl(null);
      }
    };

    return (
      <div className="fixed inset-0 z-[60] overflow-y-auto bg-black bg-opacity-50">
        <div className="flex items-start justify-center min-h-screen pt-4 px-4 pb-4">
          <div className="relative bg-white dark:bg-dark-elevated rounded-lg shadow-xl w-full max-w-5xl flex flex-col mt-4">
            {/* Header */}
            <div className="flex items-center justify-between p-3 border-b dark:border-dark-border">
              <div>
                <h3 className="text-base font-semibold text-gray-900 dark:text-dark-text">
                  Reporte de Ventas
                </h3>
                <p className="text-sm text-gray-500 dark:text-dark-muted">
                  {reportData?.sucursal?.nombre || 'Todas las sucursales'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={handlePrint}
                  className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                  </svg>
                  Imprimir
                </button>
                <button
                  onClick={handleClose}
                  className="text-gray-500 dark:text-dark-muted hover:text-gray-700 dark:hover:text-dark-subtle font-medium"
                >
                  Cerrar
                </button>
              </div>
            </div>
            {/* PDF Viewer */}
            <div className="overflow-hidden" style={{ height: 'calc(100vh - 120px)' }}>
              <iframe
                id="report-pdf-iframe"
                src={reportPdfUrl}
                className="w-full h-full border-0"
                title="Reporte PDF"
              />
            </div>
          </div>
        </div>
      </div>
    );
  };

  // MEJORA: Modal de navegación de productos
  const ProductNavigationModal = () => {
    const searchInputRef = useRef(null);
    const [filteredProductsModal, setFilteredProductsModal] = useState<
      Producto[]
    >([]);
    const [availabilityFilter, setAvailabilityFilter] = useState<string>("all");

    useEffect(() => {
      let filtered = productosPorSucursal;

      // Filtro por búsqueda
      if (productSearchTerm.trim()) {
        const termLower = productSearchTerm.toLowerCase();
        filtered = filtered.filter(
          (producto) =>
            producto.nombre?.toLowerCase().includes(termLower) ||
            (producto.id_producto !== undefined &&
              producto.id_producto.toString().includes(termLower)) ||
            (producto.descripcion &&
              producto.descripcion?.toLowerCase().includes(termLower))
        );
      }

      // Filtro por disponibilidad
      if (availabilityFilter === "available") {
        filtered = filtered.filter((producto) => {
          if (producto.inventarios && Array.isArray(producto.inventarios)) {
            return producto.inventarios.some(
              (inv: any) =>
                inv.id_sucursal === selectedSucursal && inv.stock > 0
            );
          }
          return false;
        });
      } else if (availabilityFilter === "unavailable") {
        filtered = filtered.filter((producto) => {
          if (producto.inventarios && Array.isArray(producto.inventarios)) {
            const inv = producto.inventarios.find(
              (inv: any) => inv.id_sucursal === selectedSucursal
            );
            return !inv || inv.stock === 0;
          }
          return true;
        });
      }

      setFilteredProductsModal(filtered);
    }, [
      productSearchTerm,
      availabilityFilter,
      productosPorSucursal,
      selectedSucursal,
    ]);

    const getStockDisplay = (producto: Producto) => {
      if (producto.inventarios && Array.isArray(producto.inventarios)) {
        const inv = producto.inventarios.find(
          (inv: any) => inv.id_sucursal === selectedSucursal
        );
        if (inv) {
          return inv.stock > 0 ? `Stock: ${inv.stock}` : "Sin stock";
        }
      }
      return "Sin inventario";
    };

    const getStockColor = (producto: Producto) => {
      if (producto.inventarios && Array.isArray(producto.inventarios)) {
        const inv = producto.inventarios.find(
          (inv: any) => inv.id_sucursal === selectedSucursal
        );
        if (inv && inv.stock > 0) {
          return "text-green-600";
        }
      }
      return "text-red-600";
    };

    const handleSelectProduct = async (producto: Producto) => {
      const precioVenta = Number(producto.precio_venta) || 0;
      const idProducto = producto.id_producto;

      // Validar que el producto tenga un ID válido
      if (idProducto === undefined) {
        console.error("El producto no tiene un ID válido");
        return;
      }

      agregarProductoALista(producto, precioVenta, idProducto, activeProductRowIndex);
    };

    return (
      <div className="fixed z-50 inset-0 overflow-y-auto">
        <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
          <div className="fixed inset-0 transition-opacity" aria-hidden="true">
            <div className="absolute inset-0 bg-gray-500 opacity-75 dark:opacity-60"></div>
          </div>

          <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-4xl sm:w-full">
            <div className="bg-white dark:bg-dark-elevated px-4 pt-5 pb-4 sm:p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-dark-text">
                  Seleccionar Producto
                </h3>
                <button
                  onClick={() => {
                    setShowProductModal(false);
                    setActiveProductRowIndex(-1);
                    setProductSearchTerm("");
                  }}
                  className="text-gray-400 dark:text-dark-muted hover:text-gray-500 dark:hover:text-dark-subtle"
                >
                  <svg
                    className="h-6 w-6"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>

              {/* Filtros */}
              <div className="mb-4 space-y-3">
                <div>
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={productSearchTerm}
                    onChange={(e) => setProductSearchTerm(e.target.value)}
                    placeholder="Buscar producto por nombre, ID o descripción..."
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm dark:bg-dark-input dark:text-dark-text"
                    autoFocus
                  />
                </div>

                <div className="flex space-x-4">
                  <select
                    value={availabilityFilter}
                    onChange={(e) => setAvailabilityFilter(e.target.value)}
                    className="block w-48 border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm dark:bg-dark-input dark:text-dark-text"
                  >
                    <option value="all">Todos los productos</option>
                    <option value="available">Solo disponibles</option>
                    <option value="unavailable">Sin stock</option>
                  </select>

                  <div className="flex items-center">
                    <input
                      type="checkbox"
                      id="esCotizacion"
                      checked={esCotizacion}
                      onChange={(e) => setEsCotizacion(e.target.checked)}
                      className="h-4 w-4 text-primary-600 focus:ring-primary-500 border-gray-300 dark:border-dark-border rounded dark:bg-dark-input"
                    />
                    <label
                      htmlFor="esCotizacion"
                      className="ml-2 block text-sm text-gray-700 dark:text-dark-subtle"
                    >
                      Generar cotización (permitir productos sin stock)
                    </label>
                  </div>
                </div>
              </div>

              {/* Lista de productos */}
              <div className="max-h-96 overflow-y-auto">
                <div className="grid grid-cols-1 gap-3">
                  {filteredProductsModal.map((producto) => {
                    const tieneStock =
                      producto.inventarios &&
                      producto.inventarios.some(
                        (inv: any) =>
                          inv.id_sucursal === selectedSucursal && inv.stock > 0
                      );

                    const puedeSeleccionar = esCotizacion || tieneStock;

                    return (
                      <div
                        key={producto.id_producto}
                        className={`border rounded-lg p-4 cursor-pointer transition-colors ${
                          puedeSeleccionar
                            ? "hover:bg-gray-50 dark:hover:bg-dark-hover border-gray-200 dark:border-dark-border"
                            : "bg-gray-100 dark:bg-dark-surface border-gray-300 dark:border-dark-border cursor-not-allowed"
                        }`}
                        onClick={() =>
                          puedeSeleccionar && handleSelectProduct(producto)
                        }
                      >
                        <div className="flex justify-between items-start">
                          <div className="flex-1">
                            <h4 className="text-sm font-medium text-gray-900 dark:text-dark-text">
                              {producto.id_producto} - {producto.nombre}
                            </h4>
                            {producto.descripcion && (
                              <p className="text-sm text-gray-500 dark:text-dark-muted mt-1">
                                {producto.descripcion}
                              </p>
                            )}
                            <div className="flex justify-between items-center mt-2">
                              <span className="text-lg font-semibold text-gray-900 dark:text-dark-text">
                                ${producto.precio_venta}
                              </span>
                              <span
                                className={`text-sm ${getStockColor(producto)}`}
                              >
                                {getStockDisplay(producto)}
                              </span>
                            </div>
                          </div>
                        </div>

                        {!puedeSeleccionar && !esCotizacion && (
                          <div className="mt-2 text-xs text-red-600">
                            Producto sin stock - Marque "Generar cotización"
                            para incluir
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {filteredProductsModal.length === 0 && (
                  <div className="text-center py-8">
                    <p className="text-gray-500 dark:text-dark-muted">
                      No se encontraron productos que coincidan con los filtros.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Función para filtrar productos por sucursal
  const filtrarProductosPorSucursal = useCallback((sucursalId: number) => {
    try {
      if (productos && productos.length > 0) {
        // Para cotizaciones, mostrar todos los productos
        if (esCotizacion) {
          setProductosPorSucursal(productos);
        } else {
          // Para ventas normales, solo productos con stock
          const productosFiltrados = productos.filter((producto) => {
            if (producto.inventarios && Array.isArray(producto.inventarios)) {
              return producto.inventarios.some((inv: any) => {
                return inv.id_sucursal === sucursalId && inv.stock > 0;
              });
            }
            return false;
          });
          setProductosPorSucursal(productosFiltrados);
        }
      } else {
        setProductosPorSucursal([]);
      }
    } catch (error) {
      console.error("Error al filtrar productos por sucursal:", error);
      setProductosPorSucursal([]);
    }
  }, [productos, esCotizacion]);

  // NUEVO: Actualizar productos filtrados cuando cambien los productos o la sucursal
  useEffect(() => {
    if (selectedSucursal && productos.length > 0) {
      filtrarProductosPorSucursal(selectedSucursal);
    }
  }, [productos, selectedSucursal, esCotizacion, filtrarProductosPorSucursal]);

  // Calcular total base y total con descuento
  // Cálculo seguro de totales

  // Calcular suma de precios para forzar recalculación cuando cambien los precios individuales
  const sumaPreciosProductos = productos_watch?.reduce((sum, p) => {
    return sum + (Number(p?.precio) || 0) * (Number(p?.cantidad) || 0);
  }, 0) || 0;

  useEffect(() => {

    try {
      if (!Array.isArray(productos_watch) || productos_watch.length === 0) {
        setTotal(0);
        setTotalConDescuento(0);
        setTotalSinIVA(0);
        setMontoIVA(0);
        return;
      }

      const calculatedTotal = productos_watch.reduce((sum, product, index) => {

        if (!product || typeof product !== "object") {
          console.warn(`  Producto ${index} inválido`);
          return sum;
        }

        const cantidad = (() => {
          const val = product.cantidad;
          if (val === null || val === undefined) return 0;
          const num = Number(val);
          return isNaN(num) || !isFinite(num) ? 0 : Math.max(0, num);
        })();

        const precio = (() => {
          const val = product.precio;
          if (val === null || val === undefined) return 0;
          const num = Number(val);
          return isNaN(num) || !isFinite(num) ? 0 : Math.max(0, num);
        })();

        const subtotal = cantidad * precio;


        if (isNaN(subtotal) || !isFinite(subtotal)) {
          console.error(`  Subtotal inválido para producto ${index}`);
          return sum;
        }

        return sum + subtotal;
      }, 0);

      setTotal(calculatedTotal);

      // PASO 1: Aplicar descuento de GARANTÍA PRIMERO
      let totalConGarantia = calculatedTotal;
      if (aplicaGarantia && porcentajeGarantia > 0) {
        const descuentoGarantia = calculatedTotal * (porcentajeGarantia / 100);
        totalConGarantia = calculatedTotal - descuentoGarantia;
       
      }




      const descuentoActivo = usarDescuentoPersonalizado
        ? descuentoPersonalizado
        : descuento;

      if (descuentoActivo > 0) {
        const totalDescontado = totalConGarantia * (1 - descuentoActivo / 100);
        setTotalConDescuento(isNaN(totalDescontado) ? 0 : totalDescontado);

        const sinIVA = totalDescontado / 1.16;
        const IVA = totalDescontado - sinIVA;
        setTotalSinIVA(isNaN(sinIVA) ? 0 : sinIVA);
        setMontoIVA(isNaN(IVA) ? 0 : IVA);
      } else {
        setTotalConDescuento(totalConGarantia);

        const sinIVA = totalConGarantia / 1.16;
        const IVA = totalConGarantia - sinIVA;
        setTotalSinIVA(isNaN(sinIVA) ? 0 : sinIVA);
        setMontoIVA(isNaN(IVA) ? 0 : IVA);
      }
    } catch (error) {
      console.error("Error en useEffect totales:", error);
      setTotal(0);
      setTotalConDescuento(0);
      setTotalSinIVA(0);
      setMontoIVA(0);
    }
  }, [
    productos_watch,
    sumaPreciosProductos, // CRÍTICO: Forzar recalculación cuando cambian los precios individuales
    preciosModificados, // CRÍTICO: Recalcular cuando cambian los precios modificados (para no aplicar descuento de intercambio)
    descuento,
    descuentoPersonalizado,
    usarDescuentoPersonalizado,
    false,
    undefined,
    aplicaGarantia,
    porcentajeGarantia,
  ]);

  // NUEVO: Recalcular totales cuando cambia el total manual
  useEffect(() => {
    if (aplicarTotalManual && totalManual) {
      try {
        const totalManualNum = parseFloat(totalManual);
        if (!isNaN(totalManualNum) && totalManualNum > 0) {
          // IMPORTANTE: El total manual ES EL TOTAL FINAL - NO se le aplican descuentos
          // Los descuentos de garantía y cliente frecuente NO afectan el total manual
          const totalFinal = totalManualNum;

          // Recalcular el desglose del IVA basado en el total manual
          const sinIVA = totalFinal / 1.16;
          const IVA = totalFinal - sinIVA;
          setTotalSinIVA(sinIVA);
          setMontoIVA(IVA);
          setTotalConDescuento(totalFinal);
        }
      } catch (error) {
        console.error("Error al recalcular con total manual:", error);
      }
    } else if (!aplicarTotalManual) {
      // Si se desactiva el total manual, recalcular con el total automático
      try {
        // Calcular el total automático de productos
        const totalProductos = productos_watch.reduce((sum, p) => {
          const cantidad = Number(p?.cantidad) || 0;
          const precio = Number(p?.precio) || 0;
          return sum + (cantidad * precio);
        }, 0);

        // Aplicar descuento de garantía si existe
        let totalConGarantia = totalProductos;
        if (aplicaGarantia && porcentajeGarantia > 0) {
          const descuentoGarantiaCalculado = totalProductos * (porcentajeGarantia / 100);
          totalConGarantia = totalProductos - descuentoGarantiaCalculado;
        }


        // Aplicar descuento de cliente si existe
        const descuentoActivo = usarDescuentoPersonalizado ? descuentoPersonalizado : descuento;
        const totalFinalAutomatico = descuentoActivo > 0
          ? totalConGarantia * (1 - descuentoActivo / 100)
          : totalConGarantia;

        const sinIVA = totalFinalAutomatico / 1.16;
        const IVA = totalFinalAutomatico - sinIVA;
        setTotalSinIVA(isNaN(sinIVA) ? 0 : sinIVA);
        setMontoIVA(isNaN(IVA) ? 0 : IVA);
        setTotalConDescuento(isNaN(totalFinalAutomatico) ? 0 : totalFinalAutomatico);
      } catch (error) {
        console.error("Error al recalcular totales automáticos:", error);
      }
    }
  }, [totalManual, aplicarTotalManual, productos_watch, sumaPreciosProductos, preciosModificados, descuento, descuentoPersonalizado, usarDescuentoPersonalizado, aplicaGarantia, porcentajeGarantia]);

  // Recalcular totales de pago cuando cambie el total con descuentos
  useEffect(() => {
    if (pagoMultiple.metodos_pago.length > 0) {
      calcularTotalesPago(pagoMultiple.metodos_pago);
    }
  }, [totalConDescuento]);

  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        setLoading(true);

        // MISMO FILTRO QUE ORDERS: Usar el filtro del backend si no es admin
        let ventasUrl = "/ventas";
        if (!isAdmin && user?.sucursal) {
          ventasUrl = `/ventas?sucursal=${user.sucursal}`;
        }


        const [
          ventasData,
          clientesData,
          productosData,
          sucursalesData,
          tiposPagoData,
        ] = await Promise.all([
          api.get(ventasUrl),
          getClientes(),
          getProductos(),
          getSucursales(),
          getTiposPago(),
        ]);

        setSales((Array.isArray(ventasData.data) ? ventasData.data : ventasData) as ExtendedVenta[]);
        setClientes(clientesData);
        // Filtrar solo productos activos (activo puede ser boolean o tinyint 1/0)
        setProductos(productosData.filter((p: any) => p.activo === true || p.activo === 1));
        setSucursales(sucursalesData);
        setTiposPago(tiposPagoData);

        if (tiposPagoData.length > 0) {
          setSelectedTipoPago(tiposPagoData[0].id_tipo_pago);
        }

        setError(null);
      } catch (err) {
        console.error("Error fetching initial data:", err);
        setError("Error al cargar los datos iniciales");
      } finally {
        setLoading(false);
      }
    };

    fetchInitialData();
  }, [isAdmin, user?.sucursal]); // Agregar dependencias como en Orders

  const ModalCotizaciones = () => (
    <div className="fixed z-40 inset-0 overflow-y-auto">
      <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
        <div className="fixed inset-0 transition-opacity" aria-hidden="true">
          <div className="absolute inset-0 bg-gray-500 opacity-75 dark:opacity-60"></div>
        </div>

        <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-6xl sm:w-full">
          <div className="bg-white dark:bg-dark-elevated px-4 pt-5 pb-4 sm:p-6">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-dark-text">
                Gestión de Cotizaciones
              </h3>
              <button
                onClick={() => {
                  setShowCotizacionesModal(false);
                  setCotizaciones([]);
                }}
                className="text-gray-400 dark:text-dark-muted hover:text-gray-500 dark:hover:text-dark-subtle"
              >
                <svg
                  className="h-6 w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            {/* Botón para crear nueva cotización */}
            <div className="mb-6 flex justify-between items-center">
              <div className="flex items-center space-x-4">
                <button
                  onClick={() => {
                    setSelectedSale(null);
                    setEsCotizacion(true);
                    setIsModalOpen(true);
                    setShowCotizacionesModal(false);
                  }}
                  className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                >
                  <svg
                    className="w-4 h-4 mr-2"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 4v16m8-8H4"
                    />
                  </svg>
                  Nueva Cotización
                </button>

                <button
                  onClick={cargarCotizaciones}
                  disabled={loadingCotizaciones}
                  className="inline-flex items-center px-4 py-2 border border-gray-300 dark:border-dark-border text-sm font-medium rounded-md text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                >
                  <svg
                    className="w-4 h-4 mr-2"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                  </svg>
                  {loadingCotizaciones ? "Cargando..." : "Actualizar"}
                </button>
              </div>

              <div className="text-sm text-gray-600 dark:text-dark-subtle">
                Total: {cotizaciones.length} cotizaciones
              </div>
            </div>

            {/* Lista de cotizaciones */}
            {loadingCotizaciones ? (
              <div className="flex justify-center items-center h-32">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              </div>
            ) : (
              <div className="space-y-4 max-h-96 overflow-y-auto">
                {cotizaciones.length > 0 ? (
                  cotizaciones.map((cotizacion) => (
                    <div
                      key={cotizacion.id_venta}
                      className="border border-gray-200 dark:border-dark-border rounded-lg p-4 hover:bg-gray-50 dark:hover:bg-dark-hover"
                    >
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <div className="flex items-center space-x-2 mb-2">
                            <h4 className="text-lg font-medium text-gray-900 dark:text-dark-text">
                              #{cotizacion.id_venta} -{" "}
                              {getClientName(cotizacion)}
                            </h4>
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                              Cotización
                            </span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-3">
                            <div>
                              <span className="text-sm text-gray-500 dark:text-dark-muted">
                                Fecha:
                              </span>
                              <div className="font-medium">
                                {formatDate(cotizacion.fecha)}
                              </div>
                            </div>
                            <div>
                              <span className="text-sm text-gray-500 dark:text-dark-muted">
                                Total:
                              </span>
                              <div className="font-bold text-green-600">
                                ${formatTotal(cotizacion.total)}
                              </div>
                            </div>
                            <div>
                              <span className="text-sm text-gray-500 dark:text-dark-muted">
                                Sucursal:
                              </span>
                              <div className="font-medium">
                                {cotizacion.sucursal?.nombre ||
                                  "No especificada"}
                              </div>
                            </div>
                          </div>

                          <div className="mb-3">
                            <span className="text-sm text-gray-500 dark:text-dark-muted">
                              Productos:
                            </span>
                            <div className="text-sm text-gray-700 dark:text-dark-subtle mt-1">
                              {getProductsList(cotizacion)}
                            </div>
                          </div>

                          {cotizacion.observaciones && (
                            <div className="mb-3">
                              <span className="text-sm text-gray-500 dark:text-dark-muted">
                                Observaciones:
                              </span>
                              <div className="text-sm text-gray-700 dark:text-dark-subtle mt-1 italic">
                                "{cotizacion.observaciones}"
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col space-y-2 ml-4">
                          <button
                            onClick={() =>
                              generateCotizacionPDF({
                                cliente: getClientName(cotizacion),
                                fecha: cotizacion.fecha,
                                id_sucursal: cotizacion.id_sucursal,
                                productos:
                                  cotizacion.detalles?.map((d) => ({
                                    id_producto: d.id_producto,
                                    nombre:
                                      d.producto?.nombre ||
                                      `Producto ${d.id_producto}`,
                                    cantidad: d.cantidad,
                                    precio: d.precio_unitario,
                                  })) || [],
                                descuento: cotizacion.descuento || 0,
                                totalFinal: cotizacion.total,
                                observaciones: cotizacion.observaciones || '',
                              })
                            }
                            className="inline-flex items-center px-3 py-1.5 border border-blue-300 text-xs font-medium rounded-md text-blue-700 bg-white hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                            title="Generar PDF"
                          >
                            <svg
                              className="w-4 h-4 mr-1"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                              />
                            </svg>
                            PDF
                          </button>

                          <button
                            onClick={() => {
                              setSelectedSale(cotizacion);
                              setEsCotizacion(true);
                              setIsModalOpen(true);
                              setShowCotizacionesModal(false);
                            }}
                            className="inline-flex items-center px-3 py-1.5 border border-gray-300 dark:border-dark-border text-xs font-medium rounded-md text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                            title="Editar cotización"
                          >
                            <svg
                              className="w-4 h-4 mr-1"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                              />
                            </svg>
                            Editar
                          </button>

                          <button
                            onClick={() =>
                              convertirCotizacionAVenta(cotizacion)
                            }
                            className="inline-flex items-center px-3 py-1.5 border border-green-300 text-xs font-medium rounded-md text-green-700 bg-white hover:bg-green-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
                            title="Convertir a venta"
                          >
                            <svg
                              className="w-4 h-4 mr-1"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                              />
                            </svg>
                            Vender
                          </button>

                          <button
                            onClick={() => duplicarCotizacion(cotizacion)}
                            className="inline-flex items-center px-3 py-1.5 border border-yellow-300 text-xs font-medium rounded-md text-yellow-700 bg-white hover:bg-yellow-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-yellow-500"
                            title="Duplicar cotización"
                          >
                            <svg
                              className="w-4 h-4 mr-1"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                              />
                            </svg>
                            Duplicar
                          </button>

                          {isAdmin && (
                            <button
                              onClick={async () => {
                                if (
                                  await showConfirm(
                                    "¿Estás seguro de que deseas eliminar esta cotización?"
                                  )
                                ) {
                                  handleDelete(cotizacion);
                                  cargarCotizaciones(); // Recargar lista
                                }
                              }}
                              className="inline-flex items-center px-3 py-1.5 border border-red-300 text-xs font-medium rounded-md text-red-700 bg-white hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                              title="Eliminar cotización"
                            >
                              <svg
                                className="w-4 h-4 mr-1"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                />
                              </svg>
                              Eliminar
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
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
                      No hay cotizaciones
                    </h3>
                    <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted">
                      Comienza creando una nueva cotización.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  useEffect(() => {
    // Establecer "Público General (México)" como cliente predeterminado cuando se carguen los clientes
    if (clientes.length > 0 && !selectedSale && isModalOpen) {
      const clientePublico = clientes.find(
        (c) =>
          c.nombre?.toLowerCase().includes("publico general") ||
          (c.nombre?.toLowerCase() === "publico" &&
           c.apellidos?.toLowerCase() === "general (méxico)") ||
          (c.nombre?.toLowerCase() === "publico" &&
           c.apellidos?.toLowerCase().includes("general"))
      );

      if (clientePublico) {
        setValue("cliente", formatClientName(clientePublico));
      }
    }
  }, [clientes, selectedSale, setValue, isModalOpen]);
  // Resetear el formulario cuando se abre el modal
  useEffect(() => {
    if (isModalOpen) {
      // Detectar si selectedSale cambió de tener valor a null (cerró edición y abrió nueva venta)
      const cambioANuevaVenta = prevSelectedSaleRef.current !== null && selectedSale === null;

      // Si cambió de edición a nueva venta, forzar reinicialización
      if (cambioANuevaVenta) {        
        modalInicializadoRef.current = false;
      } else if (!selectedSale) {
        // Si es nueva venta pero no hay cambio detectado (primera apertura), no marcar como inicializado
        // Esto permite que el bloque de reset (línea 6568) se ejecute
        modalInicializadoRef.current = false;
      } else {
        // Es edición - marcar que el modal está inicializado
        modalInicializadoRef.current = true;
      }

      // Actualizar la referencia anterior DESPUÉS de hacer las comprobaciones
      prevSelectedSaleRef.current = selectedSale;

      if (selectedSale) {
        // Función async interna para cargar datos de la venta
        const cargarDatosVenta = async () => {
          const esUnaCotizacion = selectedSale.estado === "cotizacion";

          // CORRECCIÓN: Solo actualizar si es diferente para evitar bucles
          if (esCotizacion !== esUnaCotizacion) {
            setEsCotizacion(esUnaCotizacion);
          }



          // ... resto del código de edición existente (mantener igual)

          // NUEVO: Cargar datos de garantía si existen
          if (selectedSale.aplica_garantia) {
            setAplicaGarantia(true);
            setTipoGarantia(selectedSale.tipo_garantia || "DEFECTO_FABRICA");
            setPorcentajeGarantia(Number(selectedSale.porcentaje_garantia) || 0);
            setFolioVentaOriginal(selectedSale.folio_venta_original || "");
            setObservacionesGarantia(selectedSale.observaciones_garantia || "");
          } else {
            setAplicaGarantia(false);
            setTipoGarantia("DEFECTO_FABRICA");
            setPorcentajeGarantia(0);
            setFolioVentaOriginal("");
            setObservacionesGarantia("");
          }

          let productosParaFormulario: {
            id_producto: number;
            nombre: string;
            cantidad: number;
            precio: number;
          }[] = [];

          if (selectedSale.detalles && Array.isArray(selectedSale.detalles)) {
            productosParaFormulario = selectedSale.detalles.map((detalle) => ({
              id_producto: detalle.id_producto,
              nombre: detalle.producto?.nombre || `Producto ${detalle.id_producto}`,
              cantidad: detalle.cantidad,
              precio: Number(detalle.precio_unitario),
            }));
          } else if (
            selectedSale.productos &&
            Array.isArray(selectedSale.productos)
          ) {
            productosParaFormulario = selectedSale.productos.map((producto) => ({
              id_producto: producto.id_producto,
              nombre: producto.nombre,
              cantidad: producto.cantidad,
              precio: Number(producto.precio),
            })) as typeof productosParaFormulario;
          }

          if (productosParaFormulario.length === 0) {
            productosParaFormulario = [
              { id_producto: 0, nombre: "", cantidad: 1, precio: 0 },
            ];
          }

          // CRÍTICO: Detectar precios modificados al cargar la venta
          // Comparar el precio guardado con el precio original del catálogo
          const nuevosOriginales = new Map<number, number>();
          const nuevosModificados = new Set<number>();

          productosParaFormulario.forEach((producto) => {
            if (producto.id_producto > 0) {
              const productoOriginal = productos.find(p => p.id_producto === producto.id_producto);
              const precioOriginal = Number(productoOriginal?.precio_venta) || 0;
              const precioGuardado = Number(producto.precio) || 0;

              // Guardar el precio original del catálogo
              nuevosOriginales.set(producto.id_producto, precioOriginal);

              // Si el precio guardado es diferente al original, marcarlo como modificado
              if (precioOriginal > 0 && Math.abs(precioGuardado - precioOriginal) > 0.01) {
                nuevosModificados.add(producto.id_producto);
              }
            }
          });

          setPreciosOriginales(nuevosOriginales);
          setPreciosModificados(nuevosModificados);

          // Obtener nombre del cliente
          let clienteNombre = "Público en general";
          if (
            typeof selectedSale.cliente === "object" &&
            selectedSale.cliente !== null
          ) {
            if (selectedSale.cliente.id_cliente === 0) {
              clienteNombre = "Público en general";
            } else {
              clienteNombre = `${selectedSale.cliente.nombre} ${selectedSale.cliente.apellidos}`;
            }
          } else if (typeof selectedSale.cliente === "string") {
            clienteNombre = selectedSale.cliente;
          }

          // CORRECCIÓN: Configurar el estado correctamente según el tipo
          reset({
            cliente: clienteNombre,
            fecha: formatDate(selectedSale.fecha),
            estado: esUnaCotizacion
              ? "cotizacion"
              : selectedSale.estado || "pendiente",
            productos: productosParaFormulario,
          });

          // Configurar otros campos
          setSelectedSucursal(selectedSale.id_sucursal || sucursalVendedor);
          // CORRECCIÓN: No configurar tipo de pago para cotizaciones
          if (!esUnaCotizacion) {
            const tipoPagoCargado = selectedSale.id_tipo_pago ||
              (tiposPago.length > 0 ? tiposPago[0].id_tipo_pago : 0);
            setSelectedTipoPago(tipoPagoCargado);

            // Si el tipo de pago NO es efectivo, marcar reembolsable como obligatorio
            const tipoPagoSeleccionado = tiposPago.find(t => t.id_tipo_pago === tipoPagoCargado);
            if (tipoPagoSeleccionado && tipoPagoSeleccionado.tipo.toLowerCase() !== "efectivo") {
              // Para todos los tipos excepto efectivo, reembolsable es obligatorio (true)
              setReembolsable(true);
            } else {
              // Si es efectivo, usar el valor guardado o 'B' por defecto
              const tipoVentaCargado = (selectedSale as any).tipo_venta || null;
              setReembolsable(tipoVentaCargado === 'A');
            }
          } else {
            // Para cotizaciones, no configurar reembolsable
            setReembolsable(false);
          }
          setObservaciones(selectedSale.observaciones || "");

          // Configurar descuentos
          if (selectedSale.cliente_frecuente) {
            setClienteFrecuente(true);
            setDescuento(selectedSale.descuento || 0);
          } else {
            setClienteFrecuente(false);
            setDescuento(0);
          }

          // Configurar total manual
          if (selectedSale.total_manual) {
            setTotalManual(selectedSale.total_manual.toString());
            setAplicarTotalManual(true);
          } else {
            setTotalManual(selectedSale.total.toString());
            setAplicarTotalManual(false);
          }
        };

        // Llamar a la función async
        cargarDatosVenta();
      } else {
        // Solo resetear campos si el modal se acaba de abrir (no cuando se actualizan cascos)
        if (!modalInicializadoRef.current) {


          // IMPORTANTE: NO cambiar esCotizacion aquí, solo usar el valor actual
          reset({
            cliente: "",
            fecha: getFechaMexico(),
            // CORRECCIÓN: Estado inicial según el tipo YA ESTABLECIDO
            estado: esCotizacion ? "cotizacion" : "pendiente",
            productos: [{ id_producto: 0, nombre: "", cantidad: 1, precio: 0 }],
          });

          setSelectedSucursal(sucursalVendedor);

          // CORRECCIÓN: Solo configurar tipo de pago para ventas
          if (!esCotizacion && tiposPago.length > 0) {
            const tipoPagoPorDefecto = tiposPago[0].id_tipo_pago;
            setSelectedTipoPago(tipoPagoPorDefecto);
            // Si el tipo de pago NO es efectivo, marcar reembolsable como obligatorio
            const tipoPagoSeleccionado = tiposPago.find(t => t.id_tipo_pago === tipoPagoPorDefecto);
            if (tipoPagoSeleccionado && tipoPagoSeleccionado.tipo.toLowerCase() !== "efectivo") {
              setReembolsable(true);
            } else {
              setReembolsable(false);
            }
          }

          // Configurar cliente "Público General (México)" por defecto
          if (clientes.length > 0) {
            const clientePublico = clientes.find(
              (c) =>
                c.nombre?.toLowerCase().includes("público general") ||
                (c.nombre?.toLowerCase() === "público" &&
                 c.apellidos?.toLowerCase() === "general (méxico)") ||
                (c.nombre?.toLowerCase() === "público" &&
                 c.apellidos?.toLowerCase().includes("general"))
            );

            if (clientePublico) {
              setTimeout(() => {
                setValue("cliente", formatClientName(clientePublico));
              }, 100);
            }
          }

          // Resetear campos
          setObservaciones("");
          setClienteFrecuente(false);
          setDescuento(0);
          setTotalManual("");
          setAplicarTotalManual(false);
          setDescuentoPersonalizado(0);
          setUsarDescuentoPersonalizado(false);
          // NUEVO: Resetear campos de garantía
          setAplicaGarantia(false);
          setTipoGarantia("DEFECTO_FABRICA");
          setPorcentajeGarantia(0);
          setFolioVentaOriginal("");
          setObservacionesGarantia("");
          // NUEVO: Resetear reembolsable
          setReembolsable(false);
        }
      }

      // Resetear cambios en ambos casos (solo si el modal se acaba de abrir)
      if (!modalInicializadoRef.current || selectedSale) {
        setCambiosRealizados([]);
        resetearPagosMultiples();
      }
    } else {
      // Cuando el modal se cierra, resetear ambas referencias
      // Esto asegura que el modal esté limpio para la próxima apertura
      modalInicializadoRef.current = false;
      prevSelectedSaleRef.current = null;
    }
  }, [
    isModalOpen,
    selectedSale,
    reset,
    sucursalVendedor,
    tiposPago,
    // MANTENER esCotizacion en las dependencias pero manejarlo correctamente
    esCotizacion,
    setValue,
    clientes,
  ]);

  const handleTotalManualChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const valorIngresado = e.target.value;

    setTotalManual(valorIngresado);

    const valorNumerico = parseFloat(valorIngresado);
    if (!isNaN(valorNumerico) && valorNumerico >= 0) {
      const esValorDiferente =
        Math.abs(valorNumerico - totalConDescuento) > 0.01;
      setAplicarTotalManual(esValorDiferente);
    } else {
      setAplicarTotalManual(false);
    }
  };

  // NUEVO: Función para cargar cotizaciones
  const cargarCotizaciones = async () => {
    try {
      setLoadingCotizaciones(true);
      let ventasUrl = "/ventas";
      if (!isAdmin && user?.sucursal) {
        ventasUrl = `/ventas?sucursal=${user.sucursal}`;
      }
      const response = await api.get(ventasUrl);
      const todasLasVentas: any[] = Array.isArray(response.data) ? response.data : [];
      const cotizacionesFiltradas = todasLasVentas.filter(
        (venta: any) => (venta.estado as string) === "cotizacion"
      ) as ExtendedVenta[];
      setCotizaciones(cotizacionesFiltradas);
    } catch (error) {
      console.error("Error al cargar cotizaciones:", error);
      setError("Error al cargar las cotizaciones");
    } finally {
      setLoadingCotizaciones(false);
    }
  };

  // Función para cargar ventas en efectivo del mes actual
  const cargarVentasEfectivo = async () => {
    try {
      setLoadingVentasEfectivo(true);
      
      // Obtener fecha actual en zona horaria de México y calcular inicio y fin del mes
      const ahora = getDateMexico();
      const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
      const finMes = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0, 23, 59, 59);
      
      // Obtener ventas en efectivo (filtradas por sucursal si no es admin)
      const sucursalId = isAdmin ? undefined : (user?.sucursal ? parseInt(user.sucursal) : undefined);
      const todasVentasEfectivo = await getVentasEfectivo(sucursalId);
      
      // Filtrar por mes actual y solo ventas completadas (las únicas que se pueden cancelar)
      const ventasDelMes = todasVentasEfectivo.filter((venta) => {
        const fechaVenta = new Date(venta.fecha);
        const esDelMes = fechaVenta >= inicioMes && fechaVenta <= finMes;
        const esCompletada = venta.estado === 'completada';
        return esDelMes && esCompletada;
      }) as ExtendedVenta[];
      
      setVentasEfectivo(ventasDelMes);
    } catch (error) {
      console.error("Error al cargar ventas en efectivo:", error);
      await showError("Error al cargar las ventas en efectivo");
    } finally {
      setLoadingVentasEfectivo(false);
    }
  };

  // NUEVO: Función para convertir cotización a venta
  const convertirCotizacionAVenta = async (cotizacion: ExtendedVenta) => {
    if (
      await showConfirm(
        "¿Deseas convertir esta cotización en una venta? Se configurará automáticamente el estado y método de pago."
      )
    ) {
      try {
        // Crear una copia de la cotización con estado y método de pago configurados
        const cotizacionConvertida: ExtendedVenta = {
          ...cotizacion,
          estado: "completada" as const, // Cambiar estado automáticamente
        };

        setSelectedSale(cotizacionConvertida);
        setEsCotizacion(false); // Importante: cambiar a modo venta

        // Configurar método de pago por defecto (el primero disponible)
        if (tiposPago.length > 0) {
          setSelectedTipoPago(tiposPago[0].id_tipo_pago);
        }

        setIsModalOpen(true);
        setShowCotizacionesModal(false);

        // Mostrar mensaje informativo sobre los cambios realizados
        await showInfo(
          "La cotización se ha configurado para convertirse en venta:\n\n" +
          "Estado: Completada\n" +
          "Método de pago: " + (tiposPago.length > 0 ? tiposPago[0].tipo : "Pendiente de configurar") + "\n\n" +
          "Puedes modificar estos valores antes de guardar."
        );
      } catch (error) {
        console.error("Error al convertir cotización:", error);
        await showError("Error al convertir la cotización");
      }
    }
  };

  // NUEVO: Función para duplicar cotización
  const duplicarCotizacion = async (cotizacion: ExtendedVenta) => {
    if (await showConfirm("¿Deseas crear una nueva cotización basada en esta?")) {
      // Crear una "nueva" cotización con los mismos datos pero sin ID
      const cotizacionDuplicada = {
        ...cotizacion,
        id_venta: undefined, // Remover ID para que se cree como nueva
        fecha: getFechaMexico(), // Fecha actual en zona horaria de México
      };

      setSelectedSale(cotizacionDuplicada as ExtendedVenta);
      setEsCotizacion(true);
      setIsModalOpen(true);
      setShowCotizacionesModal(false);
    }
  };

  const fetchVentas = async () => {
    try {
      setLoading(true);

      let ventasUrl = "/ventas";
      if (!isAdmin && user?.sucursal) {
        ventasUrl = `/ventas?sucursal=${user.sucursal}`;
      }



      const data = await api.get(ventasUrl);
      setSales((Array.isArray(data.data) ? data.data : data) as ExtendedVenta[]);
      setError(null);
    } catch (err) {
      setError("Error al cargar las ventas");
      console.error("Error fetching ventas:", err);
    } finally {
      setLoading(false);
    }
  };

  // NUEVA FUNCIÓN: Recargar productos para actualizar stock en tiempo real
  const fetchProductos = async () => {
    try {
      const productosData = await getProductos();
      // Filtrar solo productos activos (activo puede ser boolean o tinyint 1/0)
      setProductos(productosData.filter((p: any) => p.activo === true || p.activo === 1));
    } catch (err) {
      console.error("Error al recargar productos:", err);
    }
  };


  const handleAddProduct = () => {
    setActiveProductRowIndex(-1);
    setShowProductModal(true);
  };

  const handleRemoveProduct = (index: number) => {
    if (fields.length > 1) {
      remove(index);
      // Limpiar el valor local del input de precio al eliminar
      setPrecioInputValues(prev => {
        const newValues = { ...prev };
        delete newValues[index];
        // Reindexar los valores restantes
        const reindexed: Record<number, string> = {};
        Object.keys(newValues).forEach(key => {
          const keyNum = parseInt(key);
          if (keyNum > index) {
            reindexed[keyNum - 1] = newValues[keyNum];
          } else {
            reindexed[keyNum] = newValues[keyNum];
          }
        });
        return reindexed;
      });
    }
  };


  // Función helper para formatear precios de forma segura
  // NUEVO: Estado para rastrear si cliente frecuente fue activado automáticamente
  const [clienteFrecuenteAutomatico, setClienteFrecuenteAutomatico] =
    useState<boolean>(false);

  // Función helper para formatear precios de forma segura
  const formatPrecioSeguro = (precio: number): string => {
    try {
      if (typeof precio !== "number" || isNaN(precio) || !isFinite(precio)) {
        return "0.00";
      }
      return precio.toFixed(2);
    } catch (error) {
      console.error("Error formateando precio:", error);
      return "0.00";
    }
  };

  // NUEVA FUNCIÓN: Manejar cambio manual de cliente frecuente
  const handleClienteFrecuenteChange = (checked: boolean) => {
    setClienteFrecuente(checked);

    if (checked) {
      // Marcado manualmente - NO es automático
      setClienteFrecuenteAutomatico(false);
    } else {
      // Desmarcado manualmente - limpiar todo
      setClienteFrecuenteAutomatico(false);
      setDescuento(0);
    }
  };

  // FUNCIÓN CORREGIDA: SIN descuento automático
  const handlePrecioUnitarioChange = (index: number, nuevoPrecio: number) => {


    try {
      const precioValidado = Number(nuevoPrecio) || 0;
      const producto = watch(`productos.${index}`);

      if (!producto?.id_producto) {
        setValue(`productos.${index}.precio`, precioValidado);
        return;
      }

      // Guardar id_producto en constante para evitar problemas de tipo
      const idProducto = producto.id_producto;

      // Obtener precio original de forma segura
      let precioOriginal: number = preciosOriginales.get(idProducto) ?? 0;

      if (typeof precioOriginal !== "number" || isNaN(precioOriginal)) {
        const productoOriginal = productos.find(
          (p) => p.id_producto === idProducto
        );
        precioOriginal = Number(productoOriginal?.precio_venta) || 0;

        if (isNaN(precioOriginal)) {
          precioOriginal = 0;
        }

        setPreciosOriginales((prev) =>
          new Map(prev).set(idProducto, precioOriginal)
        );
      }

      // Comparar precios (ambos son números válidos ahora)
      const diferencia = Math.abs(precioValidado - precioOriginal);

      if (diferencia > 0.01) {
        // SOLO marcar como modificado - NO aplicar descuento automático
        setPreciosModificados((prev) =>
          new Set(prev).add(idProducto)
        );



  
        // El usuario debe activar cliente frecuente manualmente si lo desea
      } else {
        // Precio igual al original, limpiar modificación
        setPreciosModificados((prev) => {
          const newSet = new Set(prev);
          newSet.delete(idProducto);
          return newSet;
        });



        // Si no hay más precios modificados, limpiar cliente frecuente automático
        const nuevosModificados = new Set(preciosModificados);
        nuevosModificados.delete(idProducto);

        if (nuevosModificados.size === 0 && clienteFrecuenteAutomatico) {

          setClienteFrecuente(false);
          setClienteFrecuenteAutomatico(false);
          setDescuento(0);
        }
      }

      // Solo hacer un setValue para evitar re-renders innecesarios
      setValue(`productos.${index}.precio`, precioValidado);
    } catch (error) {
      console.error("Error en handlePrecioUnitarioChange:", error);
      setValue(`productos.${index}.precio`, 0);
    }
  };
  // MEJORA: Función para manejar cambios en campos editables con registro de cambios
  const handleFieldChangeWithTracking = async (
    fieldName: string,
    oldValue: any,
    newValue: any,
    ventaId?: number
  ) => {
    if (selectedSale && oldValue !== newValue) {
      let cambioDescripcion = "";

      switch (fieldName) {
        case "tipo_pago":
          const tipoAnterior =
            tiposPago.find((t) => t.id_tipo_pago === oldValue)?.tipo ||
            "Desconocido";
          const tipoNuevo =
            tiposPago.find((t) => t.id_tipo_pago === newValue)?.tipo ||
            "Desconocido";
          cambioDescripcion = `Método de pago cambiado de "${tipoAnterior}" a "${tipoNuevo}"`;
          break;
        case "observaciones":
          cambioDescripcion = `Observaciones modificadas: "${newValue}"`;
          break;
        case "estado":
          cambioDescripcion = `Estado cambiado de "${oldValue}" a "${newValue}"`;
          break;
        default:
          cambioDescripcion = `${fieldName} modificado`;
      }

      const nuevosCambios = [...cambiosRealizados, cambioDescripcion];
      setCambiosRealizados(nuevosCambios);

      // Notificar al admin si no es admin
      if (!isAdmin && ventaId) {
        try {
          await notificarCambiosAdmin(
            ventaId,
            [cambioDescripcion],
            "campo_modificado"
          );
        } catch (error) {
          console.error("Error al notificar cambio:", error);
        }
      }
    }
  };

  const handleSucursalChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const valor = e.target.value;
    const nuevaSucursalId = valor ? Number(valor) : null;
    const sucursalAnterior = selectedSucursal;

    setSelectedSucursal(nuevaSucursalId);

    if (nuevaSucursalId !== null) {
      filtrarProductosPorSucursal(nuevaSucursalId);
    } else {
      setProductosPorSucursal([]);
    }

    // Registrar cambio si es una edición
    if (selectedSale && sucursalAnterior !== nuevaSucursalId) {
      handleFieldChangeWithTracking(
        "sucursal",
        sucursalAnterior,
        nuevaSucursalId,
        selectedSale.id_venta
      );
    }
  };

  const handleTipoPagoChange = async (
    e: React.ChangeEvent<HTMLSelectElement>
  ) => {
    const nuevoTipoPago = Number(e.target.value);
    const tipoPagoAnterior = selectedTipoPago;

    setSelectedTipoPago(nuevoTipoPago);

    // Si el tipo de pago NO es efectivo, marcar reembolsable como obligatorio
    const tipoPagoSeleccionado = tiposPago.find(t => t.id_tipo_pago === nuevoTipoPago);
    if (tipoPagoSeleccionado && tipoPagoSeleccionado.tipo.toLowerCase() !== "efectivo") {
      // Para todos los tipos excepto efectivo, reembolsable es obligatorio (true)
      setReembolsable(true);
    }
    // Si es efectivo, el usuario puede elegir (no forzamos)

    // Registrar cambio si es una edición
    if (selectedSale && tipoPagoAnterior !== nuevoTipoPago) {
      await handleFieldChangeWithTracking(
        "tipo_pago",
        tipoPagoAnterior,
        nuevoTipoPago,
        selectedSale.id_venta
      );
    }
  };

  const handleObservacionesChange = async (
    e: React.ChangeEvent<HTMLTextAreaElement>
  ) => {
    const nuevasObservaciones = e.target.value;
    const observacionesAnteriores = observaciones;

    setObservaciones(nuevasObservaciones);

    // Registrar cambio si es una edición y hay diferencia significativa
    if (
      selectedSale &&
      observacionesAnteriores !== nuevasObservaciones &&
      nuevasObservaciones.trim() !== ""
    ) {
      await handleFieldChangeWithTracking(
        "observaciones",
        observacionesAnteriores,
        nuevasObservaciones,
        selectedSale.id_venta
      );
    }
  };

  // Validar formulario de cliente
// Actualiza tu función de validación:

// En validateClienteForm, agregar validación para campos faltantes:
const validateClienteForm = (): boolean => {

  
  const errors: Partial<Record<keyof ClienteCreate, string>> = {};

  // Validaciones básicas (REQUERIDAS)
  if (!clienteForm.nombre?.trim()) {
    errors.nombre = "El nombre es requerido";
  }
  // Apellidos es opcional

  // Email ya no es obligatorio - solo validar formato si se proporciona
  if (clienteForm.email?.trim() && !/\S+@\S+\.\S+/.test(clienteForm.email)) {
    errors.email = "El email no es válido";
  }

  // AGREGAR: Validaciones para campos fiscales OBLIGATORIOS
  if (!clienteForm.rfc?.trim()) {
    errors.rfc = "El RFC es requerido";
  } else if (
    clienteForm.rfc !== "XAXX010101000" &&
    !/^[A-ZÑ&]{3,4}[0-9]{6}[A-V1-9][A-Z1-9][0-9A]$/.test(clienteForm.rfc)
  ) {
    errors.rfc = "El RFC no tiene un formato válido";
  }

  if (!clienteForm.razons?.trim()) {
    errors.razons = "La razón social es requerida";
  }

  if (!clienteForm.usocfdi || clienteForm.usocfdi === "") {
    errors.usocfdi = "Debe seleccionar un uso de CFDI";
  }

  if (!clienteForm.regimen?.trim()) {
    errors.regimen = "El régimen fiscal es requerido";
  }

  // ✅ AGREGAR: Validaciones para dirección OBLIGATORIA
  if (!clienteForm.calle?.trim()) {
    errors.calle = "La calle es requerida";
  }

  // Número exterior ya no es obligatorio
  // Colonia es opcional - se guardará como "N/A" si está vacío

  if (!clienteForm.ciudad?.trim()) {
    errors.ciudad = "La ciudad es requerida";
  }

  if (!clienteForm.estado?.trim()) {
    errors.estado = "El estado es requerido";
  }

  // Validar código postal: debe tener exactamente 5 dígitos como string
  const codposStr = String(clienteForm.codpos || '');
  if (!codposStr.trim() || codposStr.trim().length !== 5 || !/^\d{5}$/.test(codposStr.trim())) {
    errors.codpos = "El código postal debe ser un número de 5 dígitos";
  }

  
  setClienteFormErrors(errors);
  
  return Object.keys(errors).length === 0;
};

  const validarPagosAntesDEnviar = () => {
    // Si no es cotización y tiene pagos múltiples configurados
    if (!esCotizacion && pagoMultiple.metodos_pago.length > 0) {
      if (pagoMultiple.faltante > 0.01) {
        // Tolerancia de 1 centavo por redondeos
        setError(
          `Falta pagar: ${pagoMultiple.faltante.toFixed(
            2
          )}. Complete el pago usando "Configurar Métodos de Pago".`
        );
        return false;
      }
    }
    return true;
  };



const handleSaveCliente = async () => {



  if (!validateClienteForm()) {
    return;
  }

  try {
    setCreatingCliente(true);

    // CORRECCIÓN: Usar la misma estructura que pedidoModal.tsx
    const clienteData: ClienteCreate = {
      // Datos básicos (requeridos)
      nombre: clienteForm.nombre.trim(),
      apellidos: esEmpresaCliente ? '' : clienteForm.apellidos.trim(),
      email: clienteForm.email.trim(),

      // Datos opcionales - solo incluir si tienen valor (igual que pedidoModal.tsx)
      ...(clienteForm.email2?.trim() && { email2: clienteForm.email2.trim() }),
      ...(clienteForm.email3?.trim() && { email3: clienteForm.email3.trim() }),
      ...(clienteForm.telefono?.trim() && { telefono: clienteForm.telefono.trim() }),

      // Datos fiscales
      rfc: clienteForm.rfc?.trim().toUpperCase() || "",
      razons: clienteForm.razons?.trim() || "",
      usocfdi: clienteForm.usocfdi || "", // Mantener el valor exacto sin modificar
      regimen: clienteForm.regimen?.trim() || "601",
      ...(clienteForm.numregidtrib?.trim() && { numregidtrib: clienteForm.numregidtrib.trim() }),

      // Dirección
      calle: clienteForm.calle?.trim() || "",
      numero_exterior: clienteForm.numero_exterior?.trim() || "",
      ...(clienteForm.numero_interior?.trim() && { numero_interior: clienteForm.numero_interior.trim() }),
      colonia: clienteForm.colonia?.trim() || "N/A",
      ciudad: clienteForm.ciudad?.trim() || "",
      delegacion: clienteForm.delegacion?.trim() || "",
      ...(clienteForm.localidad?.trim() && { localidad: clienteForm.localidad.trim() }),
      estado: clienteForm.estado?.trim() || "",
      codpos: clienteForm.codpos?.trim() || "",
      pais: clienteForm.pais?.trim() || "MEX"
    };


    // USAR LA MISMA FUNCIÓN que pedidoModal.tsx
    let response;
    let newCliente;

    if (clienteEditando) {
      // Modo edición - actualizar cliente existente
      response = await api.put(`/clientes/${clienteEditando.id_cliente}`, clienteData);
      newCliente = response.data;
    } else {
      // Modo creación - crear nuevo cliente
      response = await api.post("/clientes", clienteData);
      newCliente = response.data;
    }

    // --- INICIO INTEGRACIÓN FACTURA.COM ---
    // Usar SIEMPRE el backend (.env) para sincronizar (sin cfdi_config en el navegador).
    // SOLO sincronizar con Factura.com si el cliente tiene email (requerido por Factura.com)
    if (clienteForm.email && clienteForm.email.trim() !== '') {
      try {
        await api.post('/cfdi/sincronizar-cliente', {
          clienteData: {
            rfc: clienteForm.rfc?.trim().toUpperCase() || "",
            razons: clienteForm.razons?.trim() || "",
            codpos: clienteForm.codpos || "29070",
            email: clienteForm.email.trim(),
            regimen: clienteForm.regimen?.trim() || "616",
            pais: clienteForm.pais || "MEX",
            nombre: clienteForm.nombre.trim(),
            usocfdi: clienteForm.usocfdi,
            apellidos: clienteForm.apellidos?.trim() || "",
            telefono: clienteForm.telefono?.trim() || "",
            calle: clienteForm.calle?.trim() || "Sin especificar",
            numero_exterior: clienteForm.numero_exterior?.trim() || "S/N",
            numero_interior: clienteForm.numero_interior?.trim() || "",
            colonia: clienteForm.colonia?.trim() || "Centro",
            ciudad: clienteForm.ciudad?.trim() || "Tuxtla Gutiérrez",
            delegacion: clienteForm.delegacion?.trim() || "Tuxtla Gutiérrez",
            estado: clienteForm.estado?.trim() || "Chiapas",
          }
        });
        console.log('Cliente sincronizado con Factura.com (vía backend)');
      } catch (facturaError) {
        console.warn('No se pudo sincronizar con Factura.com (cliente creado en BD local):', facturaError);
        // No fallar la creación del cliente si Factura.com falla
      }
    } else {
      console.log('Cliente sin email - no se sincroniza con Factura.com');
    }

    // --- FIN INTEGRACIÓN FACTURA.COM ---

    // Actualizar lista de clientes
    if (clienteEditando) {
      // Modo edición - actualizar el cliente en la lista
      setClientes(prev => prev.map(c => c.id_cliente === newCliente.id_cliente ? newCliente : c));
    } else {
      // Modo creación - agregar a la lista
      setClientes(prev => [...prev, newCliente]);
    }

    // Seleccionar cliente en formulario
    setValue("cliente", newCliente.apellidos ? `${newCliente.nombre} ${newCliente.apellidos}` : newCliente.nombre);

    // Limpiar y cerrar modal
    setShowClienteModal(false);
    setClienteForm(initialClienteForm);
    setClienteFormErrors({});
    setClienteEditando(null);
    setEsEmpresaCliente(false);

    await showSuccess(clienteEditando ? 'Cliente actualizado exitosamente' : 'Cliente creado exitosamente');

  } catch (err: any) {
    console.error("ERROR en handleSaveCliente:", err);

    let errorMessage = "Error al crear el cliente.";

    if (err.response?.data?.message) {
      errorMessage = err.response.data.message;
    } else if (err.message) {
      errorMessage = err.message;
    }

    // Email duplicado ahora está permitido (casos de uso B2B)
    if (errorMessage.toLowerCase().includes('rfc')) {
      setClienteFormErrors({
        rfc: "Este RFC ya está registrado. Por favor verifica el RFC.",
      });
    } else {
      setClienteFormErrors({
        nombre: errorMessage,
      });
    }

    await showError(`Error: ${errorMessage}`);
  } finally {
    setCreatingCliente(false);
  }
};


const handleClienteFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
  const { name, value } = e.target;
  
  let processedValue: string | number = value;
  
  if (name === 'codpos') {
    // Código postal: solo dígitos, máximo 5, preservar ceros iniciales
    const numericValue = value.replace(/\D/g, '').slice(0, 5);
    processedValue = numericValue;
  } else if (name === 'rfc') {
    // RFC siempre en mayúsculas - NO hacer trim aquí
    processedValue = value.toUpperCase();
  } else if (name === 'email' || name === 'email2' || name === 'email3') {
    // Emails en minúsculas - NO hacer trim aquí
    processedValue = value.toLowerCase();
  } else if (name === 'telefono') {
    // Solo números para teléfono
    processedValue = value.replace(/\D/g, '');
  } else if (name === 'usocfdi') {
    // Asegurarnos de que el valor del uso CFDI se mantenga exactamente como se seleccionó
    processedValue = value;
    
  } else {
    processedValue = value;
  }
  
  setClienteForm(prev => ({
    ...prev,
    [name]: processedValue,
  }));

  // Limpiar error del campo si existe
  if (clienteFormErrors[name as keyof ClienteCreate]) {
    setClienteFormErrors(prev => ({
      ...prev,
      [name]: undefined,
    }));
  }
};

  // Funciones auxiliares
  const getProductsList = (sale: ExtendedVenta): string => {
    try {
      // Detectar si es una venta de casco o grupo usando la expresión regular en observaciones
      const observaciones = sale.observaciones || '';
      if (observaciones.includes('CODE: Venta de casco')) {
        // Formato: "CODE: Venta de casco. ID: [id_casco] | Cantidad: [cantidad] | Producto: [nombre_producto] | [observaciones]"
        const codeMatch = observaciones.match(/CODE: Venta de casco\. ID:\s*(\d+)\s*\|\s*Cantidad:\s*(\d+)\s*\|\s*Producto:\s*(.+?)(?:\s*\|\s*(.+))?$/);

        if (codeMatch) {
          // Nuevo formato con nombre del producto
          const nombreProducto = codeMatch[3] ? codeMatch[3].trim() : 'Casco';
          return nombreProducto;
        } else {
          // Formato anterior sin "Producto:"
          const codeMatchOld = observaciones.match(/CODE: Venta de casco\. ID:\s*(\d+)\s*\|\s*Cantidad:\s*(\d+)(?:\s*\|\s*(.*))?/);
          if (codeMatchOld) {
            return 'Casco (ID: ' + codeMatchOld[1] + ')';
          }
        }
      }

      // Detectar si es una venta de grupo
      if (observaciones.includes('CODE: Venta de grupo')) {
        // Formato: "CODE: Venta de grupo. ID: [id_grupo] | Cantidad: [cantidad] | Producto: [codigo] - [nombre] | [observaciones]"
        // Usar [^|]+? para el producto y [\s\S]* para las observaciones (soporta saltos de línea)
        const codeMatch = observaciones.match(/CODE: Venta de grupo\. ID:\s*(\d+)\s*\|\s*Cantidad:\s*(\d+)\s*\|\s*Producto:\s*([^|]+?)(?:\s*\|\s*([\s\S]*))?$/);

        if (codeMatch) {
          const nombreProducto = codeMatch[3] ? codeMatch[3].trim() : 'Grupo';
          return nombreProducto;
        }
      }

      if (sale.detalles && Array.isArray(sale.detalles)) {
        const detalles = sale.detalles;
        if (detalles.length <= 3) {
          return detalles
            .map(
              (detalle) =>
                `${
                  detalle.producto?.nombre || `Producto ${detalle.id_producto}`
                }`
            )
            .join(", ");
        } else {
          const firstThree = detalles
            .slice(0, 3)
            .map(
              (detalle) =>
                `${
                  detalle.producto?.nombre || `Producto ${detalle.id_producto}`
                }`
            )
            .join(", ");
          return `${firstThree} y ${detalles.length - 3} más`;
        }
      }

      if (sale.productos && Array.isArray(sale.productos)) {
        const productos = sale.productos;
        if (productos.length <= 3) {
          return productos.map((producto) => producto.nombre).join(", ");
        } else {
          const firstThree = productos
            .slice(0, 3)
            .map((producto) => producto.nombre)
            .join(", ");
          return `${firstThree} y ${productos.length - 3} más`;
        }
      }

      return "";
    } catch (error) {
      console.error("Error al obtener lista de productos:", error);
      return "Error al obtener productos";
    }
  };

  const getTotalQuantity = (sale: ExtendedVenta): number => {
    // Detectar si es una venta de casco o grupo usando la expresión regular en observaciones
    const observaciones = sale.observaciones || '';
    if (observaciones.includes('CODE: Venta de casco')) {
      // Formato: "CODE: Venta de casco. ID: [id_casco] | Cantidad: [cantidad] | Producto: [nombre_producto] | [observaciones]"
      const codeMatch = observaciones.match(/CODE: Venta de casco\. ID:\s*(\d+)\s*\|\s*Cantidad:\s*(\d+)\s*\|\s*Producto:\s*(.+?)(?:\s*\|\s*(.+))?$/);

      if (codeMatch) {
        // Nuevo formato con nombre del producto
        return parseInt(codeMatch[2]) || 0;
      } else {
        // Formato anterior sin "Producto:"
        const codeMatchOld = observaciones.match(/CODE: Venta de casco\. ID:\s*(\d+)\s*\|\s*Cantidad:\s*(\d+)(?:\s*\|\s*(.*))?/);
        if (codeMatchOld) {
          return parseInt(codeMatchOld[2]) || 0;
        }
      }
    }

    // Detectar si es una venta de grupo
    if (observaciones.includes('CODE: Venta de grupo')) {
      // Formato: "CODE: Venta de grupo. ID: [id_grupo] | Cantidad: [cantidad] | Producto: [codigo] - [nombre] | [observaciones]"
      // Usar [^|]+? para el producto y [\s\S]* para las observaciones (soporta saltos de línea)
      const codeMatch = observaciones.match(/CODE: Venta de grupo\. ID:\s*(\d+)\s*\|\s*Cantidad:\s*(\d+)\s*\|\s*Producto:\s*([^|]+?)(?:\s*\|\s*([\s\S]*))?$/);

      if (codeMatch) {
        return parseInt(codeMatch[2]) || 0;
      }
    }

    if (sale.detalles && Array.isArray(sale.detalles)) {
      return sale.detalles.reduce(
        (sum, detalle) => sum + (detalle.cantidad || 0),
        0
      );
    }

    if (sale.productos && Array.isArray(sale.productos)) {
      return sale.productos.reduce(
        (sum, producto) => sum + (producto.cantidad || 0),
        0
      );
    }

    return 0;
  };

  const canGenerateFactura = (sale: ExtendedVenta): boolean => {
    const estado = getSaleStatus(sale);

    // Se pueden facturar ventas con estado "completada" o "pendiente"
    if (estado !== "completada" && estado !== "pendiente") {
      return false;
    }
    
    // Verificar si ya tiene una factura timbrada usando columnas legacy
    const statusFactura = sale.cfdi_status;
    
    // Si ya tiene factura timbrada, no se puede facturar de nuevo
    if (statusFactura === 'timbrado') {
      return false;
    }
    
    // Si tiene UUID de factura, verificar el estado
    if (sale.cfdi_uuid) {
      // Solo permitir regenerar si el status es 'error' o 'cancelado'
      if (statusFactura === 'error' || statusFactura === 'cancelado') {
        return true; // Permitir regenerar si hubo error o fue cancelada
      }
      
      // Si tiene UUID pero el status es 'pendiente' o null/undefined, bloquear
      // (algo está mal, no permitir facturar para evitar duplicados)
      if (statusFactura === 'pendiente' || !statusFactura) {
        return false; // Ya tiene UUID pero estado inválido
      }
      
      // Por defecto, si tiene UUID y no es error/cancelado, bloquear
      return false;
    }
    
    // Si no tiene UUID, permitir facturar (nueva factura)
    return true;
  };

  const isRfcPublicoGeneral = (rfc?: string | null): boolean => {
    if (!rfc) return false;
    const rfcUpper = rfc.toUpperCase().trim();
    return rfcUpper === 'XAXX010101000' || rfcUpper.startsWith('XAXX010101');
  };

  const canGenerateFacturaPostGlobal = (sale: ExtendedVenta): boolean => {
    // Solo disponible para administradores
    if (!isAdmin) return false;
    // Debe estar timbrada (global) y ser público general
    const rfc = typeof sale.cliente === 'object' && sale.cliente !== null ? (sale.cliente as any).rfc : null;
    if (!isRfcPublicoGeneral(rfc)) return false;
    if (sale.cfdi_status !== 'timbrado' || !sale.cfdi_uuid) return false;
    // Para evitar casos raros: solo ventas completadas
    const estado = getSaleStatus(sale);
    if (estado !== 'completada') return false;
    return true;
  };

  const handleFacturarVenta = async (sale: ExtendedVenta) => {
    try {
      // Validar que la venta se pueda facturar
      if (!canGenerateFactura(sale)) {
        await showWarning("Esta venta no se puede facturar.");
        return;
      }

      // Validar que tenga ID de venta
      if (!sale.id_venta) {
        await showError("Error: La venta no tiene un ID válido.");
        return;
      }

      // Validar que tenga cliente con RFC
      const clienteRFC = typeof sale.cliente === 'object' && sale.cliente !== null 
        ? sale.cliente.rfc 
        : null;
      
      if (!sale.cliente || !clienteRFC) {
        await showError("La venta no tiene un cliente con RFC válido.");
        return;
      }

      // Abrir modal de verificación de clientes
      setVentaParaFacturar(sale);
      setModoFacturacion('normal');
      setFiltroRFC(clienteRFC);
      setClienteSeleccionado(null); // Resetear selección
      // Default de UsoCFDI: desde el cliente local (si existe) o G03.
      // RFC genérico (público en general) debe usar S01.
      const rfcUpper = (clienteRFC || '').toUpperCase();
      const usoDefault =
        rfcUpper === 'XAXX010101000'
          ? 'S01'
          : (typeof sale.cliente === 'object' && sale.cliente !== null ? (sale.cliente as any).usocfdi : null) || 'G03';
      setUsoCfdiSeleccionado(usoDefault);
      setShowClienteFacturaModal(true);
      
      // Cargar cliente de Factura.com por RFC exacto
      await cargarClientesFactura(clienteRFC);
      
    } catch (error: any) {
      console.error("Error al preparar facturación:", error);
      await showError("Error al preparar la facturación. Intenta nuevamente.");
    }
  };

  const handleFacturarPostGlobal = async (sale: ExtendedVenta) => {
    try {
      if (!canGenerateFacturaPostGlobal(sale)) {
        await showWarning(
          "Esta venta no es elegible para factura post-global.\n\nRequisitos: venta timbrada globalmente (público general) y en estado completada."
        );
        return;
      }

      setVentaParaFacturar(sale);
      setModoFacturacion('postGlobal');
      setClienteSeleccionado(null);
      setClientesFactura([]);
      setFiltroRFC('');
      setUsoCfdiSeleccionado('G03');
      setShowClienteFacturaModal(true);
    } catch (error) {
      console.error('Error preparando facturación post-global:', error);
      await showError('Error al preparar la facturación post-global. Intenta nuevamente.');
    }
  };

  // Función para cargar clientes de Factura.com filtrados por RFC exacto
  const cargarClientesFactura = async (rfcFiltro?: string) => {
    try {
      setLoadingClientesFactura(true);

      if (!rfcFiltro) {
        setClientesFactura([]);
        return;
      }

      // Buscar cliente específico por RFC exacto
      const response = await api.post('/facturacion/clientes/buscar-rfc', {
        rfc: rfcFiltro.toUpperCase()
      });

      // Verificar respuesta (puede ser response: 'success' o status: 'success')
      const isSuccess = response.data &&
                       (response.data.response === 'success' || response.data.status === 'success');

      if (isSuccess) {
        const cliente = response.data.data || response.data.Data || response.data.cliente;
        // Si se encontró un cliente, ponerlo en un array
        setClientesFactura(cliente ? [cliente] : []);
      } else {
        setClientesFactura([]);
      }
    } catch (error) {
      console.error("Error al buscar cliente en Factura.com:", error);
      setClientesFactura([]);
    } finally {
      setLoadingClientesFactura(false);
    }
  };

  // Función para sincronizar cliente con Factura.com
  const sincronizarCliente = async () => {
    if (!ventaParaFacturar) return;

    const clienteVenta = typeof ventaParaFacturar.cliente === 'object' 
      ? ventaParaFacturar.cliente as any
      : null;

    if (!clienteVenta || !clienteVenta.id_cliente) {
      await showError("No se puede sincronizar: información del cliente incompleta.");
      return;
    }

    try {
      await showInfo("Sincronizando cliente con Factura.com...", "Por favor espera");

      // Preparar datos del cliente para sincronización
      const clienteData = {
        rfc: clienteVenta.rfc,
        razons: clienteVenta.razons || `${clienteVenta.nombre} ${clienteVenta.apellidos}`.trim(),
        nombre: clienteVenta.nombre,
        apellidos: clienteVenta.apellidos,
        email: clienteVenta.email || '',
        telefono: clienteVenta.telefono || '',
        calle: clienteVenta.calle || clienteVenta.direccion || 'Sin especificar',
        numero_exterior: clienteVenta.numero_exterior || 'S/N',
        numero_interior: clienteVenta.numero_interior || '',
        colonia: clienteVenta.colonia || 'Centro',
        codpos: clienteVenta.codpos || '29070',
        ciudad: clienteVenta.ciudad || 'Tuxtla Gutiérrez',
        delegacion: clienteVenta.delegacion || 'Tuxtla Gutiérrez',
        estado: clienteVenta.estado || 'Chiapas',
        pais: clienteVenta.pais || 'MEX',
        usocfdi: clienteVenta.usocfdi || 'G03',
        regimen: clienteVenta.regimen || '616'
      };

      // Ya no se envían credenciales - el backend usa su .env
      const response = await api.post('/cfdi/sincronizar-cliente', {
        clienteData: clienteData
        // No se envía config - el backend usará las credenciales del .env
      });

      console.log('📥 Respuesta de sincronización:', response.data);

      // Verificar respuesta (puede ser response: 'success' o status: 'success')
      const isSuccess = response.data &&
                       (response.data.response === 'success' || response.data.status === 'success');

      if (isSuccess) {
        const cliente = response.data.cliente || response.data.data || response.data.Data;
        const uid = cliente?.UID || cliente?.uid || response.data.uid || response.data.UID;

        await showSuccess(
          `Cliente sincronizado exitosamente.\n\nUID: ${uid}`,
          "Sincronización Exitosa"
        );

        // Si la respuesta incluye el cliente, agregarlo a la lista directamente
        if (cliente) {
          setClientesFactura([cliente]);
        } else {
          // Solo intentar recargar si no viene el cliente en la respuesta
          try {
            await cargarClientesFactura(clienteVenta.rfc);
          } catch (error) {
            console.warn('No se pudo recargar la lista de clientes, pero la sincronización fue exitosa');
          }
        }
      } else {
        await showError(response.data?.message || "Error al sincronizar el cliente");
      }
    } catch (error: any) {
      console.error("Error al sincronizar cliente:", error);
      const mensaje = error.response?.data?.message || error.message || "Error al sincronizar el cliente";
      await showError(mensaje);
    }
  };

  // Función para crear cliente en Factura.com
  const crearClienteFactura = async () => {
    if (!ventaParaFacturar) return;

    const clienteVenta = typeof ventaParaFacturar.cliente === 'object' 
      ? ventaParaFacturar.cliente as any
      : null;

    if (!clienteVenta || !clienteVenta.rfc) {
      await showError("No se puede crear: el cliente no tiene RFC.");
      return;
    }

    try {
      await showInfo("Creando cliente en Factura.com...", "Por favor espera");

      // Preparar datos del cliente para creación
      const clienteData = {
        razons: clienteVenta.razons || `${clienteVenta.nombre} ${clienteVenta.apellidos}`.trim(),
        rfc: clienteVenta.rfc.toUpperCase(),
        regimen: clienteVenta.regimen || '616',
        nombre: clienteVenta.nombre,
        apellidos: clienteVenta.apellidos,
        email: clienteVenta.email || '',
        telefono: clienteVenta.telefono || '',
        calle: clienteVenta.calle || clienteVenta.direccion || 'Sin especificar',
        numero: clienteVenta.numero_exterior || 'S/N',
        interior: clienteVenta.numero_interior || '',
        colonia: clienteVenta.colonia || 'Centro',
        codpos: clienteVenta.codpos || '29070',
        ciudad: clienteVenta.ciudad || 'Tuxtla Gutiérrez',
        delegacion: clienteVenta.delegacion || 'Tuxtla Gutiérrez',
        estado: clienteVenta.estado || 'Chiapas',
        pais: clienteVenta.pais || 'MEX',
        usocfdi: clienteVenta.usocfdi || 'G03'
      };

      // Ya no se envían credenciales - el backend usa su .env
      console.log('📤 Enviando datos del cliente a Factura.com:', { clienteData });

      const response = await api.post('/facturacion/clientes/crear', {
        clienteData
        // No se envía config - el backend usará las credenciales del .env
      });

      console.log('📥 Respuesta de Factura.com:', response.data);

      // Verificar respuesta (puede ser response: 'success' o status: 'success')
      const isSuccess = response.data &&
                       (response.data.response === 'success' || response.data.status === 'success');

      if (isSuccess) {
        // Extraer datos del cliente y UID de diferentes posibles ubicaciones
        const clienteCreado = response.data.data || response.data.Data || response.data.cliente;
        const uid = clienteCreado?.UID ||
                   clienteCreado?.uid ||
                   response.data.UID ||
                   response.data.uid;

        await showSuccess(
          `Cliente creado exitosamente en Factura.com.\n\nUID: ${uid}`,
          "Cliente Creado"
        );

        // Si la respuesta incluye el cliente, agregarlo a la lista directamente
        if (clienteCreado) {
          setClientesFactura([clienteCreado]);
        } else {
          // Solo intentar recargar si no viene el cliente en la respuesta
          try {
            await cargarClientesFactura(clienteVenta.rfc);
          } catch (error) {
            console.warn('No se pudo recargar la lista de clientes, pero la creación fue exitosa');
          }
        }
      } else {
        // Mostrar error con más detalle
        const errorMsg = response.data?.message || response.data?.error || "Error al crear el cliente";
        const errorDetails = response.data?.details || response.data?.validationErrors || '';
        const fullMessage = errorDetails ? `${errorMsg}\n\nDetalles: ${errorDetails}` : errorMsg;

        console.error('❌ Error en respuesta:', response.data);
        await showError(fullMessage);
      }
    } catch (error: any) {
      console.error("❌ Error al crear cliente:", error);
      console.error("❌ Error completo:", error.response?.data);

      // Construir mensaje de error detallado
      let mensaje = "Error al crear el cliente";

      if (error.response?.data?.message) {
        mensaje = error.response.data.message;
      } else if (error.response?.data?.error) {
        mensaje = error.response.data.error;
      } else if (error.message) {
        mensaje = error.message;
      }

      // Agregar detalles adicionales si existen
      if (error.response?.data?.details) {
        mensaje += `\n\nDetalles: ${JSON.stringify(error.response.data.details, null, 2)}`;
      }

      if (error.response?.data?.validationErrors) {
        mensaje += `\n\nErrores de validación: ${error.response.data.validationErrors}`;
      }

      await showError(mensaje);
    }
  };

  // Función para proceder con la facturación después de verificar
  const procederConFacturacion = async () => {
    if (!ventaParaFacturar) return;

    if (modoFacturacion === 'postGlobal') {
      // En post-global SIEMPRE se requiere seleccionar un cliente final (UID)
      const clienteUIDParaFacturar = clienteSeleccionado
        ? (clienteSeleccionado.UID || clienteSeleccionado.uid)
        : null;

      if (!clienteUIDParaFacturar) {
        await showWarning('Selecciona un cliente en Factura.com para emitir la factura nueva.');
        return;
      }

      try {
        setShowClienteFacturaModal(false);

        Swal.fire({
          title: 'Procesando factura post-global...',
          text: 'Se timbrará una Nota de Crédito (Egreso) contra la factura global y una Factura nueva al cliente',
          icon: 'info',
          allowOutsideClick: false,
          allowEscapeKey: false,
          showConfirmButton: false,
          didOpen: () => {
            Swal.showLoading();
          }
        });

        const resp = await api.post('/ajustes-fiscales', {
          ventasIds: [ventaParaFacturar.id_venta],
          clienteUID: clienteUIDParaFacturar,
          usoCFDI: usoCfdiSeleccionado,
          nc_tipo_relacion: '01'
        });

        Swal.close();

        const ajuste = resp.data?.data;
        const ncUuid = ajuste?.nc_uuid;
        const facUuid = ajuste?.factura_nueva_uuid;

        await showSuccess(
          `Proceso completado.\n\nNota de crédito UUID: ${ncUuid || 'N/D'}\nFactura nueva UUID: ${facUuid || 'N/D'}`,
          'Factura post-global'
        );
      } catch (error: any) {
        Swal.close();
        console.error('Error al generar ajuste fiscal (post-global):', error);
        const msg = error?.response?.data?.message || error?.message || 'Error al generar la factura post-global';
        await showError(msg);
      } finally {
        setVentaParaFacturar(null);
      }

      return;
    }

    // Si hay un cliente seleccionado, usar su UID; si no, el backend usará el UID de la BD
    const clienteUIDParaFacturar = clienteSeleccionado 
      ? (clienteSeleccionado.UID || clienteSeleccionado.uid)
      : null;

    try {
      setShowClienteFacturaModal(false);
      
      // Mostrar loader que no se puede cerrar manualmente
      Swal.fire({
        title: 'Procesando facturación...',
        text: 'Por favor espera, esto puede tardar unos momentos',
        icon: 'info',
        allowOutsideClick: false,
        allowEscapeKey: false,
        showConfirmButton: false,
        didOpen: () => {
          Swal.showLoading();
        }
      });

      // Llamar a la nueva ruta del backend para facturar
      const response = await api.post(`/ventas/${ventaParaFacturar.id_venta}/facturar`, {
        // Si se seleccionó un cliente del modal, enviar su UID
        clienteUID: clienteUIDParaFacturar || undefined,
        // UsoCFDI seleccionado manualmente en el modal (debe aplicarse al CFDI)
        usoCFDI: usoCfdiSeleccionado,
        // config es opcional - si no se envía, el backend usa .env
      });

      // Cerrar el loader automáticamente
      Swal.close();

      // Verificar que la respuesta sea exitosa
      if (response.data && response.data.response === 'success') {
        // Refrescar las ventas para obtener los datos actualizados (incluyendo el UUID)
        await fetchVentas();

        // Buscar la venta actualizada para confirmar que tiene UUID
        const ventasActualizadas = await api.get(`/ventas/${ventaParaFacturar.id_venta}`);
        const ventaActualizada = ventasActualizadas.data;

        if (ventaActualizada && ventaActualizada.cfdi_uuid) {
          await showSuccess(
            `Factura generada exitosamente.\n\nFolio: ${ventaActualizada.cfdi_folio_serie || ventaParaFacturar.folio}\nLa venta ha sido actualizada con los datos de facturación.`,
            "Facturación Exitosa"
          );
        } else {
          await showSuccess(
            "Factura generada exitosamente.\n\nLa venta ha sido actualizada con los datos de facturación.",
            "Facturación Exitosa"
          );
        }
      } else {
        // Si la respuesta no es exitosa pero no hay error HTTP
        console.error("Respuesta no exitosa:", response.data);

        let mensaje = "Error desconocido al generar la factura";

        if (response.data?.message) {
          // Si message es un objeto, convertirlo a string
          if (typeof response.data.message === 'object') {
            console.error("El mensaje es un objeto:", response.data.message);
            mensaje = JSON.stringify(response.data.message, null, 2);
          } else {
            mensaje = String(response.data.message);
          }
        }

        console.error("Mensaje a mostrar:", mensaje);
        await showError(mensaje);
      }

    } catch (error: any) {
      // Cerrar el loader si aún está abierto
      Swal.close();

      console.error("Error al facturar venta:", error);
      console.error("Error completo:", JSON.stringify(error, null, 2));

      // Manejo de errores específicos
      if (error.response) {
        const status = error.response.status;
        const errorData = error.response.data;

        console.error("Error response data:", errorData);
        console.error("Error response data type:", typeof errorData);
        console.error("Error message:", errorData?.message);
        console.error("Error message type:", typeof errorData?.message);

        let mensajeError = "Error al facturar la venta.";

        // Intentar extraer el mensaje del error
        let extractedMessage = "";
        if (errorData?.message) {
          // Si message es un objeto, convertirlo a string legible
          if (typeof errorData.message === 'object') {
            console.error("El mensaje es un objeto:", errorData.message);
            extractedMessage = JSON.stringify(errorData.message, null, 2);
          } else {
            extractedMessage = String(errorData.message);
          }
        }

        console.error("Extracted message:", extractedMessage);

        switch (status) {
          case 400:
            mensajeError = extractedMessage || "La venta no puede ser facturada. Verifica que:\n- Esté en estado 'completada'\n- Tenga productos\n- El cliente tenga RFC válido\n- El cliente esté sincronizado con Factura.com";
            break;
          case 404:
            mensajeError = extractedMessage || "Venta no encontrada.";
            break;
          case 401:
            mensajeError = extractedMessage || "No tienes autorización para facturar ventas.";
            break;
          case 500:
            mensajeError = extractedMessage || "Error interno del servidor. Por favor, intenta nuevamente.";
            break;
          default:
            mensajeError = extractedMessage || `Error ${status}: ${error.response.statusText}`;
        }

        console.error("Mensaje final a mostrar:", mensajeError);

        await showError(mensajeError);
      } else if (error.request) {
        // Error de conexión
        await showError("No se pudo conectar con el servidor. Verifica tu conexión a internet.");
      } else {
        // Error en la configuración de la petición
        await showError("Error al configurar la petición. Por favor, intenta nuevamente.");
      }
    } finally {
      setVentaParaFacturar(null);
    }
  };

  // Función para obtener ventas del día actual
  const addDaysYmd = (ymd: string, days: number): string => {
    const [y, m, d] = ymd.split("-").map((n) => Number(n));
    const dt = new Date(Date.UTC(y, m - 1, d));
    dt.setUTCDate(dt.getUTCDate() + days);
    return dt.toISOString().slice(0, 10);
  };

const filteredSales = sales
  .filter((sale) => {
    // CORRECCIÓN: Validación segura del cliente
    let clienteNombre = "";
    try {
      if (typeof sale.cliente === "object" && sale.cliente !== null) {
        const nombre = sale.cliente.nombre || "";
        const apellidos = sale.cliente.apellidos || "";
        clienteNombre = `${nombre} ${apellidos}`.trim();
      } else if (typeof sale.cliente === "string") {
        clienteNombre = sale.cliente;
      } else {
        clienteNombre = "";
      }
    } catch (error) {
      console.error("Error procesando cliente:", error, sale);
      clienteNombre = "";
    }

    const searchTermSafe = (searchTerm || "").toLowerCase();
    const clienteNombreSafe = (clienteNombre || "").toLowerCase();

    const matchesSearch = clienteNombreSafe.includes(searchTermSafe);
    const matchesStatus = statusFilter === "all" || sale.estado === statusFilter;
    // Filtro de sucursal solo para admin
    const matchesSucursal = sucursalFilter === "all" || sale.id_sucursal === Number(sucursalFilter);

    // Filtro por fecha (YYYY-MM-DD) usando la fecha de la venta
    const fechaVentaYmd = convertirFechaMexico(sale.fecha);
    const matchesFechaInicio = !filtroFechaVentaInicio || fechaVentaYmd >= filtroFechaVentaInicio;
    const matchesFechaFin = !filtroFechaVentaFin || fechaVentaYmd <= filtroFechaVentaFin;

    return matchesSearch && matchesStatus && matchesSucursal && matchesFechaInicio && matchesFechaFin;
  })
  .sort((a, b) => {
    try {
      const folioA = Number(a.folio) ?? 0;
      const folioB = Number(b.folio) ?? 0;
      return folioB - folioA; // Mayor folio (ticket más reciente) primero
    } catch (error) {
      console.error("Error ordenando por ticket/folio:", error);
      return 0;
    }
  });
  // Lista que se muestra en la tabla
  const tableSourceList = filteredSales;

  // Ordenar tabla según columna seleccionada (getClientName, getProductsList, etc. se usan más abajo en el componente)
  const sortedTableList = React.useMemo(() => {
    const list = [...tableSourceList];
    const cmp = (a: ExtendedVenta, b: ExtendedVenta): number => {
      let valA: string | number;
      let valB: string | number;
      switch (tableSortBy) {
        case 'ticket': {
          const ticketInfo = (s: ExtendedVenta): { hasHyphen: boolean; num: number } => {
            const raw = s.cfdi_folio_serie ?? String(s.folio ?? s.id_venta ?? '');
            const str = String(raw).trim();
            const hasHyphen = str.includes('-');
            if (hasHyphen) {
              const parts = str.split('-');
              const numPart = parts[parts.length - 1];
              const n = Number(numPart);
              return { hasHyphen: true, num: Number.isFinite(n) ? n : 0 };
            }
            const n = Number(str);
            return { hasHyphen: false, num: Number.isFinite(n) ? n : 0 };
          };
          const infoA = ticketInfo(a);
          const infoB = ticketInfo(b);
          if (infoA.hasHyphen && !infoB.hasHyphen) return -1;
          if (!infoA.hasHyphen && infoB.hasHyphen) return 1;
          if (!infoA.hasHyphen && !infoB.hasHyphen) {
            return tableSortOrder === 'asc' ? infoA.num - infoB.num : infoB.num - infoA.num;
          }
          return tableSortOrder === 'asc' ? infoA.num - infoB.num : infoB.num - infoA.num;
        }
        case 'cliente':
          valA = (typeof a.cliente === 'object' && a.cliente ? `${(a.cliente as any).nombre || ''} ${(a.cliente as any).apellidos || ''}`.trim() : String(a.cliente ?? '')).toLowerCase();
          valB = (typeof b.cliente === 'object' && b.cliente ? `${(b.cliente as any).nombre || ''} ${(b.cliente as any).apellidos || ''}`.trim() : String(b.cliente ?? '')).toLowerCase();
          break;
        case 'total':
          valA = Number(a.total) ?? 0;
          valB = Number(b.total) ?? 0;
          return tableSortOrder === 'asc' ? (valA as number) - (valB as number) : (valB as number) - (valA as number);
        case 'fecha':
          valA = new Date(a.fecha).getTime();
          valB = new Date(b.fecha).getTime();
          return tableSortOrder === 'asc' ? (valA as number) - (valB as number) : (valB as number) - (valA as number);
        case 'cantidad':
          valA = (a.detalles?.reduce((s, d) => s + (Number(d.cantidad) || 0), 0)) ?? 0;
          valB = (b.detalles?.reduce((s, d) => s + (Number(d.cantidad) || 0), 0)) ?? 0;
          return tableSortOrder === 'asc' ? (valA as number) - (valB as number) : (valB as number) - (valA as number);
        case 'sucursal':
          valA = (a.sucursal?.nombre ?? '').toLowerCase();
          valB = (b.sucursal?.nombre ?? '').toLowerCase();
          break;
        case 'metodoPago':
          valA = (a.tipoPago?.tipo ?? '').toLowerCase();
          valB = (b.tipoPago?.tipo ?? '').toLowerCase();
          break;
        case 'estado':
          valA = (a.estado ?? '').toLowerCase();
          valB = (b.estado ?? '').toLowerCase();
          break;
        case 'productos':
          valA = (a.detalles?.map(d => (d.producto as any)?.nombre || '').join(' ') ?? '').toLowerCase();
          valB = (b.detalles?.map(d => (d.producto as any)?.nombre || '').join(' ') ?? '').toLowerCase();
          break;
        default:
          valA = String(a.folio ?? a.id_venta ?? '').toLowerCase();
          valB = String(b.folio ?? b.id_venta ?? '').toLowerCase();
      }
      if (typeof valA === 'string' && typeof valB === 'string') {
        const r = valA.localeCompare(valB);
        return tableSortOrder === 'asc' ? r : -r;
      }
      return 0;
    };
    list.sort(cmp);
    return list;
  }, [tableSourceList, tableSortBy, tableSortOrder]);

  const handleTableSort = (column: string) => {
    if (tableSortBy === column) {
      setTableSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setTableSortBy(column);
      setTableSortOrder(column === 'total' || column === 'fecha' || column === 'cantidad' ? 'desc' : 'asc');
    }
  };

  const SortIcon = ({ column }: { column: string }) => {
    if (tableSortBy !== column) return <span className="text-gray-400 ml-0.5">↕</span>;
    return tableSortOrder === 'asc' ? <span className="text-primary-600 ml-0.5">↑</span> : <span className="text-primary-600 ml-0.5">↓</span>;
  };

  const getStatusColor = (status: string | undefined) => {
    switch (status) {
      case "completada":
        return "bg-green-100 text-green-800";
      case "pendiente":
        return "bg-yellow-100 text-yellow-800";
      case "cancelada":
        return "bg-red-100 text-red-800";
      case "cotizacion":
        return "bg-blue-100 text-blue-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const handleEdit = async (sale: ExtendedVenta) => {
    setSelectedSale(sale);
    setCambiosRealizados([]);
    setIsModalOpen(true);
  };

  const handleDelete = async (sale: ExtendedVenta) => {
    if (!sale.id_venta) {
      setError("No se puede eliminar: la venta no tiene ID");
      return;
    }

    if (await showConfirm("¿Estás seguro de que deseas eliminar esta venta?")) {
      try {
        await deleteVenta(sale.id_venta);
        await fetchVentas();
      } catch (err) {
        console.error("Error deleting venta:", err);
        setError("Error al eliminar la venta");
      }
    }
  };

  const closeModal = () => {

    setIsModalOpen(false);
    setSelectedSale(null);
    setCambiosRealizados([]);
    setEsCotizacion(false);
    // CRÍTICO: Resetear cliente frecuente y descuento
    setClienteFrecuente(false);
    setDescuento(0);
    setDescuentoPersonalizado(0);
    setUsarDescuentoPersonalizado(false);
    // Resetear precios modificados
    setPreciosOriginales(new Map());
    setPreciosModificados(new Set());
    // NUEVO: Resetear garantía al cerrar modal
    setAplicaGarantia(false);
    setTipoGarantia("DEFECTO_FABRICA");
    setPorcentajeGarantia(0);
    setFolioVentaOriginal("");
    setObservacionesGarantia("");

    // CRÍTICO: Resetear solo modalInicializadoRef
    // NO resetear prevSelectedSaleRef aquí - se resetea en el useEffect cuando isModalOpen=false
    // Esto permite detectar el cambio de edición -> nueva venta
    modalInicializadoRef.current = false;

    // Limpiar valores locales de inputs de precio
    setPrecioInputValues({});

    reset();


  };
  const handleNuevaVenta = async () => {
    setSelectedSale(null);
    setEsCotizacion(false);
    setClienteFrecuente(false);
    setDescuento(0);
    setPreciosOriginales(new Map());
    setPreciosModificados(new Set());
    setIsModalOpen(true);
  };

  const agregarProductoALista = (
    producto: Producto,
    precioVenta: number,
    idProducto: number,
    activeProductRowIndex: number = -1
  ) => {
    if (activeProductRowIndex >= 0) {
      // Guardar precio original si no existe
      if (precioVenta !== undefined && !preciosOriginales.has(idProducto)) {
        setPreciosOriginales((prev) =>
          new Map(prev).set(idProducto, precioVenta)
        );
      }

      // Agregar a fila específica
      setValue(
        `productos.${activeProductRowIndex}.id_producto`,
        idProducto
      );
      setValue(`productos.${activeProductRowIndex}.nombre`, producto.nombre);
      setValue(
        `productos.${activeProductRowIndex}.precio`,
        precioVenta
      );

      const currentCantidad =
        Number(watch(`productos.${activeProductRowIndex}.cantidad`)) || 0;
      if (currentCantidad < 1) {
        setValue(`productos.${activeProductRowIndex}.cantidad`, 1);
      }

      // CLAVE: Forzar actualización del array completo
      const currentProductos = [...watch("productos")];
      currentProductos[activeProductRowIndex] = {
        id_producto: idProducto,
        nombre: producto.nombre,
        cantidad: currentCantidad < 1 ? 1 : currentCantidad,
        precio: precioVenta,
      };
      setValue("productos", currentProductos);
    } else {
      // NUEVO: Siempre agregar como línea nueva (no incrementar cantidad)
      // Esto permite que cada línea tenga su propia configuración de grupos independiente
      append({
        id_producto: idProducto,
        nombre: producto.nombre,
        cantidad: 1,
        precio: precioVenta,
      });
    }

    setShowProductModal(false);
    setActiveProductRowIndex(-1);
    setProductSearchTerm("");
  };


const formatClientName = (cliente: { id_cliente: number; nombre: string; apellidos: string }) => {
  if (cliente.id_cliente === 0) {
    return "Público en general";
  }
  return `${cliente.nombre} ${cliente.apellidos}`.trim();
};
const getClientName = (sale: ExtendedVenta) => {
  if (typeof sale.cliente === "object" && sale.cliente !== null) {
    if (sale.cliente.id_cliente === 0) {
      return "Público en general";
    }
    return `${sale.cliente.nombre || ""} ${sale.cliente.apellidos || ""}`;
  }
  return String(sale.cliente || "");
};

  const formatTotal = (value: any): string => {
    try {
      if (value === null || value === undefined || value === "") {
        return "0.00";
      }

      const numValue =
        typeof value === "number"
          ? value
          : typeof value === "string"
          ? parseFloat(value.replace(/[^0-9.-]/g, "")) // Limpiar caracteres no numéricos
          : 0;

      if (isNaN(numValue) || !isFinite(numValue)) {
        return "0.00";
      }

      return numValue.toFixed(2);
    } catch (error) {
      console.error("Error formateando total:", error);
      return "0.00";
    }
  };

  const formatDate = (dateString: string): string => {
    if (!dateString) return "";

    try {
      const d = new Date(dateString);
      return d.toLocaleDateString('en-CA');
    } catch (error) {
      console.error("Error formateando fecha:", error);
      return dateString;
    }
  };

  const getSaleStatus = (sale: ExtendedVenta): string => {
    return sale.estado || "pendiente";
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 p-4 rounded-md">
        <div className="flex">
          <div className="flex-shrink-0">
            <svg
              className="h-5 w-5 text-red-400"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                clipRule="evenodd"
              />
            </svg>
          </div>
          <div className="ml-3">
            <h3 className="text-sm font-medium text-red-800">Error</h3>
            <div className="mt-2 text-sm text-red-700">
              <p>{error}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Vista de tarjetas para móviles
  const renderMobileCards = () => (
    <div className="grid grid-cols-1 gap-4 sm:hidden">
      {sortedTableList.map((sale) => (
        <div key={sale.id_venta} className="bg-white dark:bg-dark-elevated rounded-lg shadow dark:shadow-black/30 p-4">
          <div className="flex justify-between items-start mb-4">
            <div className="flex-1 min-w-0">
              <span className="text-xs text-green-600 font-mono">#{sale.cfdi_folio_serie || sale.folio || sale.id_venta}</span>
              <h3 className="text-lg font-medium text-gray-900 dark:text-dark-text">
                {getClientName(sale)}
              </h3>
              <p className="text-sm text-gray-500 dark:text-dark-muted mt-1">
                {formatDate(sale.fecha)}
              </p>
              {(() => {
                const obs = sale.observaciones || '';
                let limpias = obs;
                const cascoMatch = obs.match(/CODE: Venta de casco\. ID:\s*\d+\s*\|\s*Cantidad:\s*\d+\s*\|\s*Producto:\s*.+?(?:\s*\|\s*(.+))?$/);
                const grupoMatch = obs.match(/CODE: Venta de grupo\. ID:\s*\d+\s*\|\s*Cantidad:\s*\d+\s*\|\s*Producto:\s*[^|]+?(?:\s*\|\s*([\s\S]*))?$/);
                if (cascoMatch) limpias = cascoMatch[1]?.trim() || '';
                else if (grupoMatch) limpias = grupoMatch[1]?.trim() || '';
                else if (obs.startsWith('CODE:')) limpias = '';
                return limpias ? (
                  <p className="text-[10px] text-blue-500 mt-0.5 truncate">{limpias}</p>
                ) : null;
              })()}
            </div>
            <div className="ml-4">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(
                  getSaleStatus(sale)
                )}`}
              >
                {getSaleStatus(sale) === "completada"
                  ? "Completada"
                  : getSaleStatus(sale) === "pendiente"
                  ? "Pendiente"
                  : getSaleStatus(sale) === "cotizacion"
                  ? "Cotización"
                  : "Cancelada"}
              </span>
            </div>
          </div>
          <div className="space-y-3 mb-4">
            <div>
              <span className="text-gray-500 dark:text-dark-muted text-sm">Productos:</span>
              <div className="mt-1">
                <p className="text-sm dark:text-dark-text">{getProductsList(sale)}</p>
              </div>
            </div>
            <div>
              <span className="text-gray-500 dark:text-dark-muted text-sm">Cantidad:</span>
              <span className="ml-2 text-sm dark:text-dark-text">{getTotalQuantity(sale)}</span>
            </div>
            <div>
              <span className="text-gray-500 dark:text-dark-muted text-sm">Total:</span>
              <span className="ml-2 font-bold text-primary-600">
                ${formatTotal(sale.total)}
              </span>
              <div className="flex flex-wrap gap-1 mt-1">
                {sale.aplica_garantia && sale.porcentaje_garantia && sale.porcentaje_garantia > 0 && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-100 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300" title={`Garantía: ${sale.tipo_garantia || 'N/A'} - ${sale.porcentaje_garantia}%`}>
                    Garantía {sale.porcentaje_garantia}%
                  </span>
                )}
                {sale.cliente_frecuente && sale.descuento && sale.descuento > 0 && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300" title={`Descuento cliente: ${sale.descuento}%`}>
                    ⭐ Cliente {sale.descuento}%
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex justify-end space-x-2 pt-3 border-t dark:border-dark-border">
            <button
              onClick={() => handleFacturarVenta(sale)}
              disabled={!canGenerateFactura(sale)}
              className={`inline-flex items-center px-3 py-1.5 border border-green-300 dark:border-green-700 text-xs font-medium rounded-md ${canGenerateFactura(sale) ? 'text-green-700 dark:text-green-400 bg-white dark:bg-dark-elevated hover:bg-green-50 dark:hover:bg-green-900/20 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500' : 'text-green-300 dark:text-green-700 bg-gray-50 dark:bg-dark-surface cursor-not-allowed'}`}
              title="Generar factura"
            >
              <svg
                className="w-4 h-4 mr-1"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5-4h4m-4 0a1 1 0 00-1 1v2h6V4a1 1 0 00-1-1m-4 0h4"
                />
              </svg>
              Facturar
            </button>
            {canGenerateFacturaPostGlobal(sale) && (
              <button
                onClick={() => handleFacturarPostGlobal(sale)}
                className="inline-flex items-center px-3 py-1.5 border border-indigo-300 dark:border-indigo-700 text-xs font-medium rounded-md text-indigo-700 dark:text-indigo-400 bg-white dark:bg-dark-elevated hover:bg-indigo-50 dark:hover:bg-indigo-900/20 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                title="Factura post-global (NC + Factura nueva)"
              >
                Post-global
              </button>
            )}
            <button
              onClick={() => generateTicketFromSale(sale)}
              className="inline-flex items-center px-3 py-1.5 border border-blue-300 dark:border-blue-700 text-xs font-medium rounded-md text-blue-700 dark:text-blue-400 bg-white dark:bg-dark-elevated hover:bg-blue-50 dark:hover:bg-blue-900/20 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            >
              <svg
                className="w-4 h-4 mr-1"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"
                />
              </svg>
              Ticket
            </button>
            <button
              onClick={() => handleEdit(sale)}
              className="inline-flex items-center px-3 py-1.5 border border-gray-300 dark:border-dark-border text-xs font-medium rounded-md text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
            >
              Editar
            </button>
            {isAdmin && (
              <>
                {sale.estado !== "cancelada" &&
                  !(sale.cfdi_status === "timbrado" && sale.cfdi_uuid) && (
                  <button
                    onClick={() => abrirModalCancelacion(sale)}
                    className="inline-flex items-center px-3 py-1.5 border border-red-300 dark:border-red-700 text-xs font-medium rounded-md text-red-700 dark:text-red-400 bg-white dark:bg-dark-elevated hover:bg-red-50 dark:hover:bg-red-900/20 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 ml-2"
                    title="Cancelar venta"
                  >
                    <svg
                      className="w-4 h-4 mr-1"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M6 18L18 6M6 6l12 12"
                      />
                    </svg>
                    Cancelar
                  </button>
                )}
                <button
                  onClick={() => handleDelete(sale)}
                  className="inline-flex items-center px-3 py-1.5 border border-red-300 dark:border-red-700 text-xs font-medium rounded-md text-red-700 dark:text-red-400 bg-white dark:bg-dark-elevated hover:bg-red-50 dark:hover:bg-red-900/20 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                >
                  Eliminar
                </button>
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="space-y-4 sm:space-y-6 p-3 sm:p-4 md:p-6">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-gray-900 dark:text-dark-text">Ventas</h1>
          <p className="mt-1 text-xs sm:text-sm text-gray-500 dark:text-dark-muted">
            Gestión y seguimiento de ventas y cotizaciones
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setShowReportsModal(true)}
            className="inline-flex items-center px-3 sm:px-4 py-2 border border-green-600 text-xs sm:text-sm font-medium rounded-md text-green-600 bg-white dark:bg-dark-elevated hover:bg-green-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
          >
            <svg
              className="w-4 h-4 sm:mr-2"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
            <span className="hidden sm:inline">Generar Reporte</span>
          </button>

          <button
            onClick={async () => {
              setShowCancelacionesModal(true);
              await cargarVentasEfectivo();
            }}
            className="inline-flex items-center px-3 sm:px-4 py-2 border border-red-600 text-xs sm:text-sm font-medium rounded-md text-red-600 bg-white dark:bg-dark-elevated hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
          >
            <svg
              className="w-4 h-4 sm:mr-2"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
            <span className="hidden sm:inline">Cancelaciones</span>
          </button>

          <button
            onClick={() => setShowFacturacionGlobalModal(true)}
            className="inline-flex items-center px-3 sm:px-4 py-2 border border-purple-600 text-xs sm:text-sm font-medium rounded-md text-purple-600 bg-white dark:bg-dark-elevated hover:bg-purple-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500"
            title="Facturar ventas de público en general del día"
          >
            <svg
              className="w-4 h-4 sm:mr-2"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
              />
            </svg>
            <span className="hidden sm:inline">Facturación Global</span>
          </button>

          <button
            onClick={() => {
              setShowCotizacionesModal(true);
              cargarCotizaciones();
            }}
            className="inline-flex items-center px-3 sm:px-4 py-2 border border-blue-600 text-xs sm:text-sm font-medium rounded-md text-blue-600 bg-white dark:bg-dark-elevated hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
          >
            <svg
              className="w-4 h-4 sm:mr-2"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
            <span className="hidden sm:inline">Ver Cotizaciones</span>
          </button>

          <button
            onClick={() => {

              setSelectedSale(null);
              setEsCotizacion(true); // CRÍTICO: Establecer ANTES de abrir modal
              setIsModalOpen(true);

            }}
            className="inline-flex items-center px-3 sm:px-4 py-2 border border-primary-600 text-xs sm:text-sm font-medium rounded-md text-primary-600 bg-white dark:bg-dark-elevated hover:bg-primary-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
          >
            <span className="hidden sm:inline">Nueva</span> Cotización
          </button>
          <button
            onClick={handleNuevaVenta}
            className="inline-flex items-center px-3 sm:px-4 py-2 border border-transparent text-xs sm:text-sm font-medium rounded-md shadow-sm text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
          >
            <span className="hidden sm:inline">Nueva</span> Venta
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="space-y-3">
        {/* Renglón 1: búsqueda */}
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="block w-full pl-10 pr-3 py-2 border border-gray-300 dark:border-dark-border rounded-md leading-5 bg-white dark:bg-dark-input placeholder-gray-500 dark:placeholder-dark-muted dark:text-dark-text focus:outline-none focus:placeholder-gray-400 focus:ring-1 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
              placeholder="Buscar por cliente..."
            />
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <svg
                className="h-5 w-5 text-gray-400 dark:text-dark-muted"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path
                  fillRule="evenodd"
                  d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z"
                  clipRule="evenodd"
                />
              </svg>
            </div>
          </div>
        </div>

        {/* Renglón 2: filtros */}
        <div className="flex flex-col sm:flex-row gap-4">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="block w-full sm:w-48 pl-3 pr-10 py-2 text-base border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm rounded-md"
          >
            <option value="all">Todos los estados</option>
            <option value="completada">Completadas</option>
            <option value="pendiente">Pendientes</option>
            <option value="cotizacion">Cotizaciones</option>
            <option value="cancelada">Canceladas</option>
          </select>

          {/* Filtro de sucursal solo para admin */}
          {isAdmin && (
            <select
              value={sucursalFilter}
              onChange={(e) => setSucursalFilter(e.target.value)}
              className="block w-full sm:w-48 pl-3 pr-10 py-2 text-base border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm rounded-md"
            >
              <option value="all">Todas las sucursales</option>
              {sucursales.map((sucursal) => (
                <option key={sucursal.id_sucursal} value={sucursal.id_sucursal}>
                  {sucursal.nombre}
                </option>
              ))}
            </select>
          )}

          {/* Presets de fecha */}
          <select
            value={filtroFechaVentaPreset}
            onChange={(e) => {
              const v = e.target.value;
              setFiltroFechaVentaPreset(v);

              const hoy = getFechaMexico();
              if (v === "") {
                setFiltroFechaVentaInicio("");
                setFiltroFechaVentaFin("");
                return;
              }
              if (v === "hoy") {
                setFiltroFechaVentaInicio(hoy);
                setFiltroFechaVentaFin(hoy);
                return;
              }
              if (v === "7") {
                setFiltroFechaVentaInicio(addDaysYmd(hoy, -6));
                setFiltroFechaVentaFin(hoy);
                return;
              }
              if (v === "30") {
                setFiltroFechaVentaInicio(addDaysYmd(hoy, -29));
                setFiltroFechaVentaFin(hoy);
                return;
              }
              // personalizado: no tocar inputs manuales
            }}
            className="block w-full sm:w-56 pl-3 pr-10 py-2 text-base border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm rounded-md"
          >
            <option value="">Fecha: sin filtro</option>
            <option value="hoy">Hoy</option>
            <option value="7">Últimos 7 días</option>
            <option value="30">Últimos 30 días</option>
            <option value="personalizado">Personalizado</option>
          </select>

          <input
            type="date"
            value={filtroFechaVentaInicio}
            onChange={(e) => {
              setFiltroFechaVentaPreset("personalizado");
              setFiltroFechaVentaInicio(e.target.value);
            }}
            className="block w-full sm:w-44 pl-3 pr-3 py-2 text-base border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm rounded-md"
            title="Fecha venta desde"
          />
          <input
            type="date"
            value={filtroFechaVentaFin}
            onChange={(e) => {
              setFiltroFechaVentaPreset("personalizado");
              setFiltroFechaVentaFin(e.target.value);
            }}
            className="block w-full sm:w-44 pl-3 pr-3 py-2 text-base border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm rounded-md"
            title="Fecha venta hasta"
          />

          <button
            type="button"
            onClick={() => {
              setFiltroFechaVentaPreset("");
              setFiltroFechaVentaInicio("");
              setFiltroFechaVentaFin("");
            }}
            className="inline-flex items-center justify-center px-3 py-2 border border-gray-300 dark:border-dark-border text-sm rounded-md text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover"
            title="Limpiar filtro de fecha"
          >
            Limpiar fecha
          </button>
        </div>
      </div>

      {/* Vista de tarjetas para móviles */}
      {renderMobileCards()}

      {/* Tabla de ventas */}
      <div className="hidden sm:block">
        <div className="overflow-x-auto">
          <div className="inline-block min-w-full align-middle">
            <div className="overflow-x-auto overflow-hidden shadow ring-1 ring-black ring-opacity-5 rounded-lg">
              <table className="w-full divide-y divide-gray-300 dark:divide-dark-border" style={{ tableLayout: 'auto' }}>
                <thead className="bg-gray-50 dark:bg-dark-surface">
                  <tr>
                    <th scope="col" className="w-24 min-w-[5rem] max-w-[8rem] py-2.5 sm:py-3.5 pl-3 sm:pl-4 pr-2 sm:pr-3 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text">
                      <button type="button" onClick={() => handleTableSort('ticket')} className="inline-flex items-center hover:text-primary-600 focus:outline-none">
                        Ticket <SortIcon column="ticket" />
                      </button>
                    </th>
                    <th scope="col" className="min-w-[8rem] max-w-[12rem] py-2.5 sm:py-3.5 pl-2 sm:pl-3 pr-2 sm:pr-3 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text">
                      <button type="button" onClick={() => handleTableSort('cliente')} className="inline-flex items-center hover:text-primary-600 focus:outline-none">
                        Cliente <SortIcon column="cliente" />
                      </button>
                    </th>
                    <th scope="col" className="min-w-[8rem] max-w-[14rem] px-2 sm:px-3 py-2.5 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text">
                      <button type="button" onClick={() => handleTableSort('productos')} className="inline-flex items-center hover:text-primary-600 focus:outline-none truncate max-w-full">
                        Productos <SortIcon column="productos" />
                      </button>
                    </th>
                    <th scope="col" className="w-16 min-w-[3rem] px-2 sm:px-3 py-2.5 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text hidden md:table-cell">
                      <button type="button" onClick={() => handleTableSort('cantidad')} className="inline-flex items-center hover:text-primary-600 focus:outline-none">
                        Cant. <SortIcon column="cantidad" />
                      </button>
                    </th>
                    <th scope="col" className="w-20 min-w-[4rem] max-w-[5rem] px-2 sm:px-3 py-2.5 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text">
                      <button type="button" onClick={() => handleTableSort('total')} className="inline-flex items-center hover:text-primary-600 focus:outline-none">
                        Total <SortIcon column="total" />
                      </button>
                    </th>
                    <th scope="col" className="w-24 min-w-[5rem] max-w-[6rem] px-2 sm:px-3 py-2.5 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text hidden lg:table-cell">
                      <button type="button" onClick={() => handleTableSort('fecha')} className="inline-flex items-center hover:text-primary-600 focus:outline-none">
                        Fecha <SortIcon column="fecha" />
                      </button>
                    </th>
                    <th scope="col" className="min-w-[5rem] max-w-[8rem] px-2 sm:px-3 py-2.5 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text hidden md:table-cell">
                      <button type="button" onClick={() => handleTableSort('sucursal')} className="inline-flex items-center hover:text-primary-600 focus:outline-none truncate">
                        Sucursal <SortIcon column="sucursal" />
                      </button>
                    </th>
                    <th scope="col" className="min-w-[5rem] max-w-[8rem] px-2 sm:px-3 py-2.5 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text hidden lg:table-cell">
                      <button type="button" onClick={() => handleTableSort('metodoPago')} className="inline-flex items-center hover:text-primary-600 focus:outline-none truncate">
                        Pago <SortIcon column="metodoPago" />
                      </button>
                    </th>
                    <th scope="col" className="w-24 min-w-[5rem] max-w-[6rem] px-2 sm:px-3 py-2.5 sm:py-3.5 text-left text-xs sm:text-sm font-semibold text-gray-900 dark:text-dark-text">
                      <button type="button" onClick={() => handleTableSort('estado')} className="inline-flex items-center hover:text-primary-600 focus:outline-none">
                        Estado <SortIcon column="estado" />
                      </button>
                    </th>
                    {isAdmin && (
                      <th scope="col" className="relative w-32 min-w-[8rem] py-2.5 sm:py-3.5 pl-2 sm:pl-3 pr-3 sm:pr-4">
                        <span className="sr-only">Acciones</span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-gray-300 dark:divide-dark-border bg-white dark:bg-dark-elevated">
                  {sortedTableList.map((sale) => (
                    <tr key={sale.id_venta} className="hover:bg-blue-50 dark:hover:bg-dark-hover transition-colors duration-150">
                      <td className="py-3 sm:py-4 pl-3 sm:pl-4 pr-2 sm:pr-3 text-xs sm:text-sm font-medium text-gray-900 dark:text-dark-text w-24 min-w-[5rem] max-w-[8rem]">
                        <span className="text-xs text-green-600 font-mono truncate block" title={sale.cfdi_folio_serie || `#${sale.folio ?? sale.id_venta}`}>
                          #{sale.cfdi_folio_serie || sale.folio || sale.id_venta}
                        </span>
                      </td>
                      <td className="py-3 sm:py-4 pl-2 sm:pl-3 pr-2 sm:pr-3 text-xs sm:text-sm font-medium text-gray-900 dark:text-dark-text min-w-[8rem] max-w-[12rem]">
                        <div className="truncate" title={getClientName(sale)}>{getClientName(sale)}</div>
                        {(() => {
                          const obs = sale.observaciones || '';
                          let limpias = obs;
                          const cascoMatch = obs.match(/CODE: Venta de casco\. ID:\s*\d+\s*\|\s*Cantidad:\s*\d+\s*\|\s*Producto:\s*.+?(?:\s*\|\s*(.+))?$/);
                          const grupoMatch = obs.match(/CODE: Venta de grupo\. ID:\s*\d+\s*\|\s*Cantidad:\s*\d+\s*\|\s*Producto:\s*[^|]+?(?:\s*\|\s*([\s\S]*))?$/);
                          if (cascoMatch) limpias = cascoMatch[1]?.trim() || '';
                          else if (grupoMatch) limpias = grupoMatch[1]?.trim() || '';
                          else if (obs.startsWith('CODE:')) limpias = '';
                          return limpias ? (
                            <p className="text-[10px] text-blue-500 mt-0.5 truncate max-w-full" title={limpias}>{limpias}</p>
                          ) : null;
                        })()}
                      </td>
                      <td className="px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted min-w-[8rem] max-w-[14rem]">
                        <div className="truncate max-w-full" title={getProductsList(sale)}>
                          {getProductsList(sale)}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted hidden md:table-cell w-16">
                        {getTotalQuantity(sale)}
                      </td>
                      <td className="px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm font-medium text-gray-900 dark:text-dark-text min-w-[4rem] max-w-[5rem] truncate">
                        <div className="flex flex-col space-y-1 min-w-0">
                          <span className="font-bold text-primary-600 text-xs sm:text-sm truncate">
                            ${formatTotal(sale.total)}
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {sale.aplica_garantia && sale.porcentaje_garantia && sale.porcentaje_garantia > 0 && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-100 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300" title={`Garantía: ${sale.tipo_garantia || 'N/A'} - ${sale.porcentaje_garantia}%`}>
                                Garantía {sale.porcentaje_garantia}%
                              </span>
                            )}
                            {sale.cliente_frecuente && sale.descuento && sale.descuento > 0 && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300" title={`Descuento cliente: ${sale.descuento}%`}>
                                ⭐ Cliente {sale.descuento}%
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted hidden lg:table-cell max-w-[6rem] truncate" title={formatDate(sale.fecha)}>
                        {formatDate(sale.fecha)}
                      </td>
                      <td className="whitespace-nowrap px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted hidden md:table-cell max-w-[8rem] truncate" title={sale.sucursal?.nombre || "No especificada"}>
                        {sale.sucursal?.nombre || "No especificada"}
                      </td>
                      <td className="whitespace-nowrap px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted hidden lg:table-cell max-w-[8rem] truncate" title={sale.tipoPago?.tipo || "No especificado"}>
                        {sale.tipoPago?.tipo || "No especificado"}
                      </td>
                      <td className="whitespace-nowrap px-2 sm:px-3 py-3 sm:py-4 text-xs sm:text-sm text-gray-500 dark:text-dark-muted max-w-[6rem]">
                        <span
                          className={`inline-flex items-center px-2 sm:px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(
                            getSaleStatus(sale)
                          )}`}
                        >
                          {getSaleStatus(sale) === "completada"
                            ? "Completada"
                            : getSaleStatus(sale) === "pendiente"
                            ? "Pendiente"
                            : getSaleStatus(sale) === "cotizacion"
                            ? "Cotización"
                            : "Cancelada"}
                        </span>
                      </td>
                      <td className="relative whitespace-nowrap py-3 sm:py-4 pl-2 sm:pl-3 pr-3 sm:pr-4 text-right text-xs sm:text-sm font-medium">
                        <div className="flex justify-end gap-1 sm:gap-2 flex-wrap items-center">
                          {/* Acciones primarias */}
                          <button
                            onClick={() => handleFacturarVenta(sale)}
                            disabled={!canGenerateFactura(sale)}
                            className={`inline-flex items-center px-2 sm:px-3 py-1 sm:py-1.5 border border-green-300 dark:border-green-700 text-xs font-medium rounded-md ${
                              canGenerateFactura(sale)
                                ? 'text-green-700 dark:text-green-400 bg-white dark:bg-dark-elevated hover:bg-green-50 dark:hover:bg-green-900/20 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500'
                                : 'text-green-300 dark:text-green-700 bg-gray-50 dark:bg-dark-surface cursor-not-allowed'
                            }`}
                            title="Generar factura"
                          >
                            <svg
                              className="w-3 h-3 sm:w-4 sm:h-4 sm:mr-1"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5-4h4m-4 0a1 1 0 00-1 1v2h6V4a1 1 0 00-1-1m-4 0h4"
                              />
                            </svg>
                            <span className="hidden sm:inline">Facturar</span>
                          </button>

                          <button
                            onClick={() => generateTicketFromSale(sale)}
                            className="inline-flex items-center px-2 sm:px-3 py-1 sm:py-1.5 border border-blue-300 dark:border-blue-700 text-xs font-medium rounded-md text-blue-700 dark:text-blue-400 bg-white dark:bg-dark-elevated hover:bg-blue-50 dark:hover:bg-blue-900/20 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                            title="Imprimir Ticket"
                          >
                            <svg
                              className="w-3 h-3 sm:w-4 sm:h-4 sm:mr-1"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"
                              />
                            </svg>
                            <span className="hidden sm:inline">Ticket</span>
                          </button>

                          {/* Acciones secundarias */}
                          <select
                            defaultValue=""
                            onChange={(e) => {
                              const value = e.currentTarget.value;
                              e.currentTarget.value = "";
                              if (!value) return;
                              if (value === "editar") handleEdit(sale);
                              if (value === "cancelar") abrirModalCancelacion(sale);
                              if (value === "eliminar") handleDelete(sale);
                              if (value === "postglobal") handleFacturarPostGlobal(sale);
                            }}
                            className="px-2 sm:px-3 py-1 sm:py-1.5 text-xs font-medium rounded-md border border-gray-300 dark:border-dark-border bg-white dark:bg-dark-elevated text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover"
                            title="Más acciones"
                          >
                            <option value="">Más…</option>
                            <option value="editar">Editar</option>
                            {canGenerateFacturaPostGlobal(sale) && (
                              <option value="postglobal">Factura post-global</option>
                            )}
                            {isAdmin &&
                              sale.estado !== "cancelada" &&
                              !(sale.cfdi_status === "timbrado" && sale.cfdi_uuid) && (
                              <option value="cancelar">Cancelar</option>
                            )}
                            {isAdmin && <option value="eliminar">Eliminar</option>}
                          </select>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Modal de navegación de productos */}
      {showProductModal && <ProductNavigationModal />}
      {showReportsModal && <ReportsModal />}
      {showCotizacionesModal && <ModalCotizaciones />}

      {/* Modal del visor de PDF para imprimir reporte */}
      <ReportPdfViewerModal />

      {/* Modal de facturación masiva */}
      {/* Modal de verificación de clientes Factura.com */}
      {showClienteFacturaModal && ventaParaFacturar && (
        <div className="fixed z-50 inset-0 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div
              className="fixed inset-0 transition-opacity"
              aria-hidden="true"
              onClick={() => setShowClienteFacturaModal(false)}
            >
              <div className="absolute inset-0 bg-gray-500 opacity-75 dark:bg-black dark:opacity-60"></div>
            </div>

            <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-4xl sm:w-full">
              <div className="bg-white dark:bg-dark-elevated px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                <div className="sm:flex sm:items-start">
                  <div className="mx-auto flex-shrink-0 flex items-center justify-center h-12 w-12 rounded-full bg-blue-100 dark:bg-blue-900/30 sm:mx-0 sm:h-10 sm:w-10">
                    <svg
                      className="h-6 w-6 text-blue-600"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                      />
                    </svg>
                  </div>
                  <div className="mt-3 text-center sm:mt-0 sm:ml-4 sm:text-left w-full">
                    <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-dark-text">
                      {modoFacturacion === 'postGlobal'
                        ? 'Factura post-global (Nota de crédito + Factura nueva)'
                        : 'Verificar Cliente en Factura.com'}
                    </h3>
                    <div className="mt-4">
                      {/* Información de la venta */}
                      <div className="bg-gray-50 dark:bg-dark-surface border border-gray-200 dark:border-dark-border rounded-md p-4 mb-4">
                        <h4 className="text-sm font-semibold text-gray-900 dark:text-dark-text mb-2">Venta a Facturar</h4>
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <div>
                            <span className="text-gray-600 dark:text-dark-muted">Folio:</span>{" "}
                            <span className="font-medium">{ventaParaFacturar.folio}</span>
                          </div>
                          <div>
                            <span className="text-gray-600 dark:text-dark-muted">Total:</span>{" "}
                            <span className="font-medium">${ventaParaFacturar.total}</span>
                          </div>
                          <div className="col-span-2">
                            <span className="text-gray-600 dark:text-dark-muted">Cliente:</span>{" "}
                            <span className="font-medium">
                              {typeof ventaParaFacturar.cliente === 'object' 
                                ? `${ventaParaFacturar.cliente.nombre} ${ventaParaFacturar.cliente.apellidos}`
                                : ventaParaFacturar.cliente}
                            </span>
                          </div>
                          <div className="col-span-2">
                            <span className="text-gray-600 dark:text-dark-muted">RFC:</span>{" "}
                            <span className="font-medium">
                              {typeof ventaParaFacturar.cliente === 'object'
                                ? ventaParaFacturar.cliente.rfc
                                : 'N/A'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Información / búsqueda de RFC */}
                      <div className="mb-4">
                        <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                          RFC del Cliente
                        </label>

                        {modoFacturacion === 'postGlobal' ? (
                          <>
                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                value={filtroRFC}
                                onChange={(e) => setFiltroRFC(e.target.value.toUpperCase())}
                                placeholder="Escribe RFC (ej. ABCD010101ABC)"
                                className="w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text dark:placeholder-dark-muted rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 text-sm"
                              />
                              <button
                                type="button"
                                onClick={() => cargarClientesFactura(filtroRFC)}
                                disabled={!filtroRFC || filtroRFC.trim().length < 12}
                                className="inline-flex items-center justify-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed"
                              >
                                Buscar
                              </button>
                            </div>
                            <p className="mt-1 text-xs text-gray-500 dark:text-dark-muted">
                              Este flujo generará: <strong>Nota de Crédito (Egreso)</strong> contra la factura global y una <strong>Factura nueva</strong> al RFC seleccionado.
                            </p>
                          </>
                        ) : (
                          <>
                            <div className="bg-gray-50 dark:bg-dark-surface border border-gray-200 dark:border-dark-border rounded-md px-3 py-2 text-sm text-gray-700 dark:text-dark-subtle">
                              {typeof ventaParaFacturar.cliente === 'object'
                                ? ventaParaFacturar.cliente.rfc
                                : 'N/A'}
                            </div>
                            <p className="mt-1 text-xs text-gray-500 dark:text-dark-muted">
                              Buscando cliente con este RFC en Factura.com...
                            </p>
                          </>
                        )}
                      </div>

                      {/* Lista de clientes */}
                      <div className="border border-gray-200 dark:border-dark-border rounded-md max-h-96 overflow-y-auto">
                        {loadingClientesFactura ? (
                          <div className="p-8 text-center">
                            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                            <p className="mt-2 text-sm text-gray-600 dark:text-dark-muted">Cargando clientes...</p>
                          </div>
                        ) : clientesFactura.length === 0 ? (
                          <div className="p-8 text-center">
                            <div className="mb-4">
                              <svg className="mx-auto h-12 w-12 text-gray-400 dark:text-dark-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                              </svg>
                            </div>
                            <p className="text-sm font-medium text-gray-900 dark:text-dark-text mb-2">
                              Cliente no encontrado en Factura.com
                            </p>
                            <p className="text-sm text-gray-600 dark:text-dark-muted mb-6">
                              {modoFacturacion === 'postGlobal' ? (
                                <>
                                  No se encontró el cliente con RFC{' '}
                                  <span className="font-medium">{(filtroRFC || '').toUpperCase() || 'N/A'}</span> en Factura.com.
                                </>
                              ) : (
                                <>
                                  El cliente con RFC{' '}
                                  <span className="font-medium">
                                    {typeof ventaParaFacturar.cliente === 'object' ? ventaParaFacturar.cliente.rfc : 'N/A'}
                                  </span>{' '}
                                  no está registrado en Factura.com.
                                </>
                              )}
                            </p>
                            <div className="flex flex-col sm:flex-row gap-3 justify-center">
                              <button
                                type="button"
                                onClick={sincronizarCliente}
                                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
                              >
                                <svg className="mr-2 h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                                </svg>
                                Sincronizar Cliente
                              </button>
                              <button
                                type="button"
                                onClick={crearClienteFactura}
                                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                              >
                                <svg className="mr-2 h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                </svg>
                                Dar de Alta en Factura.com
                              </button>
                            </div>
                            <p className="mt-4 text-xs text-gray-500 dark:text-dark-muted">
                              <strong>Sincronizar:</strong> Busca el cliente en Factura.com y actualiza la información si existe.<br />
                              <strong>Dar de Alta:</strong> Crea un nuevo cliente en Factura.com con los datos de la venta.
                            </p>
                          </div>
                        ) : (
                          <div className="divide-y divide-gray-200 dark:divide-dark-border">
                            {clientesFactura.map((cliente: any, index: number) => {
                              const rfc = cliente.RFC || cliente.rfc || 'N/A';
                              const nombre = cliente.RazonSocial || cliente.razons || cliente.nombre || 'Sin nombre';
                              const uid = cliente.UID || cliente.uid || 'N/A';
                              const clienteVentaRFC = typeof ventaParaFacturar.cliente === 'object' 
                                ? ventaParaFacturar.cliente.rfc 
                                : null;
                              const esClienteVenta = clienteVentaRFC 
                                ? clienteVentaRFC.toUpperCase() === rfc.toUpperCase()
                                : false;
                              const estaSeleccionado = clienteSeleccionado && 
                                (clienteSeleccionado.UID === uid || clienteSeleccionado.uid === uid);

                              return (
                                <div
                                  key={index}
                                  onClick={() => {
                                    setClienteSeleccionado(cliente);
                                    // Si el cliente en Factura.com tiene UsoCFDI, tomarlo como sugerencia
                                    const uso = (cliente?.UsoCFDI || cliente?.usoCFDI || '').toString().trim();
                                    if (uso) setUsoCfdiSeleccionado(uso);
                                  }}
                                  className={`p-4 cursor-pointer transition-colors ${
                                    estaSeleccionado
                                      ? 'bg-blue-100 dark:bg-blue-900/30 border-l-4 border-blue-600'
                                      : esClienteVenta
                                        ? 'bg-blue-50 dark:bg-blue-900/20 border-l-4 border-blue-500 hover:bg-blue-100 dark:hover:bg-blue-900/30'
                                        : 'hover:bg-gray-50 dark:hover:bg-dark-hover'
                                  }`}
                                >
                                  <div className="flex items-center justify-between">
                                    <div className="flex-1">
                                      <div className="flex items-center gap-2">
                                        <p className="text-sm font-medium text-gray-900 dark:text-dark-text">{nombre}</p>
                                        {estaSeleccionado && (
                                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-600 text-white">
                                            Seleccionado
                                          </span>
                                        )}
                                        {!estaSeleccionado && esClienteVenta && (
                                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                                            Cliente de la venta
                                          </span>
                                        )}
                                      </div>
                                      <div className="mt-1 grid grid-cols-2 gap-2 text-xs text-gray-600 dark:text-dark-muted">
                                        <div>
                                          <span className="font-medium">RFC:</span> {rfc}
                                        </div>
                                        <div>
                                          <span className="font-medium">UID:</span> {uid}
                                        </div>
                                      </div>
                                    </div>
                                    {estaSeleccionado && (
                                      <div className="ml-4">
                                        <svg className="h-5 w-5 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                                          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                                        </svg>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Selector de Uso CFDI (solo cuando sí existe cliente en Factura.com) */}
                      {clientesFactura.length > 0 && (
                        <div className="mt-4">
                          <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                            Uso CFDI para esta factura
                          </label>
                          <select
                            value={usoCfdiSeleccionado}
                            onChange={(e) => setUsoCfdiSeleccionado(e.target.value)}
                            disabled={
                              modoFacturacion !== 'postGlobal' &&
                              typeof ventaParaFacturar.cliente === 'object' &&
                              ventaParaFacturar.cliente?.rfc?.toUpperCase() === 'XAXX010101000'
                            }
                            className="w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 text-sm disabled:bg-gray-100 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                          >
                            {USOS_CFDI_FACTURA.map((u) => (
                              <option key={u.value} value={u.value}>
                                {u.label}
                              </option>
                            ))}
                          </select>
                          {typeof ventaParaFacturar.cliente === 'object' &&
                            ventaParaFacturar.cliente?.rfc?.toUpperCase() === 'XAXX010101000' && (
                              <p className="mt-1 text-xs text-gray-500 dark:text-dark-muted">
                                Para RFC genérico (público en general) el SAT requiere Uso CFDI <strong>S01</strong>.
                              </p>
                            )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
              <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
                <button
                  type="button"
                  onClick={procederConFacturacion}
                  className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 text-base font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 sm:ml-3 sm:w-auto sm:text-sm"
                >
                  {modoFacturacion === 'postGlobal'
                    ? 'Generar NC + Factura'
                    : (clienteSeleccionado ? 'Facturar' : 'Continuar con Facturación')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowClienteFacturaModal(false);
                    setVentaParaFacturar(null);
                    setClientesFactura([]);
                    setFiltroRFC("");
                    setClienteSeleccionado(null);
                    setUsoCfdiSeleccionado('G03');
                  }}
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 dark:border-dark-border shadow-sm px-4 py-2 bg-white dark:bg-dark-elevated text-base font-medium text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de advertencia de ventanas emergentes */}
      {showPopupWarning && (
        <div className="fixed z-40 inset-0 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div
              className="fixed inset-0 transition-opacity"
              aria-hidden="true"
            >
              <div className="absolute inset-0 bg-gray-500 opacity-75 dark:bg-black dark:opacity-60"></div>
            </div>

            <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-2xl sm:w-full">
              <div className="bg-white dark:bg-dark-elevated px-6 pt-6 pb-4">
                <div className="flex items-center mb-4">
                  <div className="mx-auto flex-shrink-0 flex items-center justify-center h-12 w-12 rounded-full bg-yellow-100 dark:bg-yellow-900/30">
                    <svg
                      className="h-6 w-6 text-yellow-600"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.082 16.5c-.77.833.192 2.5 1.732 2.5z"
                      />
                    </svg>
                  </div>
                  <div className="ml-4">
                    <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-dark-text">
                      Ventanas Emergentes Bloqueadas
                    </h3>
                  </div>
                </div>

                <div className="mb-6">
                  <p className="text-sm text-gray-600 dark:text-dark-muted mb-4">
                    Tu navegador ha bloqueado la ventana emergente para mostrar
                    la cotización. Tienes las siguientes opciones:
                  </p>

                  <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-700 rounded-lg p-4 mb-4">
                    <h4 className="font-medium text-blue-900 dark:text-blue-300 mb-2">
                      Opción Recomendada:
                    </h4>
                    <p className="text-sm text-blue-800 dark:text-blue-300 mb-3">
                      Habilita las ventanas emergentes para este sitio en tu
                      navegador y haz clic en "Reintentar".
                    </p>
                    <div className="text-xs text-blue-700 dark:text-blue-400">
                      <p>
                        <strong>Chrome/Edge:</strong> Haz clic en el ícono de
                        bloqueo en la barra de direcciones
                      </p>
                      <p>
                        <strong>Firefox:</strong> Haz clic en "Opciones" en la
                        notificación amarilla
                      </p>
                      <p>
                        <strong>Safari:</strong> Ve a Preferencias → Sitios web
                        → Ventanas emergentes
                      </p>
                    </div>
                  </div>

                  <div className="bg-gray-50 dark:bg-dark-surface border border-gray-200 dark:border-dark-border rounded-lg p-4">
                    <h4 className="font-medium text-gray-900 dark:text-dark-text mb-2">
                      Alternativa:
                    </h4>
                    <p className="text-sm text-gray-600 dark:text-dark-muted">
                      Descarga la cotización como archivo HTML para abrirla en
                      otra pestaña.
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-gray-50 dark:bg-dark-surface px-6 py-4 sm:flex sm:flex-row-reverse">
                <button
                  onClick={abrirCotizacionEnNuevaPestana}
                  className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-blue-600 text-base font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 sm:ml-3 sm:w-auto sm:text-sm"
                >
                  Reintentar (con popups habilitados)
                </button>

                <button
                  onClick={descargarCotizacionHTML}
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-green-300 dark:border-green-700 shadow-sm px-4 py-2 bg-white dark:bg-dark-elevated text-base font-medium text-green-700 dark:text-green-300 hover:bg-green-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                >
                  Descargar HTML
                </button>

                <button
                  onClick={() => {
                    setShowPopupWarning(false);
                    setCotizacionHtmlContent("");
                  }}
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 dark:border-dark-border shadow-sm px-4 py-2 bg-white dark:bg-dark-elevated text-base font-medium text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 sm:mt-0 sm:w-auto sm:text-sm"
                >
                  Cancelar y Regresar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {showPagoModal && (
        <div className="fixed z-[60] inset-0 overflow-y-auto">
          <div className="flex items-start justify-center min-h-screen pt-10 px-4 pb-20 text-center sm:block sm:p-0">
            <div
              className="fixed inset-0 transition-opacity"
              aria-hidden="true"
            >
              <div className="absolute inset-0 bg-gray-500 opacity-75 dark:bg-black dark:opacity-60"></div>
            </div>

            <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>
            <div className="inline-block align-middle bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:max-w-5xl sm:w-full max-h-[85vh] overflow-y-auto">
              <div className="bg-white dark:bg-dark-elevated px-4 sm:px-6 pt-4 sm:pt-6 pb-3 sm:pb-4">
                <div className="flex justify-between items-center mb-4 sm:mb-6">
                  <h3 className="text-base sm:text-lg leading-6 font-medium text-gray-900 dark:text-dark-text">
                    Configurar Métodos de Pago
                  </h3>
                  <button
                    onClick={() => setShowPagoModal(false)}
                    className="text-gray-400 dark:text-dark-muted hover:text-gray-500 dark:hover:text-dark-subtle"
                  >
                    <svg
                      className="h-5 w-5 sm:h-6 sm:w-6"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M6 18L18 6M6 6l12 12"
                      />
                    </svg>
                  </button>
                </div>

                {/* Resumen de totales */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mb-4 sm:mb-6 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20 p-3 sm:p-4 rounded-lg border border-blue-200 dark:border-blue-700">
                  <div className="text-center">
                    <div className="text-xs sm:text-sm text-gray-600 dark:text-dark-muted font-medium">
                      Total Venta {aplicarTotalManual && "(manual)"}
                    </div>
                    <div className="text-base sm:text-xl font-bold text-gray-900 dark:text-dark-text">
                      ${totalConDescuento.toFixed(2)}
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="text-xs sm:text-sm text-gray-600 dark:text-dark-muted font-medium">
                      Total Pagado
                    </div>
                    <div
                      className={`text-base sm:text-xl font-bold ${
                        pagoMultiple.total_pagado >= totalConDescuento
                          ? "text-green-600"
                          : "text-red-600"
                      }`}
                    >
                      ${pagoMultiple.total_pagado.toFixed(2)}
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="text-xs sm:text-sm text-gray-600 dark:text-dark-muted font-medium">
                      Faltante
                    </div>
                    <div
                      className={`text-base sm:text-xl font-bold ${
                        pagoMultiple.faltante > 0
                          ? "text-red-600"
                          : "text-green-600"
                      }`}
                    >
                      ${pagoMultiple.faltante.toFixed(2)}
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="text-xs sm:text-sm text-gray-600 dark:text-dark-muted font-medium">
                      Cambio
                    </div>
                    <div
                      className={`text-base sm:text-xl font-bold ${
                        pagoMultiple.cambio > 0
                          ? "text-green-600"
                          : "text-gray-400"
                      }`}
                    >
                      ${pagoMultiple.cambio.toFixed(2)}
                    </div>
                  </div>
                </div>

                {/* Botones de pago rápido */}

                {/* Formulario para agregar método de pago */}
                <div className="bg-blue-50 dark:bg-blue-900/20 p-3 sm:p-4 rounded-lg mb-4 sm:mb-6 border border-blue-200 dark:border-blue-700">
                  <h4 className="text-sm sm:text-md font-medium text-gray-900 dark:text-dark-text mb-3 sm:mb-4">
                    Agregar Método de Pago
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 sm:gap-4">
                    <div className="sm:col-span-2 lg:col-span-2">
                      <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        Método de Pago *
                      </label>
                      <select
                        value={metodoPagoTemporal.id_tipo_pago}
                        onChange={(e) =>
                          setMetodoPagoTemporal((prev) => ({
                            ...prev,
                            id_tipo_pago: Number(e.target.value),
                          }))
                        }
                        className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-xs sm:text-sm"
                      >
                        {tiposPago.map((tipo) => (
                          <option
                            key={tipo.id_tipo_pago}
                            value={tipo.id_tipo_pago}
                          >
                            {tipo.tipo}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="lg:col-span-1">
                      <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        Monto *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={metodoPagoTemporal.monto}
                        onChange={(e) =>
                          setMetodoPagoTemporal((prev) => ({
                            ...prev,
                            monto: parseFloat(e.target.value) || 0,
                          }))
                        }
                        className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text dark:placeholder-dark-muted rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-xs sm:text-sm"
                        placeholder="0.00"
                      />
                    </div>

                    <div className="lg:col-span-1">
                      <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        Referencia
                      </label>
                      <input
                        type="text"
                        value={metodoPagoTemporal.referencia}
                        onChange={(e) =>
                          setMetodoPagoTemporal((prev) => ({
                            ...prev,
                            referencia: e.target.value,
                          }))
                        }
                        placeholder="# Transacción"
                        className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text dark:placeholder-dark-muted rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-xs sm:text-sm"
                      />
                    </div>

                    <div className="lg:col-span-1">
                      <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        Notas
                      </label>
                      <input
                        type="text"
                        value={metodoPagoTemporal.notas}
                        onChange={(e) =>
                          setMetodoPagoTemporal((prev) => ({
                            ...prev,
                            notas: e.target.value,
                          }))
                        }
                        placeholder="Observaciones"
                        className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text dark:placeholder-dark-muted rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-xs sm:text-sm"
                      />
                    </div>

                    <div className="lg:col-span-1 flex items-end">
                      <button
                        onClick={agregarMetodoPago}
                        disabled={metodoPagoTemporal.monto <= 0}
                        className="w-full inline-flex justify-center items-center px-3 sm:px-4 py-2 border border-transparent text-xs sm:text-sm font-medium rounded-md text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <svg
                          className="w-4 h-4 sm:mr-2"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 4v16m8-8H4"
                          />
                        </svg>
                        <span className="hidden sm:inline">Agregar</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Lista de métodos de pago agregados */}
                {pagoMultiple.metodos_pago.length > 0 && (
                  <div className="mb-4 sm:mb-6">
                    <h4 className="text-sm sm:text-md font-medium text-gray-900 dark:text-dark-text mb-3 sm:mb-4">
                      Métodos de Pago Configurados
                    </h4>
                    <div className="border border-gray-200 dark:border-dark-border rounded-lg overflow-x-auto">
                      <table className="min-w-full divide-y divide-gray-200 dark:divide-dark-border">
                        <thead className="bg-gray-50 dark:bg-dark-surface">
                          <tr>
                            <th className="px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                              Método
                            </th>
                            <th className="px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                              Monto
                            </th>
                            <th className="px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider hidden sm:table-cell">
                              Referencia
                            </th>
                            <th className="px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider hidden md:table-cell">
                              Notas
                            </th>
                            <th className="px-3 sm:px-6 py-2 sm:py-3 text-right text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                              Acción
                            </th>
                          </tr>
                        </thead>
                        <tbody className="bg-white dark:bg-dark-elevated divide-y divide-gray-200 dark:divide-dark-border">
                          {pagoMultiple.metodos_pago.map((metodo, index) => (
                            <tr
                              key={metodo.id}
                              className={
                                index % 2 === 0 ? "bg-white dark:bg-dark-elevated" : "bg-gray-50 dark:bg-dark-surface"
                              }
                            >
                              <td className="px-3 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-xs sm:text-sm font-medium text-gray-900 dark:text-dark-text">
                                <span className="inline-flex items-center px-2 sm:px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300">
                                  {metodo.tipo_pago}
                                </span>
                              </td>
                              <td className="px-3 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 dark:text-dark-text font-bold text-green-600 dark:text-green-400">
                                ${metodo.monto.toFixed(2)}
                              </td>
                              <td className="px-3 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-500 dark:text-dark-muted hidden sm:table-cell">
                                {metodo.referencia || "-"}
                              </td>
                              <td className="px-3 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-500 dark:text-dark-muted hidden md:table-cell">
                                {metodo.notas || "-"}
                              </td>
                              <td className="px-3 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-right text-xs sm:text-sm font-medium">
                                <button
                                  onClick={() => eliminarMetodoPago(metodo.id)}
                                  className="text-red-600 hover:text-red-900 p-1 rounded-md hover:bg-red-50"
                                  title="Eliminar método de pago"
                                >
                                  <svg
                                    className="w-4 h-4 sm:w-5 sm:h-5"
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth={2}
                                      d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                    />
                                  </svg>
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Alertas de estado */}
                {pagoMultiple.faltante > 0 &&
                  pagoMultiple.metodos_pago.length > 0 && (
                    <div className="mb-4 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 rounded-md">
                      <div className="flex">
                        <div className="flex-shrink-0">
                          <svg
                            className="h-5 w-5 text-red-400 dark:text-red-400"
                            viewBox="0 0 20 20"
                            fill="currentColor"
                          >
                            <path
                              fillRule="evenodd"
                              d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                              clipRule="evenodd"
                            />
                          </svg>
                        </div>
                        <div className="ml-3">
                          <h3 className="text-sm font-medium text-red-800 dark:text-red-300">
                            Pago Incompleto
                          </h3>
                          <div className="mt-2 text-sm text-red-700 dark:text-red-400">
                            <p>
                              Aún faltan{" "}
                              <strong>
                                ${pagoMultiple.faltante.toFixed(2)}
                              </strong>{" "}
                              por pagar para completar la venta.
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                {pagoMultiple.cambio > 0 && (
                  <div className="mb-4 p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-700 rounded-md">
                    <div className="flex">
                      <div className="flex-shrink-0">
                        <svg
                          className="h-5 w-5 text-green-400"
                          viewBox="0 0 20 20"
                          fill="currentColor"
                        >
                          <path
                            fillRule="evenodd"
                            d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </div>
                      <div className="ml-3">
                        <h3 className="text-sm font-medium text-green-800 dark:text-green-300">
                          Cambio a Entregar
                        </h3>
                        <div className="mt-2 text-sm text-green-700 dark:text-green-400">
                          <p>
                            Se debe entregar{" "}
                            <strong>${pagoMultiple.cambio.toFixed(2)}</strong>{" "}
                            de cambio al cliente.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Botones de acción */}
                <div className="flex flex-col sm:flex-row justify-end gap-2 sm:gap-3">
                  <button
                    onClick={() => setShowPagoModal(false)}
                    className="w-full sm:w-auto px-3 sm:px-4 py-2 border border-gray-300 dark:border-dark-border rounded-md shadow-sm text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                  >
                    Cerrar
                  </button>

                  {pagoMultiple.metodos_pago.length > 0 && (
                    <button
                      onClick={resetearPagosMultiples}
                      className="w-full sm:w-auto px-3 sm:px-4 py-2 border border-red-300 dark:border-red-700 rounded-md shadow-sm text-xs sm:text-sm font-medium text-red-700 dark:text-red-300 bg-white dark:bg-dark-elevated hover:bg-red-50 dark:hover:bg-red-900/20 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                    >
                      Limpiar Todo
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Modal de creación de cliente */}
      {showClienteModal && (
        <div className="fixed z-[60] inset-0 overflow-y-auto">
          <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div
              className="fixed inset-0 transition-opacity"
              aria-hidden="true"
            >
              <div className="absolute inset-0 bg-gray-500 opacity-75 dark:bg-black dark:opacity-60"></div>
            </div>

            <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-3xl sm:w-full">
              <div className="bg-white dark:bg-dark-elevated px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-dark-text mb-4">
                  Nuevo Cliente
                </h3>

                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                      Nombre *
                    </label>
                    <input
                      type="text"
                      name="nombre"
                      value={clienteForm.nombre}
                      onChange={handleClienteFormChange}
                      className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                    />
                    {clienteFormErrors.nombre && (
                      <p className="mt-1 text-sm text-red-600">
                        {clienteFormErrors.nombre}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                      Apellidos *
                    </label>
                    <input
                      type="text"
                      name="apellidos"
                      value={clienteForm.apellidos}
                      onChange={handleClienteFormChange}
                      className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                    />
                    {clienteFormErrors.apellidos && (
                      <p className="mt-1 text-sm text-red-600">
                        {clienteFormErrors.apellidos}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                      Email *
                    </label>
                    <input
                      type="email"
                      name="email"
                      value={clienteForm.email}
                      onChange={handleClienteFormChange}
                      className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                    />
                    {clienteFormErrors.email && (
                      <p className="mt-1 text-sm text-red-600">
                        {clienteFormErrors.email}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                      Teléfono
                    </label>
                    <input
                      type="tel"
                      name="telefono"
                      value={clienteForm.telefono || ""}
                      onChange={handleClienteFormChange}
                      className={`block w-full border ${
                        clienteFormErrors.telefono
                          ? "border-red-300 focus:ring-red-500 focus:border-red-500"
                          : "border-gray-300 dark:border-dark-border focus:ring-primary-500 focus:border-primary-500"
                      } dark:bg-dark-input dark:text-dark-text dark:placeholder-dark-muted rounded-md shadow-sm py-2 px-3 sm:text-sm`}
                      placeholder="10 dígitos requeridos"
                    />
                    <p className="mt-1 text-xs text-gray-500 dark:text-dark-muted">
                      El número debe tener al menos 10 dígitos.
                    </p>
                    {clienteFormErrors.telefono && (
                      <p className="mt-1 text-sm text-red-600">
                        {clienteFormErrors.telefono}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                      Delegación/Municipio
                    </label>
                    <input
                      type="text"
                      name="delegacion"
                      value={clienteForm.delegacion || ""}
                      onChange={handleClienteFormChange}
                      className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text dark:placeholder-dark-muted rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                      placeholder="Opcional"
                    />
                  </div>
                </div>
              </div>

<button
  type="button"
  onClick={() => {
    // Validación del formulario
    const isValid = validateClienteForm();
    console.log('Validación del formulario:', isValid);
  }}
  className="w-full inline-flex justify-center rounded-md border border-blue-300 shadow-sm px-4 py-2 bg-blue-50 text-base font-medium text-blue-700 hover:bg-blue-100 mr-3"
  style={{ marginRight: '12px' }}
>
</button>
              <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
                <button
                  type="button"
                  onClick={handleSaveCliente}
                  disabled={creatingCliente}
                  className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-primary-600 text-base font-medium text-white hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 sm:ml-3 sm:w-auto sm:text-sm"
                >
                  {creatingCliente ? (
                    <span className="flex items-center">
                      <svg
                        className="animate-spin -ml-1 mr-2 h-4 w-4 text-white"
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                      >
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        ></circle>
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        ></path>
                      </svg>
                      Guardando...
                    </span>
                  ) : (
                    "Guardar Cliente"
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowClienteModal(false);
                    setClienteForm(initialClienteForm);
                    setClienteFormErrors({});
                    setEsEmpresaCliente(false);
                  }}
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 dark:border-dark-border shadow-sm px-4 py-2 bg-white dark:bg-dark-elevated text-base font-medium text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

{/* Modal de creación de cliente */}
{showClienteModal && (
  <div className="fixed z-[60] inset-0 overflow-y-auto">
    <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
      <div className="fixed inset-0 transition-opacity" aria-hidden="true">
        <div className="absolute inset-0 bg-gray-500 opacity-75 dark:bg-black dark:opacity-60"></div>
      </div>

      <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-6xl sm:w-full">
        <div className="bg-white dark:bg-dark-elevated px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-dark-text">
              {clienteEditando ? 'Editar Cliente' : 'Nuevo Cliente'}
            </h3>
            <button
              onClick={() => {
                setShowClienteModal(false);
                setClienteForm(initialClienteForm);
                setClienteFormErrors({});
                setClienteEditando(null);
                setEsEmpresaCliente(false);
              }}
              className="text-gray-400 dark:text-dark-muted hover:text-gray-500 dark:hover:text-dark-subtle"
            >
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* COLUMNA IZQUIERDA - Datos Básicos y Fiscales */}
            <div className="space-y-6">
              {/* Datos Básicos */}
              <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-lg border border-blue-200 dark:border-blue-700">
                <div className="flex items-center justify-between mb-4">
                  <h4 className="text-md font-medium text-blue-900 dark:text-blue-300">Datos Básicos</h4>
                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={esEmpresaCliente}
                      onChange={(e) => {
                        setEsEmpresaCliente(e.target.checked)
                        if (e.target.checked) {
                          // Limpiar apellidos si se marca como empresa
                          setClienteForm({ ...clienteForm, apellidos: '' })
                        }
                      }}
                      className="w-4 h-4 text-blue-600 border-gray-300 dark:border-dark-border rounded focus:ring-blue-500 focus:ring-2"
                    />
                    <span className="text-sm font-medium text-gray-700 dark:text-dark-subtle">Es empresa</span>
                  </label>
                </div>
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className={esEmpresaCliente ? 'sm:col-span-2' : ''}>
                      <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        {esEmpresaCliente ? 'Nombre de la Empresa *' : 'Nombre *'}
                      </label>
                      <input
                        type="text"
                        name="nombre"
                        value={clienteForm.nombre}
                        onChange={handleClienteFormChange}
                        placeholder={esEmpresaCliente ? "EMPRESA S.A. DE C.V." : ""}
                        className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text dark:placeholder-dark-muted rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                      />
                      {clienteFormErrors.nombre && (
                        <p className="mt-1 text-sm text-red-600">{clienteFormErrors.nombre}</p>
                      )}
                    </div>

                    {!esEmpresaCliente && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                          Apellidos *
                        </label>
                        <input
                          type="text"
                          name="apellidos"
                          value={clienteForm.apellidos}
                          onChange={handleClienteFormChange}
                          className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                        />
                        {clienteFormErrors.apellidos && (
                          <p className="mt-1 text-sm text-red-600">{clienteFormErrors.apellidos}</p>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                      Email Principal *
                    </label>
                    <input
                      type="email"
                      name="email"
                      value={clienteForm.email}
                      onChange={handleClienteFormChange}
                      className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                    />
                    {clienteFormErrors.email && (
                      <p className="mt-1 text-sm text-red-600">{clienteFormErrors.email}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        Email Alternativo
                      </label>
                      <input
                        type="email"
                        name="email2"
                        value={clienteForm.email2 || ""}
                        onChange={handleClienteFormChange}
                        className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                      />
                      {clienteFormErrors.email2 && (
                        <p className="mt-1 text-sm text-red-600">{clienteFormErrors.email2}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        Email de Respaldo
                      </label>
                      <input
                        type="email"
                        name="email3"
                        value={clienteForm.email3 || ""}
                        onChange={handleClienteFormChange}
                        className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                      />
                      {clienteFormErrors.email3 && (
                        <p className="mt-1 text-sm text-red-600">{clienteFormErrors.email3}</p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                      Teléfono
                    </label>
                    <input
                      type="tel"
                      name="telefono"
                      value={clienteForm.telefono || ""}
                      onChange={handleClienteFormChange}
                      className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text dark:placeholder-dark-muted rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                      placeholder="10 dígitos"
                    />
                    {clienteFormErrors.telefono && (
                      <p className="mt-1 text-sm text-red-600">{clienteFormErrors.telefono}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Datos Fiscales */}
              <div className="bg-green-50 dark:bg-green-900/20 p-4 rounded-lg border border-green-200 dark:border-green-700">
                <h4 className="text-md font-medium text-green-900 dark:text-green-300 mb-4">Información Fiscal</h4>
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        RFC *
                      </label>
                      <input
                        type="text"
                        name="rfc"
                        value={clienteForm.rfc}
                        onChange={handleClienteFormChange}
                        className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text dark:placeholder-dark-muted rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm uppercase"
                        placeholder="XAXX010101000"
                      />
                      {clienteFormErrors.rfc && (
                        <p className="mt-1 text-sm text-red-600">{clienteFormErrors.rfc}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        Régimen Fiscal *
                      </label>
                      <select
                        name="regimen"
                        value={clienteForm.regimen}
                        onChange={handleClienteFormChange}
                        className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm"
                      >
                        <option value="">Seleccionar...</option>
                        <option value="601">601 - General de Ley Personas Morales</option>
                        <option value="603">603 - Personas Morales con Fines no Lucrativos</option>
                        <option value="605">605 - Sueldos y Salarios e Ingresos Asimilados a Salarios</option>
                        <option value="606">606 - Arrendamiento</option>
                        <option value="607">607 - Régimen de Enajenación o Adquisición de Bienes</option>
                        <option value="608">608 - Demás ingresos</option>
                        <option value="610">610 - Residentes en el Extranjero sin Establecimiento Permanente en México</option>
                        <option value="611">611 - Ingresos por Dividendos (socios y accionistas)</option>
                        <option value="612">612 - Personas Físicas con Actividades Empresariales y Profesionales</option>
                        <option value="614">614 - Ingresos por intereses</option>
                        <option value="615">615 - Régimen de los ingresos por obtención de premios</option>
                        <option value="616">616 - Sin obligaciones fiscales</option>
                        <option value="620">620 - Sociedades Cooperativas de Producción que optan por diferir sus ingresos</option>
                        <option value="621">621 - Incorporación Fiscal</option>
                        <option value="622">622 - Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras</option>
                        <option value="623">623 - Opcional para Grupos de Sociedades</option>
                        <option value="624">624 - Coordinados</option>
                        <option value="625">625 - Régimen de las Actividades Empresariales con ingresos a través de Plataformas Tecnológicas</option>
                        <option value="626">626 - Régimen Simplificado de Confianza</option> 
                        <option value="628">628 - Hidrocarburos</option>
                        <option value="629">629 - De los Regímenes Fiscales Preferentes y de las Empresas Multinacionales</option>
                        <option value="630">630 - Enajenación de acciones en bolsa de valores</option>
                      </select>
                      {clienteFormErrors.regimen && (
                        <p className="mt-1 text-sm text-red-600">{clienteFormErrors.regimen}</p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                      Razón Social *
                    </label>
                    <input
                      type="text"
                      name="razons"
                      value={clienteForm.razons}
                      onChange={handleClienteFormChange}
                      className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm"
                    />
                    {clienteFormErrors.razons && (
                      <p className="mt-1 text-sm text-red-600">{clienteFormErrors.razons}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        Uso CFDI *
                      </label>
                      <select
                        name="usocfdi"
                        value={clienteForm.usocfdi}
                        onChange={handleClienteFormChange}
                        className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm"
                      >
                        <option value="">Seleccionar...</option>
                        <option value="G01">G01 - Adquisición de mercancías</option>
                        <option value="G02">G02 - Devoluciones, descuentos o bonificaciones</option>
                        <option value="G03">G03 - Gastos en general</option>
                        <option value="I01">I01 - Construcciones</option>
                        <option value="I02">I02 - Mobilario y equipo de oficina por inversiones</option>
                        <option value="I03">I03 - Equipo de transporte</option>
                        <option value="I04">I04 - Equipo de cómputo y accesorios</option>
                        <option value="I05">I05 - Dados, troqueles, moldes, matrices y herramental</option>
                        <option value="I06">I06 - Comunicaciones telefónicas</option>
                        <option value="I07">I07 - Comunicaciones satelitales</option>
                        <option value="I08">I08 - Otra maquinaria y equipo</option>
                        <option value="D01">D01 - Honorarios médicos, dentales y gastos hospitalarios</option>
                        <option value="D02">D02 - Gastos médicos por incapacidad o discapacidad</option>
                        <option value="D03">D03 - Gastos funerales</option>
                        <option value="D04">D04 - Donativos</option>
                        <option value="D05">D05 - Intereses reales efectivamente pagados por créditos hipotecarios (casa habitación)</option>
                        <option value="D06">D06 - Aportaciones voluntarias al SAR</option>
                        <option value="D07">D07 - Primas por seguros de gastos médicos</option>
                        <option value="D08">D08 - Gastos de transportación escolar obligatoria</option>
                        <option value="D09">D09 - Depósitos en cuentas para el ahorro, primas que tengan como base planes de pensiones</option>
                        <option value="D10">D10 - Pagos por servicios educativos (colegiaturas)</option>
                        <option value="S01">S01 - Sin efectos fiscales</option>
                        <option value="CP01">CP01 - Pagos</option>
                        <option value="CN01">CN01 - Nómina</option>
                      </select>
                      {clienteFormErrors.usocfdi && (
                        <p className="mt-1 text-sm text-red-600">{clienteFormErrors.usocfdi}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        Número Reg. Tributario
                      </label>
                      <input
                        type="text"
                        name="numregidtrib"
                        value={clienteForm.numregidtrib || ""}
                        onChange={handleClienteFormChange}
                        className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text dark:placeholder-dark-muted rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm"
                        placeholder="Opcional"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* COLUMNA DERECHA - Dirección */}
            <div className="space-y-6">
              <div className="bg-yellow-50 dark:bg-yellow-900/20 p-4 rounded-lg border border-yellow-200 dark:border-yellow-700">
                <h4 className="text-md font-medium text-yellow-900 dark:text-yellow-300 mb-4">Dirección Fiscal</h4>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                      Calle *
                    </label>
                    <input
                      type="text"
                      name="calle"
                      value={clienteForm.calle}
                      onChange={handleClienteFormChange}
                      className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-yellow-500 focus:border-yellow-500 sm:text-sm"
                    />
                    {clienteFormErrors.calle && (
                      <p className="mt-1 text-sm text-red-600">{clienteFormErrors.calle}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        Número Exterior *
                      </label>
                      <input
                        type="text"
                        name="numero_exterior"
                        value={clienteForm.numero_exterior}
                        onChange={handleClienteFormChange}
                        className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-yellow-500 focus:border-yellow-500 sm:text-sm"
                      />
                      {clienteFormErrors.numero_exterior && (
                        <p className="mt-1 text-sm text-red-600">{clienteFormErrors.numero_exterior}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        Número Interior
                      </label>
                      <input
                        type="text"
                        name="numero_interior"
                        value={clienteForm.numero_interior || ""}
                        onChange={handleClienteFormChange}
                        className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-yellow-500 focus:border-yellow-500 sm:text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                      Colonia *
                    </label>
                    <input
                      type="text"
                      name="colonia"
                      value={clienteForm.colonia}
                      onChange={handleClienteFormChange}
                      className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-yellow-500 focus:border-yellow-500 sm:text-sm"
                    />
                    {clienteFormErrors.colonia && (
                      <p className="mt-1 text-sm text-red-600">{clienteFormErrors.colonia}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        Ciudad *
                      </label>
                      <input
                        type="text"
                        name="ciudad"
                        value={clienteForm.ciudad}
                        onChange={handleClienteFormChange}
                        className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-yellow-500 focus:border-yellow-500 sm:text-sm"
                      />
                      {clienteFormErrors.ciudad && (
                        <p className="mt-1 text-sm text-red-600">{clienteFormErrors.ciudad}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        Delegación/Municipio
                      </label>
                      <input
                        type="text"
                        name="delegacion"
                        value={clienteForm.delegacion || ""}
                        onChange={handleClienteFormChange}
                        className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text dark:placeholder-dark-muted rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-yellow-500 focus:border-yellow-500 sm:text-sm"
                        placeholder="Opcional"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                      Estado *
                    </label>
                    <select
                      name="estado"
                      value={clienteForm.estado}
                      onChange={handleClienteFormChange}
                      className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-yellow-500 focus:border-yellow-500 sm:text-sm"
                    >
                        <option value="">Seleccionar estado...</option>
                        <option value="AGS">Aguascalientes</option>
                        <option value="BC">Baja California</option>
                        <option value="BCS">Baja California Sur</option>
                        <option value="CAM">Campeche</option>
                        <option value="CHIS">Chiapas</option>
                        <option value="CHIH">Chihuahua</option>
                        <option value="CDMX">Ciudad de México</option>
                        <option value="COAH">Coahuila</option>
                        <option value="COL">Colima</option>
                        <option value="DUR">Durango</option>
                        <option value="GTO">Guanajuato</option>
                        <option value="GRO">Guerrero</option>
                        <option value="HGO">Hidalgo</option>
                        <option value="JAL">Jalisco</option>
                        <option value="MEX">México</option>
                        <option value="MICH">Michoacán</option>
                        <option value="MOR">Morelos</option>
                        <option value="NAY">Nayarit</option>
                        <option value="NL">Nuevo León</option>
                        <option value="OAX">Oaxaca</option>
                        <option value="PUE">Puebla</option>
                        <option value="QRO">Querétaro</option>
                        <option value="QR">Quintana Roo</option>
                        <option value="SLP">San Luis Potosí</option>
                        <option value="SIN">Sinaloa</option>
                        <option value="SON">Sonora</option>
                        <option value="TAB">Tabasco</option>
                        <option value="TAMPS">Tamaulipas</option>
                        <option value="TLAX">Tlaxcala</option>
                        <option value="VER">Veracruz</option>
                        <option value="YUC">Yucatán</option>
                        <option value="ZAC">Zacatecas</option>
                      </select>
                      {clienteFormErrors.estado && (
                        <p className="mt-1 text-sm text-red-600">{clienteFormErrors.estado}</p>
                      )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        Código Postal *
                      </label>
                      <input
                        type="text"
                        name="codpos"
                        value={clienteForm.codpos || ""}
                        onChange={handleClienteFormChange}
                        className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text dark:placeholder-dark-muted rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-yellow-500 focus:border-yellow-500 sm:text-sm"
                        placeholder="5 dígitos"
                        maxLength={5}
                      />
                      {clienteFormErrors.codpos && (
                        <p className="mt-1 text-sm text-red-600">{clienteFormErrors.codpos}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        País
                      </label>
                      <input
                        type="text"
                        name="pais"
                        value={clienteForm.pais || "México"}
                        onChange={handleClienteFormChange}
                        className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-yellow-500 focus:border-yellow-500 sm:text-sm"
                        readOnly
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Información Adicional */}
              <div className="bg-purple-50 dark:bg-purple-900/20 p-4 rounded-lg border border-purple-200 dark:border-purple-700">
                <h4 className="text-md font-medium text-purple-900 dark:text-purple-300 mb-4">Información Adicional</h4>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                      Notas del Cliente
                    </label>
                    <textarea
                      name="notas"
                      value={clienteForm.notas || ""}
                      onChange={handleClienteFormChange}
                      rows={4}
                      className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text dark:placeholder-dark-muted rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-purple-500 focus:border-purple-500 sm:text-sm"
                      placeholder="Notas adicionales sobre el cliente..."
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        Forma de Pago Preferida
                      </label>
                      <select
                        name="forma_pago_preferida"
                        value={clienteForm.forma_pago_preferida || ""}
                        onChange={handleClienteFormChange}
                        className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-purple-500 focus:border-purple-500 sm:text-sm"
                      >
                        <option value="">Seleccionar...</option>
                        <option value="01">01 - Efectivo</option>
                        <option value="02">02 - Cheque nominativo</option>
                        <option value="03">03 - Transferencia electrónica de fondos</option>
                        <option value="04">04 - Tarjeta de crédito</option>
                        <option value="05">05 - Monedero electrónico</option>
                        <option value="06">06 - Dinero electrónico</option>
                        <option value="08">08 - Vales de despensa</option>
                        <option value="12">12 - Dación en pago</option>
                        <option value="13">13 - Pago por subrogación</option>
                        <option value="14">14 - Pago por consignación</option>
                        <option value="15">15 - Condonación</option>
                        <option value="17">17 - Compensación</option>
                        <option value="23">23 - Novación</option>
                        <option value="24">24 - Confusión</option>
                        <option value="25">25 - Remisión de deuda</option>
                        <option value="26">26 - Prescripción o caducidad</option>
                        <option value="27">27 - A satisfacción del acreedor</option>
                        <option value="28">28 - Tarjeta de débito</option>
                        <option value="29">29 - Tarjeta de servicios</option>
                        <option value="30">30 - Aplicación de anticipos</option>
                        <option value="99">99 - Por definir</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        Método de Pago Preferido
                      </label>
                      <select
                        name="metodo_pago_preferido"
                        value={clienteForm.metodo_pago_preferido || ""}
                        onChange={handleClienteFormChange}
                        className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-purple-500 focus:border-purple-500 sm:text-sm"
                      >
                        <option value="">Seleccionar...</option>
                        <option value="PUE">PUE - Pago en una sola exhibición</option>
                        <option value="PPD">PPD - Pago en parcialidades o diferido</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Botones del Modal */}
        <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
          <button
            type="button"
            onClick={handleSaveCliente}
            disabled={creatingCliente}
            className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-blue-600 text-base font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 sm:ml-3 sm:w-auto sm:text-sm disabled:bg-gray-400"
          >
            {creatingCliente ? 'Guardando...' : 'Guardar Cliente'}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowClienteModal(false);
              setClienteForm(initialClienteForm);
              setClienteFormErrors({});
              setClienteEditando(null);
              setEsEmpresaCliente(false);
            }}
            className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 dark:border-dark-border shadow-sm px-4 py-2 bg-white dark:bg-dark-elevated text-base font-medium text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  </div>
)}

      {/* Modal de nueva/editar venta - VERSIÓN MEJORADA */}
      {isModalOpen && (() => {
        const esVentaCancelada = selectedSale?.estado === "cancelada";

        return (
        <div className="fixed z-40 inset-0 overflow-y-auto">
          <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div
              className="fixed inset-0 transition-opacity"
              aria-hidden="true"
            >
              <div className="absolute inset-0 bg-gray-500 opacity-75 dark:bg-black dark:opacity-60"></div>
            </div>

            {/* CAMBIO PRINCIPAL: Modal más ancho con clases responsivas mejoradas */}
            <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-7xl sm:w-full lg:max-w-6xl xl:max-w-7xl">
              <form onSubmit={handleSubmit(onSubmit)}>
                <div className="bg-white dark:bg-dark-elevated px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-dark-text">
                      {esVentaCancelada
                        ? "Detalle de Venta Cancelada"
                        : selectedSale
                        ? "Editar Venta"
                        : esCotizacion
                        ? "Nueva Cotización"
                        : "Nueva Venta"}
                    </h3>
                    {esCotizacion && (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300">
                        Modo Cotización
                      </span>
                    )}
                    {esVentaCancelada && (
                      <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300 border border-red-300 dark:border-red-700">
                        <svg className="w-4 h-4 mr-1.5" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                        </svg>
                        VENTA CANCELADA
                      </span>
                    )}
                  </div>
                  {esVentaCancelada && (
                    <div className="mb-4 p-4 bg-red-50 dark:bg-red-900/20 border-l-4 border-red-400 dark:border-red-600 rounded-md">
                      <div className="flex">
                        <div className="flex-shrink-0">
                          <svg className="h-5 w-5 text-red-400" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                          </svg>
                        </div>
                        <div className="ml-3">
                          <p className="text-sm text-red-700 dark:text-red-400">
                            <strong>Esta venta ha sido cancelada.</strong> La información se muestra en modo solo lectura y no puede ser modificada.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                  {/* Mostrar cambios realizados si es edición */}
                  {selectedSale && cambiosRealizados.length > 0 && (
                    <div className="mb-4 p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-700 rounded-md">
                      <h4 className="text-sm font-medium text-yellow-800 dark:text-yellow-300 mb-2">
                        Cambios realizados:
                      </h4>
                      <ul className="text-sm text-yellow-700 dark:text-yellow-300 list-disc list-inside">
                        {cambiosRealizados.map((cambio, index) => (
                          <li key={index}>{cambio}</li>
                        ))}
                      </ul>
                      {!isAdmin && (
                        <p className="text-xs text-yellow-600 dark:text-yellow-400 mt-2">
                          * Los cambios serán notificados al administrador
                        </p>
                      )}
                    </div>
                  )}
                  {/* GRID PRINCIPAL RESPONSIVO - Información básica */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
                    {/* COLUMNA IZQUIERDA - Información del Cliente y Venta */}
                    <div className="space-y-4">
<div>
  <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
    Cliente
  </label>
  <ClienteSearchSelect
    clientes={clientes}
    value={watch("cliente") || ""}
    onChange={(clienteFormatted) => {
      setValue("cliente", clienteFormatted, { shouldValidate: true });
    }}
    onCreateNew={() => {
      setClienteEditando(null);
      setClienteForm(initialClienteForm);
      setEsEmpresaCliente(false);
      setShowClienteModal(true);
    }}
    error={errors.cliente?.message}
    disabled={esVentaCancelada}
    formatClientName={formatClientName}
  />
</div>

                      {/* Fecha y Estado en grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                            Fecha
                          </label>
                          <input
                            type="date"
                            {...register("fecha")}
                            disabled={esVentaCancelada}
                            min={
                              esCotizacion
                                ? undefined
                                : getFechaMexico()
                            }
                            className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm disabled:bg-gray-100 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                          />
                          {errors.fecha && (
                            <p className="mt-1 text-sm text-red-600">
                              {errors.fecha.message}
                            </p>
                          )}
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                            Estado
                          </label>
                          <select
                            {...register("estado")}
                            disabled={esCotizacion || esVentaCancelada}
                            className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm disabled:bg-gray-100 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                          >
                            {esCotizacion ? (
                              <option value="cotizacion">Cotización</option>
                            ) : (
                              <>
                                <option value="pendiente">Pendiente</option>
                                <option value="completada">Completada</option>
                              </>
                            )}
                          </select>
                          {errors.estado && (
                            <p className="mt-1 text-sm text-red-600">
                              {errors.estado.message}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Sucursal y Tipo de Pago en grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                            Sucursal
                          </label>
                          <select
                            value={selectedSucursal || ""}
                            onChange={handleSucursalChange}
                            disabled={!isAdmin || esVentaCancelada}
                            className={`block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm ${
                              (!isAdmin || esVentaCancelada) ? 'bg-gray-100 dark:bg-dark-surface cursor-not-allowed' : ''
                            }`}
                          >
                            <option value="">Seleccionar sucursal</option>
                            {sucursales.map((sucursal) => (
                              <option
                                key={sucursal.id_sucursal}
                                value={sucursal.id_sucursal}
                              >
                                {sucursal.nombre}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                            Tipo de Pago
                          </label>
                          <select
                            value={selectedTipoPago}
                            onChange={handleTipoPagoChange}
                            disabled={esCotizacion || esVentaCancelada}
                            className={`block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm ${
                              (esCotizacion || esVentaCancelada)
                                ? "bg-gray-100 dark:bg-dark-surface cursor-not-allowed"
                                : ""
                            }`}
                          >
                            {esCotizacion ? (
                              <option value="cotizacion">Cotización</option>
                            ) : (
                              tiposPago.map((tipoPago) => (
                                <option
                                  key={tipoPago.id_tipo_pago}
                                  value={tipoPago.id_tipo_pago}
                                >
                                  {tipoPago.tipo}
                                </option>
                              ))
                            )}
                          </select>
                        </div>
                      </div>

                      {/* Casilla Reembolsable */}
                      {!esCotizacion && (
                        <div className="flex items-center">
                          <input
                            type="checkbox"
                            id="reembolsable"
                            checked={reembolsable}
                            onChange={(e) => {
                              const nuevoValor = e.target.checked;
                              const tipoPagoSeleccionado = tiposPago.find(t => t.id_tipo_pago === selectedTipoPago);
                              // Si NO es efectivo, no permitir desmarcar
                              if (!nuevoValor && tipoPagoSeleccionado && tipoPagoSeleccionado.tipo.toLowerCase() !== "efectivo") {
                                return; // No permitir desmarcar para tipos que no son efectivo
                              }
                              setReembolsable(nuevoValor);
                            }}
                            disabled={
                              esVentaCancelada ||
                              (!esCotizacion &&
                              tiposPago.find(t => t.id_tipo_pago === selectedTipoPago)?.tipo.toLowerCase() !== "efectivo")
                            }
                            className="h-4 w-4 text-primary-600 focus:ring-primary-500 border-gray-300 dark:border-dark-border rounded disabled:opacity-50 disabled:cursor-not-allowed"
                          />
                          <label htmlFor="reembolsable" className="ml-2 block text-sm font-medium text-gray-700 dark:text-dark-subtle">
                            Con efecto fiscal
                            {!esCotizacion && 
                             tiposPago.find(t => t.id_tipo_pago === selectedTipoPago)?.tipo.toLowerCase() !== "efectivo" && (
                               <span className="text-red-500 ml-1">*</span>
                             )}
                          </label>
                        </div>
                      )}

                      {/* Observaciones */}
                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                          Observaciones
                        </label>
                        <textarea
                          value={observaciones}
                          onChange={handleObservacionesChange}
                          rows={3}
                          disabled={esVentaCancelada}
                          className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text dark:placeholder-dark-muted rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm disabled:bg-gray-100 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                          placeholder="Observaciones opcionales sobre la venta..."
                        ></textarea>
                      </div>
                    </div>

                    {/* COLUMNA DERECHA - Totales */}
                    <div className="space-y-4">

                      {/* SECCIÓN: Totales en tiempo real */}
                      <div className="p-4 border border-gray-200 dark:border-dark-border rounded-lg bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20">
                        <h4 className="text-sm font-medium text-gray-900 dark:text-dark-text mb-3">
                          Resumen de Totales
                        </h4>

                        <div className="space-y-3">
                          {/* Subtotal productos */}
                          <div className="flex justify-between items-center p-2 bg-white dark:bg-dark-elevated rounded border dark:border-dark-border">
                            <span className="text-sm text-gray-600 dark:text-dark-muted">
                              Subtotal productos:
                            </span>
                            <span className="font-bold text-lg text-gray-900 dark:text-dark-text">
                              $
                              {(() => {
                                try {
                                  const subtotal = productos_watch.reduce(
                                    (sum, p) => {
                                      const cantidad = Number(p?.cantidad) || 0;
                                      const precio = Number(p?.precio) || 0;
                                      return sum + cantidad * precio;
                                    },
                                    0
                                  );
                                  return Number(subtotal || 0).toFixed(2);
                                } catch (error) {
                                  console.error(
                                    "Error calculando subtotal:",
                                    error
                                  );
                                  return "0.00";
                                }
                              })()}
                            </span>
                          </div>

                          <div className="flex justify-between items-center p-3 bg-primary-100 dark:bg-primary-900/30 rounded border-2 border-primary-300 dark:border-primary-700">
                            <span className="text-base font-semibold text-primary-900 dark:text-primary-300">
                              TOTAL:
                            </span>
                            <span className="font-bold text-2xl text-primary-900">
                              ${Number(totalConDescuento || 0).toFixed(2)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="mb-6">
                    <div className="flex justify-between items-center mb-4">
                      <label className="block text-lg font-medium text-gray-700 dark:text-dark-subtle">
                        Productos
                      </label>
                      <div className="flex space-x-2">
                        {preciosModificados.size > 0 && (
                          <button
                            type="button"
                            onClick={resetearPreciosOriginales}
                            className="inline-flex items-center px-3 py-1.5 border border-orange-300 dark:border-orange-700 text-xs font-medium rounded text-orange-700 dark:text-orange-300 bg-white dark:bg-dark-elevated hover:bg-orange-50 dark:hover:bg-orange-900/20 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-500"
                            title="Restaurar precios originales"
                          >
                            <svg
                              className="w-4 h-4 mr-1"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                              />
                            </svg>
                            Restaurar Precios
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleAddProduct}
                          className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded shadow-sm text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                        >
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            className="h-4 w-4 mr-2"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M12 4v16m8-8H4"
                            />
                          </svg>
                          Buscar Producto
                        </button>
                      </div>
                    </div>

                    {selectedSucursal === null && (
                      <div className="mb-4 p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-700 rounded-md">
                        <p className="text-sm text-yellow-800 dark:text-yellow-300">
                          Por favor, selecciona una sucursal para mostrar los
                          productos disponibles.
                        </p>
                      </div>
                    )}

                    {/* Alerta de descuento obligatorio */}
                    {descuentoObligatorio.activo && (
                      <div className="mb-4 p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-700 rounded-md">
                        <div className="flex">
                          <div className="flex-shrink-0">
                            <svg
                              className="h-5 w-5 text-blue-400"
                              viewBox="0 0 20 20"
                              fill="currentColor"
                            >
                              <path
                                fillRule="evenodd"
                                d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
                                clipRule="evenodd"
                              />
                            </svg>
                          </div>
                          <div className="ml-3">
                            <h3 className="text-sm font-medium text-blue-800 dark:text-blue-300">
                              Descuento Aplicado Automáticamente
                            </h3>
                            <div className="mt-2 text-sm text-blue-700 dark:text-blue-300">
                              <p>{descuentoObligatorio.motivo}</p>
                              <p className="font-semibold">
                                Descuento aplicado:{" "}
                                {descuentoObligatorio.porcentaje.toFixed(2)}%
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* TABLA DE PRODUCTOS MEJORADA con precios editables */}
                    <div className="border border-gray-200 dark:border-dark-border rounded-lg overflow-hidden">
                      <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3">
                        <div className="grid grid-cols-12 gap-3 text-sm font-medium text-gray-700 dark:text-dark-subtle">
                          <div className="col-span-12 sm:col-span-4 lg:col-span-4">
                            Producto
                          </div>
                          <div className="col-span-3 sm:col-span-2 lg:col-span-2 text-center">
                            Cantidad
                          </div>
                          <div className="col-span-4 sm:col-span-3 lg:col-span-3 text-center">
                            Precio Unit. (Editable)
                          </div>
                          <div className="col-span-4 sm:col-span-2 lg:col-span-2 text-center">
                            Subtotal
                          </div>
                          <div className="col-span-1 text-center">Acción</div>
                        </div>
                      </div>

                      <div className="max-h-80 overflow-y-auto bg-white dark:bg-dark-elevated">
                        <div className="space-y-3 p-4">
                          {fields.map((field, index) => {
                            const cantidad =
                              Number(watch(`productos.${index}.cantidad`)) || 0;
                            const precio =
                              Number(watch(`productos.${index}.precio`)) || 0;
                            const cantidadSegura = Number(cantidad) || 0;
                            const precioSeguro = Number(precio) || 0;
                            const subtotal = cantidadSegura * precioSeguro;
                            const productoId = watch(
                              `productos.${index}.id_producto`
                            );
                            const precioOriginal =
                              preciosOriginales.get(productoId);
                            const precioModificado =
                              preciosModificados.has(productoId);

                            return (
                              <div
                                key={field.id}
                                className={`grid grid-cols-12 gap-3 items-center p-3 border rounded-lg hover:bg-gray-50 dark:hover:bg-dark-hover ${
                                  precioModificado
                                    ? "border-orange-300 dark:border-orange-700 bg-orange-50 dark:bg-orange-900/20"
                                    : "border-gray-200 dark:border-dark-border"
                                }`}
                              >
                                {/* Producto */}
                                <div className="col-span-12 sm:col-span-4 lg:col-span-4">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveProductRowIndex(index);
                                      setShowProductModal(true);
                                    }}
                                    className="w-full text-left px-3 py-2 border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md text-sm hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-primary-500"
                                  >
                                    {watch(`productos.${index}.nombre`) ||
                                      " Seleccionar producto..."}
                                  </button>
                                  {precioModificado && precioOriginal && (
                                    <div className="text-xs text-orange-600 mt-1">
                                      Precio original: $
                                      {precioOriginal.toFixed(2)}
                                    </div>
                                  )}
                                </div>

                                {/* Cantidad */}
                                <div className="col-span-3 sm:col-span-2 lg:col-span-2">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={
                                      cantidadInputValues[index] !== undefined
                                        ? cantidadInputValues[index]
                                        : String(Number(watch(`productos.${index}.cantidad`)) || 1)
                                    }
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (val === '' || /^\d*$/.test(val)) {
                                        setCantidadInputValues(prev => ({ ...prev, [index]: val }));
                                      }
                                    }}
                                    onBlur={(e) => {
                                      const nuevaCantidad = Math.max(1, parseInt(e.target.value) || 1);
                                      setValue(`productos.${index}.cantidad`, nuevaCantidad);
                                      setCantidadInputValues(prev => {
                                        const next = { ...prev };
                                        delete next[index];
                                        return next;
                                      });
                                    }}
                                    className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 text-center font-medium focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                                  />
                                </div>

                                {/* Precio SOLO LECTURA */}
                                <div className="col-span-4 sm:col-span-3 lg:col-span-3">
                                  <div className="relative">
                                    <span className="absolute left-3 top-2 text-gray-500 dark:text-dark-muted text-sm">
                                      $
                                    </span>

                                    <input
                                      ref={(el) => {
                                        if (el) {
                                          precioInputRefs.current[index] = el;
                                        }
                                      }}
                                      type="text"
                                      inputMode="decimal"
                                      value={
                                        precioInputValues[index] !== undefined
                                          ? precioInputValues[index]
                                          : String(Number(precio) || 0)
                                      }
                                      onChange={(e) => {
                                        const valorIngresado = e.target.value;
                                        // Solo permitir números y punto decimal
                                        if (valorIngresado === '' || /^[0-9]*\.?[0-9]*$/.test(valorIngresado)) {
                                          // Actualizar el estado local para mantener el foco
                                          setPrecioInputValues(prev => ({
                                            ...prev,
                                            [index]: valorIngresado
                                          }));

                                          // También actualizar el form inmediatamente para que el subtotal se refleje
                                          const nuevoPrecio = Math.max(0, parseFloat(valorIngresado) || 0);
                                          try {
                                            handlePrecioUnitarioChange(index, nuevoPrecio);
                                          } catch (error) {
                                            console.error("Error en handlePrecioUnitarioChange:", error);
                                          }
                                        }
                                      }}
                                      onFocus={() => {
                                        // Al enfocar, inicializar el valor local si no existe
                                        if (precioInputValues[index] === undefined) {
                                          setPrecioInputValues(prev => ({
                                            ...prev,
                                            [index]: String(Number(precio) || 0)
                                          }));
                                        }
                                      }}
                                      onBlur={() => {
                                        // Al perder foco, limpiar el valor local
                                        setPrecioInputValues(prev => {
                                          const newValues = { ...prev };
                                          delete newValues[index];
                                          return newValues;
                                        });
                                      }}
                                      className="block w-full border rounded-md shadow-sm py-2 pl-7 pr-3 text-center font-medium bg-white dark:bg-dark-input border-gray-300 dark:border-dark-border text-gray-900 dark:text-dark-text focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                                      placeholder="0.00"
                                    />
                                    {precioModificado && (
                                      <div className="absolute right-2 top-2">
                                        <span className="text-orange-500 text-xs"></span>
                                      </div>
                                    )}
                                  </div>
                                  {precioModificado && (
                                    <div className="text-xs text-orange-600 mt-1 text-center">
                                      Precio modificado
                                    </div>
                                  )}
                                </div>

                                {/* Subtotal */}
                                <div className="col-span-4 sm:col-span-2 lg:col-span-2">
                                  <div
                                    className={`text-center p-2 border rounded-md ${
                                      precioModificado
                                        ? "bg-orange-100 dark:bg-orange-900/20 border-orange-300 dark:border-orange-700"
                                        : "bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-700"
                                    }`}
                                  >
                                    <span
                                      className={`font-bold ${
                                        precioModificado
                                          ? "text-orange-800 dark:text-orange-300"
                                          : "text-green-800 dark:text-green-300"
                                      }`}
                                    >
                                      ${Number(subtotal || 0).toFixed(2)}
                                    </span>
                                  </div>
                                </div>

                                {/* Botón eliminar */}
                                <div className="col-span-1 flex justify-center">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveProduct(index)}
                                    disabled={fields.length === 1}
                                    className={`inline-flex items-center justify-center h-8 w-8 rounded-full transition-colors ${
                                      fields.length === 1
                                        ? "text-gray-300 cursor-not-allowed"
                                        : "text-red-500 hover:bg-red-100 hover:text-red-700"
                                    }`}
                                  >
                                    <svg
                                      xmlns="http://www.w3.org/2000/svg"
                                      className="h-5 w-5"
                                      fill="none"
                                      viewBox="0 0 24 24"
                                      stroke="currentColor"
                                    >
                                      <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={2}
                                        d="M6 18L18 6M6 6l12 12"
                                      />
                                    </svg>
                                  </button>
                                </div>

                                {/* Errores */}
                                {errors.productos &&
                                  errors.productos[index] && (
                                    <div className="col-span-12">
                                      <p className="text-xs text-red-600">
                                        {Object.values(
                                          errors.productos[index] || {}
                                        )
                                          .map((err: any) => err.message)
                                          .join(", ")}
                                      </p>
                                    </div>
                                  )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {errors.productos && !Array.isArray(errors.productos) && (
                      <p className="mt-2 text-sm text-red-600">
                        {errors.productos.message}
                      </p>
                    )}
                    {mostrarResumenPreciosModificados()}
                  </div>
                  {/* ELIMINAR COMPLETAMENTE la sección de "Total final (modificable)" */}
                  {/* Ya no debe existir el input de total manual */}
                  {/* MODIFICAR la sección de totales para mostrar solo el cálculo automático */}
                  <div className="p-4 border border-gray-200 dark:border-dark-border rounded-lg bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20">
                    <h4 className="text-sm font-medium text-gray-900 dark:text-dark-text mb-3">
                      Resumen de Totales (Calculado Automáticamente)
                    </h4>

                    <div className="space-y-3">
                      {/* Subtotal base (productos o manual) */}
                      <div className="flex justify-between items-center p-2 bg-white dark:bg-dark-elevated rounded border dark:border-dark-border">
                        <span className="text-sm text-gray-600 dark:text-dark-muted">
                          {aplicarTotalManual ? "Total base (manual):" : "Subtotal productos:"}
                        </span>
                        <span className="font-bold text-lg text-gray-900 dark:text-dark-text">
                          $
                          {(() => {
                            try {
                              if (aplicarTotalManual && totalManual) {
                                return Number(totalManual || 0).toFixed(2);
                              }
                              const subtotal = productos_watch.reduce(
                                (sum, p) => {
                                  const cantidad = Number(p?.cantidad) || 0;
                                  const precio = Number(p?.precio) || 0;
                                  return sum + cantidad * precio;
                                },
                                0
                              );
                              return Number(subtotal || 0).toFixed(2);
                            } catch (error) {
                              console.error(
                                "Error calculando subtotal:",
                                error
                              );
                              return "0.00";
                            }
                          })()}
                        </span>
                      </div>

                      {/* Mostrar si hay precios modificados */}

                      {/* NUEVO: Descuento por garantía (PRIMERO) */}
                      {aplicaGarantia && porcentajeGarantia > 0 && (
                        <div className="flex justify-between items-center p-2 bg-emerald-50 dark:bg-emerald-900/20 rounded border border-emerald-300 dark:border-emerald-700">
                          <span className="text-sm text-emerald-700 dark:text-emerald-300">
                            Garantía ({tipoGarantia}, {porcentajeGarantia}%):
                          </span>
                          <span className="font-bold text-lg text-emerald-800 dark:text-emerald-300">
                            -$
                            {(() => {
                              // Calcular descuento sobre la base (manual o productos)
                              let base = 0;
                              if (aplicarTotalManual && totalManual) {
                                base = Number(totalManual) || 0;
                              } else {
                                base = productos_watch.reduce(
                                  (sum, p) => {
                                    const cantidad = Number(p?.cantidad) || 0;
                                    const precio = Number(p?.precio) || 0;
                                    return sum + cantidad * precio;
                                  },
                                  0
                                );
                              }
                              return (base * porcentajeGarantia / 100).toFixed(2);
                            })()}
                          </span>
                        </div>
                      )}


                      {/* Descuento por cliente frecuente/modificaciones */}
                      {(clienteFrecuente && descuento > 0) || (usarDescuentoPersonalizado && descuentoPersonalizado > 0) ? (
                        <div className="flex justify-between items-center p-2 bg-red-50 dark:bg-red-900/20 rounded border border-red-200 dark:border-red-700">
                          <span className="text-sm text-red-700 dark:text-red-300">
                            Descuento cliente ({usarDescuentoPersonalizado ? descuentoPersonalizado : descuento}%):
                          </span>
                          <span className="font-bold text-lg text-red-800 dark:text-red-300">
                            -$
                            {(() => {
                              const base = aplicaGarantia && porcentajeGarantia > 0 ? total * (1 - porcentajeGarantia / 100) : total;
                              const descuentoActivo = usarDescuentoPersonalizado ? descuentoPersonalizado : descuento;
                              return (base * descuentoActivo / 100).toFixed(2);
                            })()}
                          </span>
                        </div>
                      ) : null}

                      {/* Total FINAL calculado automáticamente */}
                      <div className="flex justify-between items-center p-3 bg-primary-100 dark:bg-primary-900/30 rounded border-2 border-primary-300 dark:border-primary-700">
                        <span className="text-base font-semibold text-primary-900 dark:text-primary-300">
                          TOTAL CALCULADO:
                        </span>
                        <span className="font-bold text-2xl text-primary-900 dark:text-primary-300">
                          ${formatPrecioSeguro(totalConDescuento)}
                        </span>
                      </div>

                      {/* Desglose de IVA */}
                      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-700 rounded-lg p-3 space-y-2">
                        <h4 className="text-sm font-semibold text-blue-900 dark:text-blue-300 mb-2">
                          Desglose de IVA (16%)
                        </h4>
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-blue-700 dark:text-blue-300">Subtotal (sin IVA):</span>
                          <span className="font-semibold text-blue-900 dark:text-blue-300">
                            ${formatPrecioSeguro(totalSinIVA)}
                          </span>
                        </div>
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-blue-700 dark:text-blue-300">IVA (16%):</span>
                          <span className="font-semibold text-blue-900 dark:text-blue-300">
                            ${formatPrecioSeguro(montoIVA)}
                          </span>
                        </div>
                        <div className="flex justify-between items-center pt-2 border-t border-blue-300 dark:border-blue-600">
                          <span className="text-sm font-semibold text-blue-900 dark:text-blue-300">Total con IVA:</span>
                          <span className="font-bold text-lg text-blue-900 dark:text-blue-300">
                            ${formatPrecioSeguro(totalConDescuento)}
                          </span>
                        </div>
                      </div>

                      {/* NUEVA SECCIÓN: Total Manual Editable */}
                      <div className="border-t-2 border-gray-200 dark:border-dark-border pt-3 mt-3">
                        <div className="flex items-center mb-2">
                          <input
                            type="checkbox"
                            id="aplicar_total_manual"
                            checked={aplicarTotalManual}
                            onChange={(e) => {
                              setAplicarTotalManual(e.target.checked);
                              if (!e.target.checked) {
                                setTotalManual(totalConDescuento.toFixed(2));
                              }
                            }}
                            className="h-4 w-4 text-primary-600 focus:ring-primary-500 border-gray-300 dark:border-dark-border rounded"
                          />
                          <label
                            htmlFor="aplicar_total_manual"
                            className="ml-2 block text-sm font-medium text-gray-700 dark:text-dark-subtle"
                          >
                            Modificar total manualmente
                          </label>
                        </div>

                        {aplicarTotalManual && (
                          <div className="bg-amber-50 dark:bg-amber-900/20 border-2 border-amber-300 dark:border-amber-700 rounded-lg p-3">
                            <label
                              htmlFor="total_manual"
                              className="block text-sm font-medium text-amber-900 dark:text-amber-300 mb-2"
                            >
                              Total Final (Manual):
                            </label>
                            <div className="flex items-center mb-3">
                              <span className="text-2xl font-bold text-amber-900 dark:text-amber-300 mr-2">$</span>
                              <input
                                type="number"
                                id="total_manual"
                                value={totalManual}
                                onChange={handleTotalManualChange}
                                step="0.01"
                                min="0"
                                className="block w-full border-2 border-amber-400 dark:border-amber-600 dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 text-lg font-bold focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
                                placeholder="0.00"
                              />
                            </div>

                            <p className="text-xs text-amber-700 font-semibold">
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  {/* SECCIÓN DE DESCUENTOS Y CONFIGURACIÓN FINAL */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* COLUMNA IZQUIERDA - Descuentos */}
                    <div className="space-y-4">
                      <div className="p-4 border border-gray-200 dark:border-dark-border rounded-lg bg-gray-50 dark:bg-dark-surface">
                        <h4 className="text-sm font-medium text-gray-900 dark:text-dark-text mb-4">
                          Descuentos y Ajustes
                        </h4>

                        <div className="space-y-4">
                          {/* Checkbox de cliente frecuente */}
                          <div className="flex items-center">
                            <input
                              id="cliente_frecuente"
                              type="checkbox"
                              checked={clienteFrecuente}
                              onChange={(e) => handleClienteFrecuenteChange(e.target.checked)}
                              className="h-5 w-5 text-primary-600 focus:ring-primary-500 border-gray-300 dark:border-dark-border rounded"
                            />
                            <label
                              htmlFor="cliente_frecuente"
                              className="ml-2 block text-sm font-medium text-gray-700 dark:text-dark-subtle"
                            >
                              Cliente frecuente
                            </label>
                          </div>

                          {/* Selector de descuento */}
                          {clienteFrecuente && (
                            <div className="space-y-3">
                              <div>
                                <label
                                  htmlFor="descuento"
                                  className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1"
                                >
                                  Descuento
                                </label>
                                <select
                                  id="descuento"
                                  value={
                                    usarDescuentoPersonalizado ? -1 : descuento
                                  }
                                  onChange={handleDescuentoChange}
                                  className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                                >
                                  <option value="0">Sin descuento</option>
                                  <option value="3">3%</option>
                                  <option value="5">5%</option>
                                  <option value="10">10%</option>
                                  <option value="20">20%</option>
                                  <option value="25">25%</option>
                                  <option value="28">28%</option>
                                  <option value="30">30%</option>
                                  <option value="32">32%</option>
                                  <option value="34">34%</option>
                                  <option value="-1">Personalizado</option>
                                </select>
                              </div>

                              {/* Campo para descuento personalizado */}
                              {usarDescuentoPersonalizado && (
                                <div className="border border-blue-200 dark:border-blue-700 rounded-lg p-3 bg-blue-50 dark:bg-blue-900/20">
                                  <label
                                    htmlFor="descuento_personalizado"
                                    className="block text-sm font-medium text-blue-800 dark:text-blue-300 mb-2"
                                  >
                                    Descuento Personalizado
                                  </label>
                                  <div className="flex items-center space-x-2">
                                    <div className="flex-1 relative">
                                      <input
                                        type="number"
                                        id="descuento_personalizado"
                                        min="0"
                                        max="100"
                                        step="0.01"
                                        value={descuentoPersonalizado}
                                        onChange={
                                          handleDescuentoPersonalizadoChange
                                        }
                                        className="block w-full border border-blue-300 dark:border-blue-600 dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 pr-8 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                                        placeholder="0.00"
                                      />
                                      <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                                        <span className="text-blue-600 sm:text-sm">
                                          %
                                        </span>
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setUsarDescuentoPersonalizado(false);
                                        setDescuento(0);
                                        setDescuentoPersonalizado(0);
                                      }}
                                      className="inline-flex items-center px-2 py-1 border border-red-300 dark:border-red-700 text-xs font-medium rounded text-red-700 dark:text-red-400 bg-white dark:bg-dark-elevated hover:bg-red-50 dark:hover:bg-red-900/20 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                                      title="Cancelar descuento personalizado"
                                    >                              
                                    </button>
                                  </div>
                                  <p className="mt-1 text-xs text-blue-600 dark:text-blue-400">
                                    Ingresa cualquier porcentaje entre 0% y 100%
                                  </p>
                                </div>
                              )}

                              {/* Alertas de descuentos altos */}
                              {((usarDescuentoPersonalizado &&
                                descuentoPersonalizado > 15) ||
                                (!usarDescuentoPersonalizado &&
                                  descuento > 15)) &&
                                selectedSale &&
                                !isAdmin && (
                                  <div className="p-2 bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-700 rounded text-sm text-orange-800 dark:text-orange-300">
                                    Descuentos mayores al 15% requieren
                                    notificación al administrador
                                  </div>
                                )}
                            </div>
                          )}

                          {/* ===== SECCIÓN DE GARANTÍAS ===== */}
                          <div className="mt-4 p-4 border-2 border-green-300 dark:border-green-700 rounded-lg bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/20 shadow-sm">
                            <div className="flex items-center mb-3">
                              <input
                                id="aplica_garantia"
                                type="checkbox"
                                checked={aplicaGarantia}
                                disabled={false}
                                onChange={(e) => {
                                  setAplicaGarantia(e.target.checked);
                                  if (!e.target.checked) {
                                    setPorcentajeGarantia(0);
                                    setFolioVentaOriginal("");
                                    setObservacionesGarantia("");
                                    setTipoGarantia("DEFECTO_FABRICA");
                                  }
                                }}
                                className="h-5 w-5 text-green-600 focus:ring-green-500 border-gray-300 dark:border-dark-border rounded cursor-pointer"
                              />
                              <label
                                htmlFor="aplica_garantia"
                                className="ml-2 block text-sm font-bold text-green-900 dark:text-green-300 cursor-pointer"
                              >
                                ¿Aplica Garantía?
                              </label>
                            </div>

                            {aplicaGarantia && (
                              <div className="space-y-3 animate-fadeIn">
                                {/* Tipo de garantía */}
                                <div>
                                  <label
                                    htmlFor="tipo_garantia"
                                    className="block text-sm font-medium text-green-900 dark:text-green-300 mb-1"
                                  >
                                    Tipo de Garantía
                                  </label>
                                  <select
                                    id="tipo_garantia"
                                    value={tipoGarantia}
                                    onChange={(e) => setTipoGarantia(e.target.value)}
                                    className="block w-full border border-green-300 dark:border-green-700 dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 bg-white focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm"
                                  >
                                    <option value="DEFECTO_FABRICA">🔧 Defecto de Fábrica</option>
                                    <option value="REEMPLAZO_PRODUCTO">🔄 Reemplazo de Producto</option>
                                    <option value="AJUSTE_PRECIO">Ajuste de Precio</option>
                                    <option value="OTRO">Otro</option>
                                  </select>
                                </div>

                                {/* Porcentaje de descuento */}
                                <div>
                                  <label
                                    htmlFor="porcentaje_garantia"
                                    className="block text-sm font-medium text-green-900 dark:text-green-300 mb-1"
                                  >
                                    Porcentaje de Descuento
                                  </label>
                                  <div className="relative">
                                    <input
                                      type="number"
                                      id="porcentaje_garantia"
                                      min="0"
                                      max="100"
                                      step="1"
                                      value={porcentajeGarantia}
                                      onChange={(e) => {
                                        const valor = parseFloat(e.target.value) || 0;
                                        setPorcentajeGarantia(Math.min(100, Math.max(0, valor)));
                                      }}
                                      className="block w-full border border-green-300 dark:border-green-700 dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 pr-10 bg-white focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm"
                                      placeholder="50"
                                    />
                                    <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                                      <span className="text-green-700 dark:text-green-400 sm:text-sm font-bold">
                                        %
                                      </span>
                                    </div>
                                  </div>
                                  <p className="mt-1 text-xs text-green-700 dark:text-green-400">
                                    Ejemplo: 50 = 50% de descuento por garantía
                                  </p>
                                </div>

                                {/* Observaciones */}
                                <div>
                                  <label
                                    htmlFor="observaciones_garantia"
                                    className="block text-sm font-medium text-green-900 dark:text-green-300 mb-1"
                                  >
                                    Observaciones y Motivo
                                  </label>
                                  <textarea
                                    id="observaciones_garantia"
                                    rows={3}
                                    value={observacionesGarantia}
                                    onChange={(e) => setObservacionesGarantia(e.target.value)}
                                    className="block w-full border border-green-300 dark:border-green-700 dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 bg-white focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm"
                                    placeholder="Describe el motivo de la garantía: defecto encontrado, problema reportado, etc."
                                  />
                                  <p className="mt-1 text-xs text-green-700 dark:text-green-400">
                                    Detalla la razón de la aplicación de esta garantía
                                  </p>
                                </div>

                                {/* Vista previa del descuento */}
                                {porcentajeGarantia > 0 && (
                                  <div className="p-3 bg-green-100 dark:bg-green-900/30 border-2 border-green-400 dark:border-green-700 rounded-lg shadow-inner">
                                    <div className="flex items-center justify-between">
                                      <div className="flex items-center">
                                        <span className="text-2xl mr-2"></span>
                                        <div>
                                          <div className="text-xs font-medium text-green-800 dark:text-green-300">
                                            Descuento por garantía calculado:
                                          </div>
                                          <div className="text-xs text-green-700 dark:text-green-400">
                                            {porcentajeGarantia}% del subtotal de productos
                                          </div>
                                        </div>
                                      </div>
                                      <div className="text-right">
                                        <div className="text-xl font-bold text-green-900 dark:text-green-300">
                                          -${((total * porcentajeGarantia) / 100).toFixed(2)}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                )}

                                {/* Alerta informativa */}
                                <div className="p-2 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-700 rounded text-xs text-blue-800 dark:text-blue-300">
                                </div>
                              </div>
                            )}
                          </div>


                        </div>
                      </div>
                    </div>

                    {/* COLUMNA DERECHA - Métodos de Pago */}
                    <div className="space-y-4">
                      <div className="p-4 border border-gray-200 dark:border-dark-border rounded-lg bg-gray-50 dark:bg-dark-surface">
                        <h4 className="text-sm font-medium text-gray-900 dark:text-dark-text mb-4">
                          Métodos de Pago
                        </h4>

                        <div className="space-y-4">
                          {/* Resumen de totales */}
                          <div className="space-y-2">
                            {/* Mostrar base (manual o calculado) */}
                            <div className="flex justify-between text-sm">
                              <span className="text-gray-600 dark:text-dark-muted">
                                {aplicarTotalManual ? "Base (manual):" : "Subtotal productos:"}
                              </span>
                              <span className="font-medium">
                                ${aplicarTotalManual && totalManual
                                  ? parseFloat(totalManual).toFixed(2)
                                  : (() => {
                                      const subtotalProductos = productos_watch.reduce((sum, p) => {
                                        const cantidad = Number(p?.cantidad) || 0;
                                        const precio = Number(p?.precio) || 0;
                                        return sum + cantidad * precio;
                                      }, 0);
                                      return subtotalProductos.toFixed(2);
                                    })()
                                }
                              </span>
                            </div>

                            {/* Mostrar descuento de garantía si existe */}
                            {aplicaGarantia && porcentajeGarantia > 0 && (
                              <div className="flex justify-between text-sm">
                                <span className="text-gray-600 dark:text-dark-muted">
                                  Garantía ({porcentajeGarantia}%):
                                </span>
                                <span className="font-medium text-emerald-600">
                                  -${(() => {
                                    const base = aplicarTotalManual && totalManual
                                      ? parseFloat(totalManual)
                                      : productos_watch.reduce((sum, p) => {
                                          const cantidad = Number(p?.cantidad) || 0;
                                          const precio = Number(p?.precio) || 0;
                                          return sum + cantidad * precio;
                                        }, 0);
                                    return (base * porcentajeGarantia / 100).toFixed(2);
                                  })()}
                                </span>
                              </div>
                            )}


                            {/* Mostrar descuento de cliente si existe */}
                            {((usarDescuentoPersonalizado &&
                              descuentoPersonalizado > 0) ||
                              (!usarDescuentoPersonalizado &&
                                descuento > 0)) && (
                              <div className="flex justify-between text-sm">
                                <span className="text-gray-600 dark:text-dark-muted">
                                  Descuento cliente (
                                  {usarDescuentoPersonalizado
                                    ? `${descuentoPersonalizado}% personalizado`
                                    : `${descuento}%`}
                                  ):
                                </span>
                                <span className="font-medium text-red-600">
                                  -$
                                  {(
                                    (total *
                                      (usarDescuentoPersonalizado
                                        ? descuentoPersonalizado
                                        : descuento)) /
                                    100
                                  ).toFixed(2)}
                                </span>
                              </div>
                            )}

                            <div className="flex justify-between items-center pt-2 border-t border-gray-300 dark:border-dark-border">
                              <span className="text-base font-semibold text-gray-700 dark:text-dark-subtle">
                                Total Final:
                              </span>
                              <span className="text-xl font-bold text-primary-600">
                                ${totalConDescuento.toFixed(2)}
                              </span>
                            </div>
                            {aplicarTotalManual && (
                              <div className="flex items-center justify-center p-2 bg-amber-100 dark:bg-amber-900/20 border border-amber-300 dark:border-amber-700 rounded text-xs text-amber-800 dark:text-amber-300">
                                <strong className="ml-1">Total manual - Los descuentos NO afectan este monto</strong>
                              </div>
                            )}
                          </div>

                          {/* Configuración de métodos de pago */}
                          <div className="space-y-3">
                            <div className="flex justify-between items-center">
                              <span className="text-sm font-medium text-gray-700 dark:text-dark-subtle">
                                Configuración:
                              </span>
                              <span className="text-sm text-gray-600 dark:text-dark-muted">
                                {pagoMultiple.metodos_pago.length > 0
                                  ? `${pagoMultiple.metodos_pago.length} método(s)`
                                  : "Pago tradicional"}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={abrirModalPagos}
                              disabled={esCotizacion}
                              className={`w-full inline-flex justify-center items-center px-4 py-3 border border-transparent text-sm font-medium rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 ${
                                esCotizacion
                                  ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                                  : "text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700"
                              }`}
                            >
                              Configurar Métodos de Pago
                              {pagoMultiple.metodos_pago.length > 0 && (
                                <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                                  {pagoMultiple.metodos_pago.length}
                                </span>
                              )}
                            </button>

                            {/* Resumen de pagos múltiples */}
                            {pagoMultiple.metodos_pago.length > 0 && (
                              <div className="space-y-2">
                                <div className="bg-white dark:bg-dark-elevated rounded-lg p-3 border border-gray-200 dark:border-dark-border">
                                  <div className="text-xs font-medium text-gray-700 dark:text-dark-subtle mb-2">
                                    Resumen de Pagos:
                                  </div>
                                  <div className="space-y-1">
                                    {pagoMultiple.metodos_pago.map((metodo) => (
                                      <div
                                        key={metodo.id}
                                        className="flex justify-between text-xs"
                                      >
                                        <span className="text-gray-600 dark:text-dark-muted">
                                          {metodo.tipo_pago}:
                                        </span>
                                        <span className="font-medium">
                                          ${metodo.monto.toFixed(2)}
                                        </span>
                                      </div>
                                    ))}
                                  </div>

                                  <div className="mt-2 pt-2 border-t border-gray-200 dark:border-dark-border">
                                    <div className="grid grid-cols-2 gap-4 text-xs">
                                      <div className="text-center p-2 bg-blue-50 dark:bg-blue-900/20 rounded">
                                        <div className="text-gray-600 dark:text-dark-muted">
                                          Total Pagado
                                        </div>
                                        <div className="font-bold text-blue-900 dark:text-blue-300">
                                          $
                                          {pagoMultiple.total_pagado.toFixed(2)}
                                        </div>
                                      </div>
                                      <div className="text-center p-2 bg-green-50 dark:bg-green-900/20 rounded">
                                        <div className="text-gray-600 dark:text-dark-muted">
                                          {pagoMultiple.cambio > 0
                                            ? "Cambio"
                                            : "Faltante"}
                                        </div>
                                        <div
                                          className={`font-bold ${
                                            pagoMultiple.cambio > 0
                                              ? "text-green-900 dark:text-green-300"
                                              : "text-red-900 dark:text-red-300"
                                          }`}
                                        >
                                          $
                                          {(pagoMultiple.cambio > 0
                                            ? pagoMultiple.cambio
                                            : pagoMultiple.faltante
                                          ).toFixed(2)}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                {/* Alertas */}
                                {pagoMultiple.faltante > 0 && (
                                  <div className="p-2 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 rounded text-sm text-red-700 dark:text-red-400">
                                    Falta pagar:{" "}
                                    <strong>
                                      ${pagoMultiple.faltante.toFixed(2)}
                                    </strong>
                                  </div>
                                )}

                                {pagoMultiple.cambio > 0 && (
                                  <div className="p-2 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-700 rounded text-sm text-green-700 dark:text-green-400">
                                    Cambio a entregar:{" "}
                                    <strong>
                                      ${pagoMultiple.cambio.toFixed(2)}
                                    </strong>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* FOOTER DEL MODAL - Botones de acción */}
                <div className="bg-gray-50 dark:bg-dark-surface px-6 py-4 sm:flex sm:flex-row-reverse sm:px-6">
                  {!esVentaCancelada && (
                    <button
                      type="submit"
                      className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-6 py-3 bg-primary-600 text-base font-medium text-white hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 sm:ml-3 sm:w-auto sm:text-sm"
                    >
                      {selectedSale
                        ? " Guardar Cambios"
                        : esCotizacion
                        ? " Generar PDF"
                        : "Registrar Venta"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={closeModal}
                    className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 dark:border-dark-border shadow-sm px-6 py-3 bg-white dark:bg-dark-elevated text-base font-medium text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                  >
                    {esVentaCancelada ? "Cerrar" : "Cancelar"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
        );
      })()}

      {/* MODAL DE CANCELACIÓN - AGREGAR AQUÍ AL FINAL */}
      {showCancelModal && (
        <div className="fixed z-40 inset-0 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div
              className="fixed inset-0 transition-opacity"
              aria-hidden="true"
            >
              <div className="absolute inset-0 bg-gray-500 dark:bg-black opacity-75 dark:opacity-60"></div>
            </div>

            <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-2xl sm:w-full">
              <div className="bg-white dark:bg-dark-elevated px-6 pt-6 pb-4">
                <div className="flex justify-between items-center mb-6">
                  <h3 className="text-lg leading-6 font-medium text-red-900 dark:text-red-400">
                    Cancelar Venta #{ventaACancelar?.id_venta}
                  </h3>
                  <button
                    onClick={() => setShowCancelModal(false)}
                    className="text-gray-400 dark:text-dark-muted hover:text-gray-500 dark:hover:text-dark-subtle"
                  >
                    <svg
                      className="h-6 w-6"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M6 18L18 6M6 6l12 12"
                      />
                    </svg>
                  </button>
                </div>

                {ventaACancelar && (
                  <>
                    <div className="bg-gray-50 dark:bg-dark-surface border border-gray-200 dark:border-dark-border rounded-lg p-4 mb-6">
                      <h4 className="font-medium text-gray-900 dark:text-dark-text mb-3">
                        Información de la Venta
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                        <div>
                          <strong>Cliente:</strong>{" "}
                          {getClientName(ventaACancelar)}
                        </div>
                        <div>
                          <strong>Fecha:</strong>{" "}
                          {formatDate(ventaACancelar.fecha)}
                        </div>
                        <div>
                          <strong>Total:</strong> $
                          {formatTotal(ventaACancelar.total)}
                        </div>
                        <div>
                          <strong>Estado:</strong> {ventaACancelar.estado}
                        </div>
                      </div>
                      <div className="mt-2">
                        <strong>Productos:</strong>{" "}
                        {getProductsList(ventaACancelar)}
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                          Motivo de Cancelación *
                        </label>
                        <select
                          value={cancelacionForm.motivo_cancelacion}
                          onChange={(e) =>
                            setCancelacionForm((prev) => ({
                              ...prev,
                              motivo_cancelacion: e.target.value,
                            }))
                          }
                          className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-red-500 focus:border-red-500 sm:text-sm"
                        >
                          <option value="">Seleccionar motivo...</option>
                          {motivosCancelacion.map((motivo) => (
                            <option key={motivo.id} value={motivo.id}>
                              {motivo.descripcion}{" "}
                              {motivo.requiere_autorizacion ? "Bloqueado" : ""}
                            </option>
                          ))}
                        </select>
                      </div>

                      {cancelacionForm.motivo_cancelacion &&
                        motivosCancelacion.find(
                          (m) => m.id === cancelacionForm.motivo_cancelacion
                        )?.requiere_autorizacion &&
                        !isAdmin && (
                          <div className="p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-700 rounded-md">
                            <h3 className="text-sm font-medium text-yellow-800 dark:text-yellow-300">
                              Autorización Requerida
                            </h3>
                            <div className="mt-2">
                              <input
                                type="password"
                                placeholder="Contraseña de administrador"
                                value={cancelacionForm.password_autorizacion}
                                onChange={(e) =>
                                  setCancelacionForm((prev) => ({
                                    ...prev,
                                    password_autorizacion: e.target.value,
                                  }))
                                }
                                className="block w-full border border-yellow-300 dark:border-yellow-600 dark:bg-dark-input dark:text-dark-text rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-yellow-500 focus:border-yellow-500 sm:text-sm"
                              />
                            </div>
                          </div>
                        )}

                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                          Observaciones Adicionales
                        </label>
                        <textarea
                          rows={3}
                          value={cancelacionForm.observaciones_cancelacion}
                          onChange={(e) =>
                            setCancelacionForm((prev) => ({
                              ...prev,
                              observaciones_cancelacion: e.target.value,
                            }))
                          }
                          className="block w-full border border-gray-300 dark:border-dark-border dark:bg-dark-input dark:text-dark-text dark:placeholder-dark-muted rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-red-500 focus:border-red-500 sm:text-sm"
                          placeholder="Detalles adicionales sobre la cancelación (opcional)..."
                        />
                      </div>
                    </div>

                    <div className="mt-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 rounded-md">
                      <h3 className="text-sm font-medium text-red-800 dark:text-red-300">
                        Importante
                      </h3>
                      <div className="mt-2 text-sm text-red-700 dark:text-red-400">
                        <ul className="list-disc list-inside space-y-1">
                          <li>
                            La venta será marcada como{" "}
                            <strong>CANCELADA</strong>
                          </li>
                          <li>
                            El folio <strong>#{ventaACancelar.id_venta}</strong>{" "}
                            se mantendrá para auditoría
                          </li>
                          <li>
                            Esta acción <strong>NO se puede deshacer</strong>
                          </li>
                          <li>
                            Se guardará registro completo de la cancelación
                          </li>
                          <li>
                            La venta no será considerada en reportes de ventas
                          </li>
                        </ul>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="bg-gray-50 dark:bg-dark-surface px-6 py-4 sm:flex sm:flex-row-reverse">
                <button
                  onClick={cancelarVenta}
                  disabled={!cancelacionForm.motivo_cancelacion || loading}
                  className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-red-600 text-base font-medium text-white hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 sm:ml-3 sm:w-auto sm:text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? "Cancelando..." : "Confirmar Cancelación"}
                </button>
                <button
                  onClick={() => setShowCancelModal(false)}
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 dark:border-dark-border shadow-sm px-4 py-2 bg-white dark:bg-dark-elevated text-base font-medium text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 sm:mt-0 sm:w-auto sm:text-sm"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Facturación Global */}
      <FacturacionGlobalModal
        isOpen={showFacturacionGlobalModal}
        onClose={() => setShowFacturacionGlobalModal(false)}
        onFacturasGeneradas={() => {
          fetchVentas();
        }}
        idSucursal={isAdmin ? selectedSucursal : (user?.sucursal ? Number(user.sucursal) : null)}
      />


      {/* Modal de Cancelaciones - Ventas en Efectivo */}
      {showCancelacionesModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div
              className="fixed inset-0 bg-gray-500 dark:bg-black bg-opacity-75 dark:bg-opacity-60 transition-opacity"
              onClick={() => setShowCancelacionesModal(false)}
            ></div>

            <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-6xl sm:w-full">
              <div className="bg-white dark:bg-dark-elevated px-4 pt-5 pb-4 sm:p-6">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-medium text-gray-900 dark:text-dark-text">
                    Cancelaciones - Ventas en Efectivo del Mes
                  </h3>
                  <button
                    onClick={() => setShowCancelacionesModal(false)}
                    className="text-gray-400 dark:text-dark-muted hover:text-gray-500 dark:hover:text-dark-subtle"
                  >
                    <svg
                      className="h-6 w-6"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M6 18L18 6M6 6l12 12"
                      />
                    </svg>
                  </button>
                </div>

                {/* Toggle para filtrar por tipo de venta */}
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center space-x-4">
                    <span className="text-sm font-medium text-gray-700 dark:text-dark-subtle">Filtrar por:</span>
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => setConEfectosFiscales(true)}
                        className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                          conEfectosFiscales
                            ? 'bg-blue-600 text-white'
                            : 'bg-gray-200 dark:bg-dark-hover text-gray-700 dark:text-dark-subtle hover:bg-gray-300 dark:hover:bg-dark-border'
                        }`}
                      >
                        Con efectos fiscales (Tipo A)
                      </button>
                      <button
                        onClick={() => setConEfectosFiscales(false)}
                        className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                          !conEfectosFiscales
                            ? 'bg-blue-600 text-white'
                            : 'bg-gray-200 dark:bg-dark-hover text-gray-700 dark:text-dark-subtle hover:bg-gray-300 dark:hover:bg-dark-border'
                        }`}
                      >
                        Sin efectos fiscales (Tipo B)
                      </button>
                    </div>
                  </div>
                </div>

                {loadingVentasEfectivo ? (
                  <div className="text-center py-8">
                    <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-red-600"></div>
                    <p className="mt-2 text-sm text-gray-500 dark:text-dark-muted">Cargando ventas...</p>
                  </div>
                ) : (() => {
                  // Filtrar ventas según el toggle y solo mostrar cancelables (no facturadas/timbradas)
                  const ventasFiltradas = ventasEfectivo.filter(venta => {
                    const tipoVenta = (venta as any).tipo_venta;
                    const estaFacturada = (venta as any).cfdi_status === 'timbrado' && (venta as any).cfdi_uuid;
                    if (estaFacturada) return false;
                    if (conEfectosFiscales) {
                      return tipoVenta === 'A';
                    } else {
                      return tipoVenta === 'B' || tipoVenta === null;
                    }
                  });

                  return ventasFiltradas.length === 0 ? (
                    <div className="text-center py-8">
                      <p className="text-gray-500 dark:text-dark-muted">
                        No hay ventas en efectivo {conEfectosFiscales ? 'tipo A' : 'tipo B'} cancelables para el mes actual.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-gray-200 dark:divide-dark-border">
                        <thead className="bg-gray-50 dark:bg-dark-surface">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                              Folio
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                              Cliente
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                              Fecha
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                              Total
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                              Tipo
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                              Estado
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                              Sucursal
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                              Acciones
                            </th>
                          </tr>
                        </thead>
                        <tbody className="bg-white dark:bg-dark-elevated divide-y divide-gray-200 dark:divide-dark-border">
                          {ventasFiltradas.map((venta) => (
                          <tr key={venta.id_venta} className="hover:bg-gray-50 dark:hover:bg-dark-hover">
                            <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900 dark:text-dark-text">
                              {venta.folio || venta.id_venta}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900 dark:text-dark-text">
                              {getClientName(venta)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900 dark:text-dark-text">
                              {formatDate(venta.fecha)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-dark-text">
                              ${formatTotal(venta.total)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span
                                className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                                  (venta as any).tipo_venta === 'A'
                                    ? "bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300"
                                    : (venta as any).tipo_venta === 'B'
                                    ? "bg-purple-100 dark:bg-purple-900/30 text-purple-800 dark:text-purple-300"
                                    : "bg-gray-100 dark:bg-dark-surface text-gray-800 dark:text-dark-muted"
                                }`}
                              >
                                {(venta as any).tipo_venta === 'A' ? 'A (Con efectos)' : (venta as any).tipo_venta === 'B' ? 'B (Sin efectos)' : 'N/A'}
                              </span>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span
                                className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                                  venta.estado === "completada"
                                    ? "bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300"
                                    : venta.estado === "cancelada"
                                    ? "bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300"
                                    : venta.estado === "pendiente"
                                    ? "bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-300"
                                    : "bg-gray-100 dark:bg-dark-surface text-gray-800 dark:text-dark-muted"
                                }`}
                              >
                                {venta.estado}
                              </span>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900 dark:text-dark-text">
                              {venta.sucursal?.nombre || "N/A"}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-sm font-medium">
                              <div className="flex items-center space-x-2">
                                {venta.estado !== "cancelada" &&
                                  !((venta as any).cfdi_status === "timbrado" && (venta as any).cfdi_uuid) && (
                                  <button
                                    onClick={async () => {
                                      const tipoVenta = (venta as any).tipo_venta;
                                      const esTipoA = tipoVenta === 'A';
                                      
                                      if (esTipoA) {
                                        // Tipo A: Mostrar alerta sobre regreso de inventario
                                        const confirmado = await showConfirm(
                                          `Esta venta es tipo A (con efectos fiscales).\n\nIMPORTANTE: Al cancelar esta venta, los productos regresarán al inventario automáticamente.`,
                                          `¿Estás seguro de cancelar la venta ${venta.folio || venta.id_venta}?`
                                        );
                                        
                                        if (!confirmado) return;
                                      } else {
                                        // Tipo B: Mostrar alerta sobre que NO regresa inventario
                                        const confirmado = await showConfirm(
                                          `Esta venta es tipo B (sin efectos fiscales).\n\nIMPORTANTE: Al cancelar esta venta, los productos NO regresarán al inventario. Solo se cambiará el estado a "cancelada" y el tipo de venta a "B".`,
                                          `¿Estás seguro de cancelar la venta ${venta.folio || venta.id_venta}?`
                                        );
                                        
                                        if (!confirmado) return;
                                      }

                                      try {
                                        setLoadingVentasEfectivo(true);
                                          
                                          if (esTipoA) {
                                            // Tipo A: usar la ruta completa que regresa inventario
                                            setShowCancelacionesModal(false);
                                            abrirModalCancelacion(venta);
                                          } else {
                                            // Tipo B: usar la ruta simple que solo cambia estado
                                            await cancelarVentaSimple(venta.id_venta!);
                                            await showSuccess("Venta cancelada correctamente");
                                            // Recargar las ventas
                                            await cargarVentasEfectivo();
                                          }
                                        } catch (error: any) {
                                          await showError(error.message || "Error al cancelar la venta");
                                        } finally {
                                          setLoadingVentasEfectivo(false);
                                        }
                                    }}
                                    className="inline-flex items-center px-3 py-1.5 border border-red-300 dark:border-red-700 text-sm font-medium rounded-md text-red-700 dark:text-red-400 bg-white dark:bg-dark-elevated hover:bg-red-50 dark:hover:bg-red-900/20 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 disabled:cursor-not-allowed"
                                    disabled={loadingVentasEfectivo}
                                  >
                                    <svg
                                      className="w-4 h-4 mr-1.5"
                                      fill="none"
                                      stroke="currentColor"
                                      viewBox="0 0 24 24"
                                    >
                                      <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={2}
                                        d="M6 18L18 6M6 6l12 12"
                                      />
                                    </svg>
                                    Cancelar
                                  </button>
                                )}
                                
                                {venta.estado === "cancelada" && isAdmin && (() => {
                                  // Verificar que la venta sea del mes actual (usando zona horaria de México)
                                  const ahora = getDateMexico();
                                  const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
                                  const finMes = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0, 23, 59, 59);
                                  const fechaVenta = new Date(venta.fecha);
                                  const esDelMesActual = fechaVenta >= inicioMes && fechaVenta <= finMes;
                                  
                                  if (!esDelMesActual) return null;
                                  
                                  return (
                                    <button
                                      onClick={async () => {
                                        // Advertencia sobre lo delicado de cancelar/descancelar
                                        const advertencia = await showConfirm(
                                          `ADVERTENCIA IMPORTANTE\n\nCancelar y descancelar ventas es una operación DELICADA que puede afectar:\n\n• El inventario de productos\n• Los registros contables\n• La facturación fiscal\n• Los reportes financieros\n\nPor favor, REVISE BIEN antes de proceder. Asegúrese de que esta acción es necesaria y correcta.\n\n¿Desea continuar con la restauración de esta venta?`,
                                          `Restaurar Venta ${venta.folio || venta.id_venta}`
                                        );
                                        
                                        if (!advertencia) return;
                                        
                                        // Solicitar motivo de restauración
                                        const { value: motivo } = await Swal.fire({
                                          title: 'Motivo de restauración',
                                          input: 'text',
                                          inputLabel: 'Ingrese el motivo por el cual está restaurando esta venta',
                                          inputPlaceholder: 'Ej: Error al cancelar, venta válida, etc.',
                                          inputValidator: (value) => {
                                            if (!value) {
                                              return 'Debe ingresar un motivo de restauración';
                                            }
                                            return null;
                                          },
                                          showCancelButton: true,
                                          confirmButtonText: 'Restaurar',
                                          cancelButtonText: 'Cancelar',
                                          confirmButtonColor: '#10b981',
                                        });
                                        
                                        if (!motivo) return;
                                        
                                        try {
                                          setLoadingVentasEfectivo(true);
                                          await restaurarVenta(venta.id_venta!, motivo, user?.email || user?.nombre || 'Usuario');
                                          await showSuccess("Venta restaurada correctamente");
                                          // Recargar las ventas
                                          await cargarVentasEfectivo();
                                        } catch (error: any) {
                                          await showError(error.message || "Error al restaurar la venta");
                                        } finally {
                                          setLoadingVentasEfectivo(false);
                                        }
                                      }}
                                      className="inline-flex items-center px-3 py-1.5 border border-green-300 dark:border-green-700 text-sm font-medium rounded-md text-green-700 dark:text-green-400 bg-white dark:bg-dark-elevated hover:bg-green-50 dark:hover:bg-green-900/20 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50 disabled:cursor-not-allowed"
                                      disabled={loadingVentasEfectivo}
                                    >
                                      <svg
                                        className="w-4 h-4 mr-1.5"
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24"
                                      >
                                        <path
                                          strokeLinecap="round"
                                          strokeLinejoin="round"
                                          strokeWidth={2}
                                          d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                                        />
                                      </svg>
                                      Restaurar
                                    </button>
                                  );
                                })()}
                              </div>
                            </td>
                          </tr>
                        ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}

                <div className="mt-4 flex justify-end">
                  <button
                    onClick={() => setShowCancelacionesModal(false)}
                    className="px-4 py-2 border border-gray-300 dark:border-dark-border rounded-md shadow-sm text-sm font-medium text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modales de cascos eliminados */}

      {/* Modal de visualización de PDF de cotización */}
      {showCotizacionPdfModal && currentCotizacionData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white dark:bg-dark-elevated rounded-xl shadow-xl max-w-4xl w-full h-[80vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-dark-border">
              <div>
                <h3 className="text-sm font-medium text-slate-900 dark:text-dark-text">
                  Cotización{currentCotizacionData.folio ? ` #${currentCotizacionData.folio.toString().padStart(6, "0")}` : ''}
                </h3>
                <p className="text-xs text-slate-500 dark:text-dark-muted">
                  {typeof currentCotizacionData.cliente === 'string'
                    ? currentCotizacionData.cliente
                    : `${currentCotizacionData.cliente.nombre} ${currentCotizacionData.cliente.apellidos}`}
                </p>
              </div>
              <button
                onClick={closeCotizacionPdfModal}
                className="text-slate-500 dark:text-dark-muted hover:text-slate-700 dark:hover:text-dark-subtle text-sm"
              >
                Cerrar
              </button>
            </div>
            <div className="flex flex-col gap-2 px-6 py-3 border-b border-slate-200 dark:border-dark-border">
              <div className="flex items-center justify-between gap-3">
                <div className="flex gap-3">
                  <button
                    onClick={() => {
                      if (cotizacionPdfUrl) {
                        const printWindow = window.open(cotizacionPdfUrl, '_blank');
                        if (printWindow) {
                          printWindow.onload = () => {
                            printWindow.print();
                          };
                        }
                      }
                    }}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700 disabled:opacity-50"
                    disabled={!cotizacionPdfUrl}
                  >
                    Imprimir
                  </button>
                  <button
                    onClick={() => {
                      if (currentCotizacionData && cotizacionPdfUrl) {
                        const a = document.createElement('a');
                        a.href = cotizacionPdfUrl;
                        const nombreArchivo = `Cotizacion_${currentCotizacionData.folio?.toString().padStart(6, '0') || getDateMexico().getTime()}.pdf`;
                        a.download = nombreArchivo;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                      }
                    }}
                    className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
                    disabled={!cotizacionPdfUrl}
                  >
                    Descargar PDF
                  </button>
                </div>
              </div>
            </div>
            <div className="flex-1 bg-slate-50 dark:bg-dark-surface">
              {cotizacionPdfUrl ? (
                <iframe
                  src={cotizacionPdfUrl}
                  title="Vista previa Cotización PDF"
                  className="w-full h-full border-0"
                />
              ) : loadingCotizacionPdf ? (
                <div className="h-full flex items-center justify-center text-sm text-slate-500 dark:text-dark-muted">
                  Cargando vista previa del PDF...
                </div>
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-slate-500 dark:text-dark-muted">
                  No se pudo cargar automáticamente el PDF.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal visor de PDF para tickets */}
      {showTicketPdfModal && currentTicketData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white dark:bg-dark-elevated rounded-xl shadow-xl max-w-md w-full h-[80vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-dark-border">
              <div>
                <h3 className="text-lg font-semibold text-slate-800 dark:text-dark-text">Ticket de Venta</h3>
                <p className="text-xs text-slate-500 dark:text-dark-muted">
                  Folio: #{(currentTicketData.folio || currentTicketData.id_venta)?.toString().padStart(6, '0')}
                </p>
              </div>
              <button
                onClick={closeTicketPdfModal}
                className="text-slate-400 dark:text-dark-muted hover:text-slate-600 dark:hover:text-dark-subtle"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex flex-col gap-2 px-6 py-3 border-b border-slate-200 dark:border-dark-border">
              <button
                onClick={() => {
                  if (ticketPdfUrl) {
                    const iframe = document.createElement('iframe');
                    iframe.style.display = 'none';
                    iframe.src = ticketPdfUrl;
                    document.body.appendChild(iframe);
                    iframe.onload = () => {
                      iframe.contentWindow?.print();
                    };
                  }
                }}
                className="w-full px-4 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 disabled:opacity-50"
                disabled={!ticketPdfUrl}
              >
                Imprimir
              </button>
              <button
                onClick={() => {
                  if (ticketPdfUrl && currentTicketData) {
                    const a = document.createElement('a');
                    a.href = ticketPdfUrl;
                    a.download = `Ticket_${(currentTicketData.folio || currentTicketData.id_venta)?.toString().padStart(6, '0')}.pdf`;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                  }
                }}
                className="w-full px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
                disabled={!ticketPdfUrl}
              >
                Descargar PDF
              </button>
            </div>

            <div className="flex-1 bg-slate-50 dark:bg-dark-surface">
              {ticketPdfUrl ? (
                <iframe
                  src={ticketPdfUrl}
                  title="Vista previa Ticket PDF"
                  className="w-full h-full border-0"
                />
              ) : loadingTicketPdf ? (
                <div className="h-full flex items-center justify-center text-sm text-slate-500 dark:text-dark-muted">
                  Cargando vista previa del PDF...
                </div>
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-slate-500 dark:text-dark-muted">
                  No se pudo cargar automáticamente el PDF.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
