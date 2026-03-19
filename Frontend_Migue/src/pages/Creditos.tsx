import React, { useState, useEffect, useCallback } from "react";
import Swal from "sweetalert2";
import { useAuth } from "../hooks/useAuth";
import {
  Credito,
  EstadoCredito,
  ResumenCreditos,
  ESTADO_COLORS,
  ESTADO_LABELS,
  FiltrosCreditos
} from "../types/credito";
import {
  getCreditos,
  getResumenCreditos,
  actualizarVencidos,
  sincronizarVentasPendientes,
  formatCurrency,
  formatDateShort,
  calcularDiasVencimiento,
  getTextoVencimiento,
  getCreditoById
} from "../services/creditosService";
import { generarPDFCredito } from "../utils/creditoPdfGenerator";
import { getSucursales, Sucursal } from "../services/sucursalesService";
import api from "../config/api";
import RegistrarPagoModal from "../components/creditos/RegistrarPagoModal";
import AbonoMultipleModal from "../components/creditos/AbonoMultipleModal";
import AjusteCreditoModal from "../components/creditos/AjusteCreditoModal";
import CancelarCreditoModal from "../components/creditos/CancelarCreditoModal";
import CreditoDetalleModal from "../components/creditos/CreditoDetalleModal";
import AgingCarteraReport from "../components/creditos/AgingCarteraReport";
import FacturacionMultipleCreditosModal from "../components/creditos/FacturacionMultipleCreditosModal";

function Creditos() {
  const { user, isAdmin } = useAuth();
  const [creditos, setCreditos] = useState<Credito[]>([]);
  const [resumen, setResumen] = useState<ResumenCreditos | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [filtroEstado, setFiltroEstado] = useState<EstadoCredito | 'todos'>('todos');
  const [filtroVencidos, setFiltroVencidos] = useState(false);
  const [filtroSucursal, setFiltroSucursal] = useState<number | 'todas'>('todas');
  const [filtroFechaCreditoInicio, setFiltroFechaCreditoInicio] = useState<string>("");
  const [filtroFechaCreditoFin, setFiltroFechaCreditoFin] = useState<string>("");
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);

  // Helpers para presets de fecha (hora local del servidor/sistema)
  const ymdMexico = (d: Date = new Date()) =>
    d.toLocaleDateString('en-CA'); // YYYY-MM-DD

  const addDaysMexico = (ymd: string, days: number) => {
    const base = new Date(`${ymd}T12:00:00`);
    base.setDate(base.getDate() + days);
    return ymdMexico(base);
  };

  // Estados para modales
  const [showPagoModal, setShowPagoModal] = useState(false);
  const [showAbonoMultipleModal, setShowAbonoMultipleModal] = useState(false);
  const [showAjusteModal, setShowAjusteModal] = useState(false);
  const [showCancelarModal, setShowCancelarModal] = useState(false);
  const [showDetalleModal, setShowDetalleModal] = useState(false);
  const [showAgingReport, setShowAgingReport] = useState(false);
  const [showFacturacionMultiple, setShowFacturacionMultiple] = useState(false);
  const [creditoSeleccionado, setCreditoSeleccionado] = useState<Credito | null>(null);

  // Estados para modal de ticket PDF
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [ticketPdfUrl, setTicketPdfUrl] = useState<string | null>(null);
  const [loadingTicketPdf, setLoadingTicketPdf] = useState(false);
  const [currentCreditoTicket, setCurrentCreditoTicket] = useState<Credito | null>(null);

  // Estados para modal de facturación
  const [showClienteFacturaModal, setShowClienteFacturaModal] = useState(false);
  const [creditoParaFacturar, setCreditoParaFacturar] = useState<Credito | null>(null);
  const [clientesFactura, setClientesFactura] = useState<any[]>([]);
  const [loadingClientesFactura, setLoadingClientesFactura] = useState(false);
  const [filtroRFC, setFiltroRFC] = useState<string>("");
  const [clienteSeleccionado, setClienteSeleccionado] = useState<any | null>(null);

  // Cargar sucursales al montar
  useEffect(() => {
    const cargarSucursales = async () => {
      try {
        const data = await getSucursales();
        setSucursales(data.filter(s => s.activo));
      } catch (error) {
        console.error('Error al cargar sucursales:', error);
      }
    };
    if (isAdmin) {
      cargarSucursales();
    }
  }, [isAdmin]);

  const cargarCreditos = useCallback(async () => {
    try {
      setLoading(true);
      const filtros: FiltrosCreditos = {};

      if (filtroEstado !== 'todos') {
        filtros.estado = filtroEstado;
      }
      if (filtroVencidos) {
        filtros.vencidos = true;
      }
      if (filtroSucursal !== 'todas') {
        filtros.sucursal_id = filtroSucursal;
      }

      const [creditosData, resumenData] = await Promise.all([
        getCreditos(filtros),
        getResumenCreditos()
      ]);

      setCreditos(creditosData);
      setResumen(resumenData);
    } catch (error: any) {
      console.error("Error al cargar créditos:", error);
      await Swal.fire({
        icon: "error",
        title: "Error",
        text: error.message || "Error al cargar créditos",
      });
    } finally {
      setLoading(false);
    }
  }, [
    filtroEstado,
    filtroVencidos,
    filtroSucursal
  ]);

  useEffect(() => {
    cargarCreditos();
  }, [cargarCreditos]);

  const handleActualizarVencidos = async () => {
    try {
      const result = await Swal.fire({
        title: "Actualizar créditos vencidos",
        text: "Se actualizarán los estados de todos los créditos que hayan superado su fecha de vencimiento.",
        icon: "question",
        showCancelButton: true,
        confirmButtonColor: "#3085d6",
        cancelButtonColor: "#6b7280",
        confirmButtonText: "Actualizar",
        cancelButtonText: "Cancelar",
      });

      if (!result.isConfirmed) return;

      const response = await actualizarVencidos();

      await Swal.fire({
        icon: "success",
        title: "Actualización completada",
        text: `Se actualizaron ${response.actualizados} créditos vencidos`,
        timer: 2000,
        showConfirmButton: false,
      });

      cargarCreditos();
    } catch (error: any) {
      await Swal.fire({
        icon: "error",
        title: "Error",
        text: error.message || "Error al actualizar créditos vencidos",
      });
    }
  };

  const handleSincronizarVentas = async () => {
    try {
      const result = await Swal.fire({
        title: "Sincronizar ventas pendientes",
        html: `
          <p>Se crearán créditos para todas las ventas con estado "Pendiente" que aún no tengan un crédito asociado.</p>
          <div class="mt-4">
            <label class="block text-sm font-medium text-gray-700 mb-1">Días de plazo para vencimiento:</label>
            <input type="number" id="dias-plazo" class="swal2-input" value="30" min="1" max="365" style="width: 100px;">
          </div>
        `,
        icon: "question",
        showCancelButton: true,
        confirmButtonColor: "#10b981",
        cancelButtonColor: "#6b7280",
        confirmButtonText: "Sincronizar",
        cancelButtonText: "Cancelar",
        preConfirm: () => {
          const diasPlazo = (document.getElementById('dias-plazo') as HTMLInputElement)?.value;
          return parseInt(diasPlazo) || 30;
        }
      });

      if (!result.isConfirmed) return;

      const diasPlazo = result.value as number;
      const response = await sincronizarVentasPendientes(diasPlazo);

      let mensaje = `Ventas pendientes encontradas: ${response.total_ventas_pendientes}\n`;
      mensaje += `Créditos creados: ${response.creditos_creados}\n`;
      mensaje += `Ya existían: ${response.creditos_existentes}`;

      if (response.errores.length > 0) {
        mensaje += `\n\nErrores: ${response.errores.length}`;
      }

      await Swal.fire({
        icon: response.creditos_creados > 0 ? "success" : "info",
        title: "Sincronización completada",
        text: mensaje,
        confirmButtonColor: "#3085d6",
      });

      cargarCreditos();
    } catch (error: any) {
      await Swal.fire({
        icon: "error",
        title: "Error",
        text: error.message || "Error al sincronizar ventas pendientes",
      });
    }
  };

  const handleVerDetalle = (credito: Credito) => {
    setCreditoSeleccionado(credito);
    setShowDetalleModal(true);
  };

  const handleRegistrarPago = (credito: Credito) => {
    setCreditoSeleccionado(credito);
    setShowPagoModal(true);
  };

  const handleAbonoMultiple = (credito: Credito) => {
    setCreditoSeleccionado(credito);
    setShowAbonoMultipleModal(true);
  };

  const handleRegistrarAjuste = (credito: Credito) => {
    setCreditoSeleccionado(credito);
    setShowAjusteModal(true);
  };

  const handleCancelar = (credito: Credito) => {
    setCreditoSeleccionado(credito);
    setShowCancelarModal(true);
  };

  const handleVerTicket = async (credito: Credito) => {
    try {
      setLoadingTicketPdf(true);
      setShowTicketModal(true);

      // Obtener el credito completo con pagos si no los tiene
      let creditoCompleto = credito;
      if (!credito.pagos) {
        creditoCompleto = await getCreditoById(credito.id);
      }

      setCurrentCreditoTicket(creditoCompleto);

      // Generar el PDF (fecha de venta + fecha de impresión)
      const blob = generarPDFCredito({
        credito: creditoCompleto,
        fechaVenta: new Date(creditoCompleto.fecha_credito),
        fechaImpresion: new Date(),
        sucursalNombre: credito.ticket?.sucursal?.nombre,
      });

      // Crear URL del blob y mostrar en el modal
      const url = URL.createObjectURL(blob);
      setTicketPdfUrl(url);
    } catch (error: any) {
      console.error("Error al generar PDF:", error);
      await Swal.fire({
        icon: "error",
        title: "Error",
        text: "No se pudo generar el comprobante PDF",
      });
      setShowTicketModal(false);
    } finally {
      setLoadingTicketPdf(false);
    }
  };

  const closeTicketModal = () => {
    setShowTicketModal(false);
    setCurrentCreditoTicket(null);
    if (ticketPdfUrl) {
      URL.revokeObjectURL(ticketPdfUrl);
      setTicketPdfUrl(null);
    }
  };

  const handleCloseModals = () => {
    setShowPagoModal(false);
    setShowAbonoMultipleModal(false);
    setShowAjusteModal(false);
    setShowCancelarModal(false);
    setShowDetalleModal(false);
    setCreditoSeleccionado(null);
  };

  const handleSuccess = () => {
    handleCloseModals();
    cargarCreditos();
  };

  // ===================== FUNCIONES DE FACTURACIÓN =====================

  // Función para verificar si un crédito ya está facturado (timbrado)
  const isFacturada = (credito: Credito): boolean => {
    return credito.ticket?.cfdi_status === 'timbrado' || !!credito.ticket?.cfdi_uuid;
  };

  // Función para verificar si se puede facturar un crédito
  const canGenerateFactura = (credito: Credito): boolean => {
    // No se pueden facturar créditos cancelados
    if (credito.estado === EstadoCredito.CANCELADO) {
      return false;
    }

    // No se puede facturar si ya está timbrada
    if (isFacturada(credito)) {
      return false;
    }

    // Verificar que tenga ticket asociado
    if (!credito.ticket_id) {
      return false;
    }

    // Verificar que tenga cliente con RFC
    if (!credito.cliente?.rfc) {
      return false;
    }

    return true;
  };

  // Función para verificar si se debe mostrar el botón de facturar
  const shouldShowFacturarButton = (credito: Credito): boolean => {
    // No mostrar para cancelados
    if (credito.estado === EstadoCredito.CANCELADO) {
      return false;
    }

    // Verificar que tenga ticket asociado
    if (!credito.ticket_id) {
      return false;
    }

    // Verificar que tenga cliente con RFC
    if (!credito.cliente?.rfc) {
      return false;
    }

    return true;
  };

  // Función para manejar el click en Facturar
  const handleFacturar = async (credito: Credito) => {
    try {
      if (!canGenerateFactura(credito)) {
        await Swal.fire({
          icon: "warning",
          title: "No se puede facturar",
          text: "Este crédito no cumple los requisitos para facturación.",
        });
        return;
      }

      if (!credito.cliente?.rfc) {
        await Swal.fire({
          icon: "error",
          title: "Error",
          text: "El cliente no tiene un RFC válido.",
        });
        return;
      }

      // Abrir modal de verificación de clientes
      setCreditoParaFacturar(credito);
      setFiltroRFC(credito.cliente.rfc);
      setClienteSeleccionado(null);
      setShowClienteFacturaModal(true);

      // Cargar cliente de Factura.com por RFC exacto
      await cargarClientesFactura(credito.cliente.rfc);
    } catch (error: any) {
      console.error("Error al preparar facturación:", error);
      await Swal.fire({
        icon: "error",
        title: "Error",
        text: "Error al preparar la facturación. Intenta nuevamente.",
      });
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

      // Verificar respuesta
      const isSuccess = response.data &&
                       (response.data.response === 'success' || response.data.status === 'success');

      if (isSuccess) {
        const cliente = response.data.data || response.data.Data || response.data.cliente;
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
    if (!creditoParaFacturar) return;

    const clienteCredito = creditoParaFacturar.cliente;

    if (!clienteCredito || !clienteCredito.id_cliente) {
      await Swal.fire({
        icon: "error",
        title: "Error",
        text: "No se puede sincronizar: información del cliente incompleta.",
      });
      return;
    }

    try {
      await Swal.fire({
        title: "Sincronizando cliente...",
        text: "Por favor espera",
        icon: "info",
        allowOutsideClick: false,
        showConfirmButton: false,
        didOpen: () => Swal.showLoading()
      });

      const clienteData = {
        rfc: clienteCredito.rfc,
        razons: `${clienteCredito.nombre} ${clienteCredito.apellidos}`.trim(),
        nombre: clienteCredito.nombre,
        apellidos: clienteCredito.apellidos,
        email: clienteCredito.email || '',
        telefono: clienteCredito.telefono || '',
        calle: clienteCredito.direccion || 'Sin especificar',
        numero_exterior: 'S/N',
        numero_interior: '',
        colonia: 'Centro',
        codpos: '29070',
        ciudad: 'Tuxtla Gutiérrez',
        delegacion: 'Tuxtla Gutiérrez',
        estado: 'Chiapas',
        pais: 'MEX',
        usocfdi: 'G03',
        regimen: '616'
      };

      const response = await api.post('/cfdi/sincronizar-cliente', {
        clienteData: clienteData
      });

      const isSuccess = response.data &&
                       (response.data.response === 'success' || response.data.status === 'success');

      if (isSuccess) {
        const cliente = response.data.cliente || response.data.data || response.data.Data;
        const uid = cliente?.UID || cliente?.uid || response.data.uid || response.data.UID;

        Swal.close();
        await Swal.fire({
          icon: "success",
          title: "Sincronización Exitosa",
          text: `Cliente sincronizado exitosamente. UID: ${uid}`,
        });

        if (cliente) {
          setClientesFactura([cliente]);
        } else {
          await cargarClientesFactura(clienteCredito.rfc);
        }
      } else {
        Swal.close();
        await Swal.fire({
          icon: "error",
          title: "Error",
          text: response.data?.message || "Error al sincronizar el cliente",
        });
      }
    } catch (error: any) {
      console.error("Error al sincronizar cliente:", error);
      Swal.close();
      await Swal.fire({
        icon: "error",
        title: "Error",
        text: error.response?.data?.message || error.message || "Error al sincronizar el cliente",
      });
    }
  };

  // Función para crear cliente en Factura.com
  const crearClienteFactura = async () => {
    if (!creditoParaFacturar) return;

    const clienteCredito = creditoParaFacturar.cliente;

    if (!clienteCredito || !clienteCredito.rfc) {
      await Swal.fire({
        icon: "error",
        title: "Error",
        text: "No se puede crear: el cliente no tiene RFC.",
      });
      return;
    }

    try {
      await Swal.fire({
        title: "Creando cliente...",
        text: "Por favor espera",
        icon: "info",
        allowOutsideClick: false,
        showConfirmButton: false,
        didOpen: () => Swal.showLoading()
      });

      const clienteData = {
        razons: `${clienteCredito.nombre} ${clienteCredito.apellidos}`.trim(),
        rfc: clienteCredito.rfc.toUpperCase(),
        regimen: '616',
        nombre: clienteCredito.nombre,
        apellidos: clienteCredito.apellidos,
        email: clienteCredito.email || '',
        telefono: clienteCredito.telefono || '',
        calle: clienteCredito.direccion || 'Sin especificar',
        numero: 'S/N',
        interior: '',
        colonia: 'Centro',
        codpos: '29070',
        ciudad: 'Tuxtla Gutiérrez',
        delegacion: 'Tuxtla Gutiérrez',
        estado: 'Chiapas',
        pais: 'MEX',
        usocfdi: 'G03'
      };

      const response = await api.post('/facturacion/clientes/crear', {
        clienteData
      });

      const isSuccess = response.data &&
                       (response.data.response === 'success' || response.data.status === 'success');

      if (isSuccess) {
        const clienteCreado = response.data.data || response.data.Data || response.data.cliente;
        const uid = clienteCreado?.UID || clienteCreado?.uid || response.data.UID || response.data.uid;

        Swal.close();
        await Swal.fire({
          icon: "success",
          title: "Cliente Creado",
          text: `Cliente creado exitosamente en Factura.com. UID: ${uid}`,
        });

        if (clienteCreado) {
          setClientesFactura([clienteCreado]);
        } else {
          await cargarClientesFactura(clienteCredito.rfc);
        }
      } else {
        Swal.close();
        await Swal.fire({
          icon: "error",
          title: "Error",
          text: response.data?.message || "Error al crear el cliente",
        });
      }
    } catch (error: any) {
      console.error("Error al crear cliente:", error);
      Swal.close();
      await Swal.fire({
        icon: "error",
        title: "Error",
        text: error.response?.data?.message || error.message || "Error al crear el cliente",
      });
    }
  };

  // Función para proceder con la facturación
  const procederConFacturacion = async () => {
    if (!creditoParaFacturar) return;

    const clienteUIDParaFacturar = clienteSeleccionado
      ? (clienteSeleccionado.UID || clienteSeleccionado.uid)
      : null;

    try {
      setShowClienteFacturaModal(false);

      Swal.fire({
        title: 'Procesando facturación...',
        text: 'Por favor espera, esto puede tardar unos momentos',
        icon: 'info',
        allowOutsideClick: false,
        allowEscapeKey: false,
        showConfirmButton: false,
        didOpen: () => Swal.showLoading()
      });

      // Usar el ticket_id del crédito para facturar la venta asociada
      const response = await api.post(`/ventas/${creditoParaFacturar.ticket_id}/facturar`, {
        clienteUID: clienteUIDParaFacturar || undefined,
      });

      Swal.close();

      if (response.data && response.data.response === 'success') {
        await cargarCreditos();

        await Swal.fire({
          icon: "success",
          title: "Facturación Exitosa",
          text: "Factura generada exitosamente. La venta ha sido actualizada con los datos de facturación.",
        });
      } else {
        let mensaje = "Error desconocido al generar la factura";
        if (response.data?.message) {
          mensaje = typeof response.data.message === 'object'
            ? JSON.stringify(response.data.message, null, 2)
            : String(response.data.message);
        }
        await Swal.fire({
          icon: "error",
          title: "Error",
          text: mensaje,
        });
      }
    } catch (error: any) {
      Swal.close();
      console.error("Error al facturar:", error);

      let mensajeError = "Error al facturar.";
      if (error.response?.data?.message) {
        mensajeError = typeof error.response.data.message === 'object'
          ? JSON.stringify(error.response.data.message, null, 2)
          : String(error.response.data.message);
      }

      await Swal.fire({
        icon: "error",
        title: "Error",
        text: mensajeError,
      });
    } finally {
      setCreditoParaFacturar(null);
    }
  };

  // Función para cerrar el modal de facturación
  const closeFacturaModal = () => {
    setShowClienteFacturaModal(false);
    setCreditoParaFacturar(null);
    setClientesFactura([]);
    setFiltroRFC("");
    setClienteSeleccionado(null);
  };

  // ===================== FIN FUNCIONES DE FACTURACIÓN =====================

  // Filtrar créditos por búsqueda
  const creditosFiltrados = creditos.filter((credito) => {
    const searchLower = searchTerm.toLowerCase();
    const clienteNombre = `${credito.cliente?.nombre || ''} ${credito.cliente?.apellidos || ''}`.toLowerCase();
    const clienteRfc = credito.cliente?.rfc?.toLowerCase() || '';
    const ticketFolio = credito.ticket?.folio?.toLowerCase() || '';

    // Filtro de fechas (solo FRONT): rango de fecha_credito
    const fechaCreditoYmd = (credito.fecha_credito || '').toString().split('T')[0];
    if (filtroFechaCreditoInicio && fechaCreditoYmd && fechaCreditoYmd < filtroFechaCreditoInicio) {
      return false;
    }
    if (filtroFechaCreditoFin && fechaCreditoYmd && fechaCreditoYmd > filtroFechaCreditoFin) {
      return false;
    }

    return (
      clienteNombre.includes(searchLower) ||
      clienteRfc.includes(searchLower) ||
      ticketFolio.includes(searchLower) ||
      credito.id.toString().includes(searchLower)
    );
  });

  // Ordenación de la tabla de créditos (misma lógica que Ventas para Ticket: guión → número; sin guión al final)
  const [tableSortBy, setTableSortBy] = useState<'ticket' | null>(null);
  const [tableSortOrder, setTableSortOrder] = useState<'asc' | 'desc'>('desc');

  const getTicketDisplay = (credito: Credito) =>
    credito.ticket?.folio ?? String(credito.ticket_id);

  const sortedCreditosList = React.useMemo(() => {
    const list = [...creditosFiltrados];
    if (tableSortBy !== 'ticket') return list;
    const ticketInfo = (c: Credito): { hasHyphen: boolean; num: number } => {
      const raw = getTicketDisplay(c);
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
    list.sort((a, b) => {
      const infoA = ticketInfo(a);
      const infoB = ticketInfo(b);
      if (infoA.hasHyphen && !infoB.hasHyphen) return -1;
      if (!infoA.hasHyphen && infoB.hasHyphen) return 1;
      if (!infoA.hasHyphen && !infoB.hasHyphen) {
        return tableSortOrder === 'asc' ? infoA.num - infoB.num : infoB.num - infoA.num;
      }
      return tableSortOrder === 'asc' ? infoA.num - infoB.num : infoB.num - infoA.num;
    });
    return list;
  }, [creditosFiltrados, tableSortBy, tableSortOrder]);

  const handleCreditoTableSort = (column: 'ticket') => {
    if (tableSortBy === column) {
      setTableSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setTableSortBy(column);
      setTableSortOrder('desc');
    }
  };

  const SortIcon = ({ column }: { column: 'ticket' }) => {
    if (tableSortBy !== column) return <span className="text-gray-400 ml-0.5">↕</span>;
    return tableSortOrder === 'asc' ? <span className="text-indigo-600 ml-0.5">↑</span> : <span className="text-indigo-600 ml-0.5">↓</span>;
  };

  const getEstadoBadge = (estado: EstadoCredito) => {
    const colors = ESTADO_COLORS[estado];
    return (
      <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${colors.bg} ${colors.text}`}>
        {ESTADO_LABELS[estado]}
      </span>
    );
  };

  const getVencimientoIndicator = (credito: Credito) => {
    if (credito.estado === EstadoCredito.LIQUIDADO || credito.estado === EstadoCredito.CANCELADO) {
      return null;
    }

    const dias = calcularDiasVencimiento(credito.fecha_vencimiento);

    if (dias < 0) {
      return (
        <span className="text-xs text-red-600 font-medium flex items-center gap-1">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          {getTextoVencimiento(credito.fecha_vencimiento)}
        </span>
      );
    } else if (dias <= 7) {
      return (
        <span className="text-xs text-yellow-600 font-medium flex items-center gap-1">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          {getTextoVencimiento(credito.fecha_vencimiento)}
        </span>
      );
    }

    return (
      <span className="text-xs text-gray-500">
        {getTextoVencimiento(credito.fecha_vencimiento)}
      </span>
    );
  };

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 dark:text-dark-text">Créditos</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted">
            Gestión de créditos y cuentas por cobrar
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => setShowFacturacionMultiple(true)}
            className="inline-flex items-center px-4 py-2 border border-purple-300 text-sm font-medium rounded-md text-purple-700 bg-purple-50 hover:bg-purple-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500"
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Facturación Múltiple
          </button>
          <button
            onClick={() => setShowAgingReport(true)}
            className="inline-flex items-center px-4 py-2 border border-indigo-300 text-sm font-medium rounded-md text-indigo-700 bg-indigo-50 hover:bg-indigo-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            Antigüedad de saldos
          </button>
          <button
            onClick={handleSincronizarVentas}
            disabled={loading}
            className="inline-flex items-center px-4 py-2 border border-green-300 text-sm font-medium rounded-md text-green-700 bg-green-50 hover:bg-green-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50"
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Sincronizar Ventas
          </button>
          <button
            onClick={handleActualizarVencidos}
            disabled={loading}
            className="inline-flex items-center px-4 py-2 border border-yellow-300 text-sm font-medium rounded-md text-yellow-700 bg-yellow-50 hover:bg-yellow-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-yellow-500 disabled:opacity-50"
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Actualizar Vencidos
          </button>
          <button
            onClick={cargarCreditos}
            disabled={loading}
            className="inline-flex items-center px-4 py-2 border border-gray-300 dark:border-dark-border text-sm font-medium rounded-md text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Actualizar
          </button>
        </div>
      </div>

      {/* Estadísticas */}
      {resumen && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <div className="bg-white dark:bg-dark-elevated overflow-hidden shadow dark:shadow-black/30 rounded-lg">
            <div className="p-4">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <svg className="h-6 w-6 text-gray-400 dark:text-dark-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
                <div className="ml-4">
                  <dt className="text-xs font-medium text-gray-500 dark:text-dark-muted truncate">Total</dt>
                  <dd className="text-lg font-semibold text-gray-900 dark:text-dark-text">{resumen.total_creditos}</dd>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-dark-elevated overflow-hidden shadow dark:shadow-black/30 rounded-lg">
            <div className="p-4">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <svg className="h-6 w-6 text-yellow-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div className="ml-4">
                  <dt className="text-xs font-medium text-gray-500 dark:text-dark-muted truncate">Pendientes</dt>
                  <dd className="text-lg font-semibold text-yellow-600">{resumen.total_pendiente}</dd>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-dark-elevated overflow-hidden shadow dark:shadow-black/30 rounded-lg">
            <div className="p-4">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <svg className="h-6 w-6 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                </div>
                <div className="ml-4">
                  <dt className="text-xs font-medium text-gray-500 dark:text-dark-muted truncate">Parciales</dt>
                  <dd className="text-lg font-semibold text-blue-600">{resumen.total_parcial}</dd>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-dark-elevated overflow-hidden shadow dark:shadow-black/30 rounded-lg">
            <div className="p-4">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <svg className="h-6 w-6 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <div className="ml-4">
                  <dt className="text-xs font-medium text-gray-500 dark:text-dark-muted truncate">Vencidos</dt>
                  <dd className="text-lg font-semibold text-red-600">{resumen.total_vencido}</dd>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-dark-elevated overflow-hidden shadow dark:shadow-black/30 rounded-lg">
            <div className="p-4">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <svg className="h-6 w-6 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div className="ml-4">
                  <dt className="text-xs font-medium text-gray-500 dark:text-dark-muted truncate">Liquidados</dt>
                  <dd className="text-lg font-semibold text-green-600">{resumen.total_liquidado}</dd>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-dark-elevated overflow-hidden shadow dark:shadow-black/30 rounded-lg">
            <div className="p-4">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <svg className="h-6 w-6 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div className="ml-4">
                  <dt className="text-xs font-medium text-gray-500 dark:text-dark-muted truncate">Por cobrar</dt>
                  <dd className="text-sm font-semibold text-indigo-600">{formatCurrency(resumen.monto_saldo)}</dd>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Filtros y búsqueda */}
      <div className="flex flex-col gap-3">
        <div className="relative">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="block w-full pl-10 pr-3 py-2 border border-gray-300 dark:border-dark-border rounded-md leading-5 bg-white dark:bg-dark-input placeholder-gray-500 dark:placeholder-dark-muted focus:outline-none focus:placeholder-gray-400 focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm dark:text-dark-text"
            placeholder="Buscar por cliente, RFC o folio de ticket..."
          />
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <svg className="h-5 w-5 text-gray-400 dark:text-dark-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
        </div>

        {/* Filtros (segundo renglón) */}
        <div className="flex flex-wrap gap-2 items-center">
          {/* Filtro de sucursal - solo para admin */}
          {isAdmin && sucursales.length > 0 && (
            <select
              value={filtroSucursal}
              onChange={(e) => setFiltroSucursal(e.target.value === 'todas' ? 'todas' : Number(e.target.value))}
              className="px-3 py-2 text-sm font-medium rounded-md border border-gray-300 dark:border-dark-border bg-white dark:bg-dark-input text-gray-700 dark:text-dark-text focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500"
            >
              <option value="todas">Todas las sucursales</option>
              {sucursales.map((sucursal) => (
                <option key={sucursal.id_sucursal} value={sucursal.id_sucursal}>
                  {sucursal.nombre}
                </option>
              ))}
            </select>
          )}

          <select
            value={filtroEstado}
            onChange={(e) => setFiltroEstado(e.target.value === 'todos' ? 'todos' : e.target.value as EstadoCredito)}
            className="px-3 py-2 text-sm font-medium rounded-md border border-gray-300 dark:border-dark-border bg-white dark:bg-dark-input text-gray-700 dark:text-dark-text focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500"
          >
            <option value="todos">Todos los estados</option>
            {Object.values(EstadoCredito).map((estado) => (
              <option key={estado} value={estado}>
                {ESTADO_LABELS[estado]}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center px-3 py-2 text-sm font-medium rounded-md border border-gray-300 dark:border-dark-border bg-white dark:bg-dark-elevated text-gray-700 dark:text-dark-subtle cursor-pointer hover:bg-gray-50 dark:hover:bg-dark-hover">
            <input
              type="checkbox"
              checked={filtroVencidos}
              onChange={(e) => setFiltroVencidos(e.target.checked)}
              className="mr-2 h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-gray-300 rounded"
            />
            Solo Vencidos
          </label>

          {/* Filtros de fecha (rango) */}
          <div className="flex flex-wrap gap-2 items-end">
            <div className="flex flex-col">
              <span className="text-[11px] font-medium text-gray-500 dark:text-dark-muted">Rango rápido</span>
              <select
                defaultValue=""
                onChange={(e) => {
                  const v = e.target.value;
                  const hoy = ymdMexico();
                  if (!v) return; // Personalizado (no cambia fechas)
                  if (v === "hoy") {
                    setFiltroFechaCreditoInicio(hoy);
                    setFiltroFechaCreditoFin(hoy);
                    return;
                  }
                  if (v === "ultimos_7") {
                    setFiltroFechaCreditoInicio(addDaysMexico(hoy, -6));
                    setFiltroFechaCreditoFin(hoy);
                    return;
                  }
                  if (v === "ultimos_30") {
                    setFiltroFechaCreditoInicio(addDaysMexico(hoy, -29));
                    setFiltroFechaCreditoFin(hoy);
                    return;
                  }
                }}
                className="px-3 py-2 text-sm rounded-md border border-gray-300 dark:border-dark-border bg-white dark:bg-dark-input text-gray-700 dark:text-dark-text focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500"
              >
                <option value="">Personalizado</option>
                <option value="hoy">Hoy</option>
                <option value="ultimos_7">Últimos 7 días</option>
                <option value="ultimos_30">Últimos 30 días</option>
              </select>
            </div>
            <div className="flex flex-col">
              <span className="text-[11px] font-medium text-gray-500 dark:text-dark-muted">Fecha crédito (desde)</span>
              <input
                type="date"
                value={filtroFechaCreditoInicio}
                onChange={(e) => setFiltroFechaCreditoInicio(e.target.value)}
                className="px-3 py-2 text-sm rounded-md border border-gray-300 dark:border-dark-border bg-white dark:bg-dark-input text-gray-700 dark:text-dark-text focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>
            <div className="flex flex-col">
              <span className="text-[11px] font-medium text-gray-500 dark:text-dark-muted">Fecha crédito (hasta)</span>
              <input
                type="date"
                value={filtroFechaCreditoFin}
                onChange={(e) => setFiltroFechaCreditoFin(e.target.value)}
                className="px-3 py-2 text-sm rounded-md border border-gray-300 dark:border-dark-border bg-white dark:bg-dark-input text-gray-700 dark:text-dark-text focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>
            {(filtroFechaCreditoInicio || filtroFechaCreditoFin) && (
              <button
                type="button"
                onClick={() => {
                  setFiltroFechaCreditoInicio("");
                  setFiltroFechaCreditoFin("");
                }}
                className="px-3 py-2 text-sm font-medium rounded-md border border-gray-300 dark:border-dark-border bg-white dark:bg-dark-elevated text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover"
              >
                Limpiar fechas
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tabla de créditos */}
      <div className="bg-white dark:bg-dark-elevated shadow dark:shadow-black/30 overflow-hidden sm:rounded-lg">
        {loading ? (
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
            <p className="mt-4 text-sm text-gray-500 dark:text-dark-muted">Cargando créditos...</p>
          </div>
        ) : creditosFiltrados.length === 0 ? (
          <div className="text-center py-12">
            <svg className="mx-auto h-12 w-12 text-gray-400 dark:text-dark-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <h3 className="mt-2 text-sm font-medium text-gray-900 dark:text-dark-text">
              {searchTerm || filtroEstado !== 'todos' ? "No se encontraron resultados" : "No hay créditos"}
            </h3>
            <p className="mt-1 text-sm text-gray-500 dark:text-dark-muted">
              {searchTerm || filtroEstado !== 'todos'
                ? "Intenta con otro término de búsqueda o filtro"
                : "Los créditos aparecerán aquí cuando se generen desde ventas"}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto overflow-hidden">
            <table className="w-full divide-y divide-gray-200 dark:divide-dark-border" style={{ tableLayout: 'auto' }}>
              <thead className="bg-gray-50 dark:bg-dark-surface">
                <tr>
                  <th scope="col" className="w-24 min-w-[5rem] max-w-[8rem] py-2.5 sm:py-3 pl-3 sm:pl-4 pr-2 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                    <button type="button" onClick={() => handleCreditoTableSort('ticket')} className="inline-flex items-center hover:text-indigo-600 focus:outline-none">
                      Ticket <SortIcon column="ticket" />
                    </button>
                  </th>
                  <th scope="col" className="min-w-[7rem] max-w-[12rem] py-2.5 sm:py-3 pl-2 pr-2 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                    Cliente
                  </th>
                  <th scope="col" className="min-w-[7rem] max-w-[12rem] py-2.5 sm:py-3 pl-2 pr-2 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                    Detalle
                  </th>
                  <th scope="col" className="w-20 min-w-[4rem] max-w-[5rem] py-2.5 sm:py-3 pl-2 pr-2 text-right text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                    Total
                  </th>
                  <th scope="col" className="w-20 min-w-[4rem] max-w-[5rem] py-2.5 sm:py-3 pl-2 pr-2 text-right text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                    Saldo
                  </th>
                  <th scope="col" className="w-24 min-w-[5rem] max-w-[6rem] py-2.5 sm:py-3 pl-2 pr-2 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                    Estado
                  </th>
                  <th scope="col" className="w-24 min-w-[5rem] max-w-[5.5rem] py-2.5 sm:py-3 pl-2 pr-2 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider hidden md:table-cell">
                    Fecha crédito
                  </th>
                  <th scope="col" className="w-24 min-w-[5rem] max-w-[5.5rem] py-2.5 sm:py-3 pl-2 pr-2 text-left text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider hidden md:table-cell">
                    Vencimiento
                  </th>
                  <th scope="col" className="relative min-w-[10rem] w-48 py-2.5 sm:py-3 pl-2 pr-3 sm:pr-4 text-right text-xs font-medium text-gray-500 dark:text-dark-muted uppercase tracking-wider">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-dark-elevated divide-y divide-gray-200 dark:divide-dark-border">
                {sortedCreditosList.map((credito) => (
                  <tr key={credito.id} className="hover:bg-gray-50 dark:hover:bg-dark-hover">
                    <td className="py-3 sm:py-4 pl-3 sm:pl-4 pr-2 text-sm font-medium text-gray-900 dark:text-dark-text w-24 min-w-0 max-w-[8rem]">
                      <span className="text-xs text-green-600 font-mono truncate block" title={getTicketDisplay(credito)}>
                        #{getTicketDisplay(credito)}
                      </span>
                    </td>
                    <td className="py-3 sm:py-4 pl-2 pr-2 min-w-0 max-w-[12rem]">
                      <div className="text-sm font-medium text-gray-900 dark:text-dark-text truncate" title={`${credito.cliente?.nombre || ''} ${credito.cliente?.apellidos || ''}`.trim()}>
                        {credito.cliente?.nombre} {credito.cliente?.apellidos}
                      </div>
                      <div className="text-xs text-gray-500 dark:text-dark-muted truncate" title={credito.cliente?.rfc || 'Sin RFC'}>
                        {credito.cliente?.rfc || 'Sin RFC'}
                      </div>
                      {credito.ticket?.observaciones && (
                        <div className="text-xs text-blue-600 mt-0.5 truncate max-w-full" title={credito.ticket.observaciones}>
                          {credito.ticket.observaciones}
                        </div>
                      )}
                    </td>
                    <td className="py-3 sm:py-4 pl-2 pr-2 min-w-0 max-w-[12rem]">
                      <div className="text-sm text-gray-900 dark:text-dark-text truncate" title={`#${credito.ticket_id}${credito.ticket?.folio ? ` (${credito.ticket.folio})` : ''}`}>
                        #{credito.ticket_id}
                        {credito.ticket?.folio && (
                          <span className="text-gray-500 dark:text-dark-muted ml-1">({credito.ticket.folio})</span>
                        )}
                      </div>
                      {credito.ticket?.detalles && credito.ticket.detalles.length > 0 && (
                        <div className="mt-0.5 text-xs text-gray-500 dark:text-dark-muted min-w-0">
                          {credito.ticket.detalles.slice(0, 2).map((detalle, idx) => (
                            <div key={detalle.id_detalle || idx} className="truncate" title={`${detalle.cantidad}x ${detalle.producto?.nombre || 'Producto'}`}>
                              • {detalle.cantidad}x {detalle.producto?.nombre || 'Producto'}
                            </div>
                          ))}
                          {credito.ticket.detalles.length > 2 && (
                            <div className="text-gray-400 dark:text-dark-muted italic text-[11px]">
                              +{credito.ticket.detalles.length - 2} más...
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 sm:py-4 pl-2 pr-2 text-sm text-gray-900 dark:text-dark-text text-right whitespace-nowrap w-20 min-w-[4rem] max-w-[5rem]">
                      {formatCurrency(Number(credito.total))}
                    </td>
                    <td className="py-3 sm:py-4 pl-2 pr-2 text-right whitespace-nowrap w-20 min-w-[4rem] max-w-[5rem]">
                      <span className={`text-sm font-semibold ${Number(credito.saldo) > 0 ? 'text-red-600' : 'text-green-600'}`}>
                        {formatCurrency(Number(credito.saldo))}
                      </span>
                    </td>
                    <td className="py-3 sm:py-4 pl-2 pr-2 w-24 min-w-0 max-w-[6rem]">
                      {getEstadoBadge(credito.estado)}
                    </td>
                    <td className="py-3 sm:py-4 pl-2 pr-2 text-sm text-gray-900 dark:text-dark-text hidden md:table-cell max-w-[5.5rem]">
                      <div className="truncate" title={formatDateShort(credito.fecha_credito)}>
                        {formatDateShort(credito.fecha_credito)}
                      </div>
                    </td>
                    <td className="py-3 sm:py-4 pl-2 pr-2 hidden md:table-cell max-w-[5.5rem]">
                      <div className="text-sm text-gray-900 dark:text-dark-text truncate" title={formatDateShort(credito.fecha_vencimiento)}>
                        {formatDateShort(credito.fecha_vencimiento)}
                      </div>
                      {getVencimientoIndicator(credito)}
                    </td>
                    <td className="py-3 sm:py-4 pl-2 pr-3 sm:pr-4 text-right text-sm font-medium min-w-0">
                      <div className="flex flex-wrap gap-1 sm:gap-2 justify-end items-center">
                        <button
                          onClick={() => handleVerTicket(credito)}
                          className="inline-flex items-center px-2 sm:px-3 py-1.5 sm:py-2 min-h-[44px] sm:min-h-0 border border-gray-300 dark:border-dark-border text-xs font-medium rounded-md text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                          title="Ver comprobante de crédito"
                        >
                          <svg className="w-4 h-4 sm:w-3.5 sm:h-3.5 sm:mr-1 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                          <span className="hidden sm:inline">Ticket</span>
                        </button>
                        <button
                          onClick={() => handleVerDetalle(credito)}
                          className="inline-flex items-center px-2 sm:px-3 py-1.5 sm:py-2 min-h-[44px] sm:min-h-0 border border-gray-300 dark:border-dark-border text-xs font-medium rounded-md text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                          title="Ver detalle del crédito"
                        >
                          <svg className="w-4 h-4 sm:w-3.5 sm:h-3.5 sm:mr-1 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                          </svg>
                          <span className="hidden sm:inline">Ver detalle</span>
                        </button>

                        {/* Acciones secundarias en "Más..." */}
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            const value = e.currentTarget.value
                            // Reset para permitir elegir la misma acción otra vez
                            e.currentTarget.value = ""
                            if (!value) return
                            if (value === "pago") handleRegistrarPago(credito)
                            if (value === "abonos") handleAbonoMultiple(credito)
                            if (value === "ajuste") handleRegistrarAjuste(credito)
                            if (value === "cancelar") handleCancelar(credito)
                          }}
                          className="px-2 sm:px-3 py-1.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium rounded-md border border-gray-300 dark:border-dark-border bg-white dark:bg-dark-elevated text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                          title="Más acciones"
                        >
                          <option value="">Más…</option>
                          {credito.estado !== EstadoCredito.LIQUIDADO && credito.estado !== EstadoCredito.CANCELADO && (
                            <>
                              <option value="pago">Registrar pago</option>
                              <option value="abonos">Abonos</option>
                              {isAdmin && (
                                <>
                                  <option value="ajuste">Ajuste</option>
                                  <option value="cancelar">Cancelar</option>
                                </>
                              )}
                            </>
                          )}
                        </select>

                        {/* Botón Facturar - visible para todos los créditos no cancelados con RFC */}
                        {shouldShowFacturarButton(credito) && (
                          isFacturada(credito) ? (
                            <span
                              className="inline-flex items-center px-2 sm:px-3 py-1.5 sm:py-2 min-h-[44px] sm:min-h-0 border border-gray-300 dark:border-dark-border text-xs font-medium rounded-md text-gray-500 dark:text-dark-muted bg-gray-100 dark:bg-dark-bg cursor-not-allowed"
                              title="Esta venta ya está facturada (timbrada)"
                            >
                              <svg className="w-4 h-4 sm:w-3.5 sm:h-3.5 sm:mr-1 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                              </svg>
                              <span className="hidden sm:inline">Facturada</span>
                            </span>
                          ) : (
                            <button
                              onClick={() => handleFacturar(credito)}
                              className="inline-flex items-center px-2 sm:px-3 py-1.5 sm:py-2 min-h-[44px] sm:min-h-0 border border-transparent text-xs font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                              title="Generar factura CFDI"
                            >
                              <svg className="w-4 h-4 sm:w-3.5 sm:h-3.5 sm:mr-1 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5-4h4m-4 0a1 1 0 00-1 1v2h6V4a1 1 0 00-1-1m-4 0h4" />
                              </svg>
                              <span className="hidden sm:inline">Facturar</span>
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Footer con información */}
      {!loading && creditosFiltrados.length > 0 && (
        <div className="bg-white dark:bg-dark-elevated px-4 py-3 border-t border-gray-200 dark:border-dark-border sm:px-6 rounded-b-lg">
          <div className="text-sm text-gray-700 dark:text-dark-subtle">
            Mostrando <span className="font-medium">{creditosFiltrados.length}</span> crédito
            {creditosFiltrados.length !== 1 ? "s" : ""}
            {(searchTerm || filtroEstado !== 'todos') && ` de ${creditos.length} total${creditos.length !== 1 ? "es" : ""}`}
          </div>
        </div>
      )}

      {/* Modales */}
      {creditoSeleccionado && (
        <>
          <RegistrarPagoModal
            isOpen={showPagoModal}
            onClose={handleCloseModals}
            onSuccess={handleSuccess}
            credito={creditoSeleccionado}
            usuarioId={user?.id}
          />

          <AbonoMultipleModal
            isOpen={showAbonoMultipleModal}
            onClose={handleCloseModals}
            onSuccess={handleSuccess}
            credito={creditoSeleccionado}
            usuarioId={user?.id}
          />

          <AjusteCreditoModal
            isOpen={showAjusteModal}
            onClose={handleCloseModals}
            onSuccess={handleSuccess}
            credito={creditoSeleccionado}
            usuarioId={user?.id || 0}
          />

          <CancelarCreditoModal
            isOpen={showCancelarModal}
            onClose={handleCloseModals}
            onSuccess={handleSuccess}
            credito={creditoSeleccionado}
          />

          <CreditoDetalleModal
            isOpen={showDetalleModal}
            onClose={handleCloseModals}
            creditoId={creditoSeleccionado.id}
            onRegistrarPago={() => {
              setShowDetalleModal(false);
              setShowPagoModal(true);
            }}
          />
        </>
      )}

      {/* Modal de Antigüedad de saldos */}
      <AgingCarteraReport
        isOpen={showAgingReport}
        onClose={() => setShowAgingReport(false)}
      />


      {/* Modal de Facturación Múltiple */}
      <FacturacionMultipleCreditosModal
        isOpen={showFacturacionMultiple}
        onClose={() => setShowFacturacionMultiple(false)}
        onFacturasGeneradas={cargarCreditos}
        sucursalId={filtroSucursal !== 'todas' ? filtroSucursal : undefined}
      />

      {/* Modal visor de PDF para comprobante de crédito */}
      {showTicketModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white dark:bg-dark-elevated rounded-xl shadow-xl dark:shadow-black/30 max-w-md w-full h-[80vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-dark-border">
              <div>
                <h3 className="text-lg font-semibold text-slate-800 dark:text-dark-text">Comprobante de Crédito</h3>
                {currentCreditoTicket && (
                  <p className="text-xs text-slate-500 dark:text-dark-muted">
                    Crédito #{currentCreditoTicket.id} - {currentCreditoTicket.cliente?.nombre} {currentCreditoTicket.cliente?.apellidos}
                  </p>
                )}
              </div>
              <button
                onClick={closeTicketModal}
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
                className="w-full px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
                disabled={!ticketPdfUrl}
              >
                Imprimir
              </button>
              <button
                onClick={() => {
                  if (ticketPdfUrl && currentCreditoTicket) {
                    const a = document.createElement('a');
                    a.href = ticketPdfUrl;
                    a.download = `Comprobante_Credito_${currentCreditoTicket.id}.pdf`;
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

            <div className="flex-1 bg-slate-50 dark:bg-dark-bg">
              {ticketPdfUrl ? (
                <iframe
                  src={ticketPdfUrl}
                  title="Vista previa Comprobante de Crédito"
                  className="w-full h-full border-0"
                />
              ) : loadingTicketPdf ? (
                <div className="h-full flex items-center justify-center text-sm text-slate-500 dark:text-dark-muted">
                  <div className="flex flex-col items-center gap-2">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
                    Generando comprobante...
                  </div>
                </div>
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-slate-500 dark:text-dark-muted">
                  No se pudo cargar el comprobante.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal de verificación de clientes Factura.com */}
      {showClienteFacturaModal && creditoParaFacturar && (
        <div className="fixed z-50 inset-0 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div
              className="fixed inset-0 transition-opacity"
              aria-hidden="true"
              onClick={closeFacturaModal}
            >
              <div className="absolute inset-0 bg-gray-500 opacity-75"></div>
            </div>

            <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl dark:shadow-black/30 transform transition-all sm:my-8 sm:align-middle sm:max-w-4xl sm:w-full">
              <div className="bg-white dark:bg-dark-elevated px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                <div className="sm:flex sm:items-start">
                  <div className="mx-auto flex-shrink-0 flex items-center justify-center h-12 w-12 rounded-full bg-blue-100 sm:mx-0 sm:h-10 sm:w-10">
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
                      Verificar Cliente en Factura.com
                    </h3>
                    <div className="mt-4">
                      {/* Información del crédito */}
                      <div className="bg-gray-50 dark:bg-dark-surface border border-gray-200 dark:border-dark-border rounded-md p-4 mb-4">
                        <h4 className="text-sm font-semibold text-gray-900 dark:text-dark-text mb-2">Crédito a Facturar</h4>
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <div>
                            <span className="text-gray-600 dark:text-dark-subtle">Crédito #:</span>{" "}
                            <span className="font-medium dark:text-dark-text">{creditoParaFacturar.id}</span>
                          </div>
                          <div>
                            <span className="text-gray-600 dark:text-dark-subtle">Total:</span>{" "}
                            <span className="font-medium dark:text-dark-text">{formatCurrency(Number(creditoParaFacturar.total))}</span>
                          </div>
                          <div className="col-span-2">
                            <span className="text-gray-600 dark:text-dark-subtle">Cliente:</span>{" "}
                            <span className="font-medium dark:text-dark-text">
                              {creditoParaFacturar.cliente?.nombre} {creditoParaFacturar.cliente?.apellidos}
                            </span>
                          </div>
                          <div className="col-span-2">
                            <span className="text-gray-600 dark:text-dark-subtle">RFC:</span>{" "}
                            <span className="font-medium dark:text-dark-text">
                              {creditoParaFacturar.cliente?.rfc || 'N/A'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Información del RFC */}
                      <div className="mb-4">
                        <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                          RFC del Cliente
                        </label>
                        <div className="bg-gray-50 dark:bg-dark-input border border-gray-200 dark:border-dark-border rounded-md px-3 py-2 text-sm text-gray-700 dark:text-dark-text">
                          {creditoParaFacturar.cliente?.rfc || 'N/A'}
                        </div>
                        <p className="mt-1 text-xs text-gray-500 dark:text-dark-muted">
                          Buscando cliente con este RFC en Factura.com...
                        </p>
                      </div>

                      {/* Lista de clientes */}
                      <div className="border border-gray-200 dark:border-dark-border rounded-md max-h-96 overflow-y-auto">
                        {loadingClientesFactura ? (
                          <div className="p-8 text-center">
                            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                            <p className="mt-2 text-sm text-gray-600 dark:text-dark-subtle">Cargando clientes...</p>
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
                            <p className="text-sm text-gray-600 dark:text-dark-subtle mb-6">
                              El cliente con RFC <span className="font-medium">{creditoParaFacturar.cliente?.rfc || 'N/A'}</span> no está registrado en Factura.com.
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
                              <strong>Dar de Alta:</strong> Crea un nuevo cliente en Factura.com con los datos del crédito.
                            </p>
                          </div>
                        ) : (
                          <div className="divide-y divide-gray-200 dark:divide-dark-border">
                            {clientesFactura.map((cliente: any, index: number) => {
                              const rfc = cliente.RFC || cliente.rfc || 'N/A';
                              const nombre = cliente.RazonSocial || cliente.razons || cliente.nombre || 'Sin nombre';
                              const uid = cliente.UID || cliente.uid || 'N/A';
                              const creditoClienteRFC = creditoParaFacturar.cliente?.rfc;
                              const esClienteCredito = creditoClienteRFC
                                ? creditoClienteRFC.toUpperCase() === rfc.toUpperCase()
                                : false;
                              const estaSeleccionado = clienteSeleccionado &&
                                (clienteSeleccionado.UID === uid || clienteSeleccionado.uid === uid);

                              return (
                                <div
                                  key={index}
                                  onClick={() => setClienteSeleccionado(cliente)}
                                  className={`p-4 cursor-pointer transition-colors ${
                                    estaSeleccionado
                                      ? 'bg-blue-100 dark:bg-blue-900/30 border-l-4 border-blue-600'
                                      : esClienteCredito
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
                                        {!estaSeleccionado && esClienteCredito && (
                                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                                            Cliente del crédito
                                          </span>
                                        )}
                                      </div>
                                      <div className="mt-1 grid grid-cols-2 gap-2 text-xs text-gray-600 dark:text-dark-subtle">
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
                  {clienteSeleccionado ? 'Facturar' : 'Continuar con Facturación'}
                </button>
                <button
                  type="button"
                  onClick={closeFacturaModal}
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 dark:border-dark-border shadow-sm px-4 py-2 bg-white dark:bg-dark-elevated text-base font-medium text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default Creditos;
