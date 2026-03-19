import { useState, useEffect } from 'react'
import FacturaBackendService from '../../services/facturaBackendService'
import { getFacturaConfig } from '../../config/facturaWidgetConfig'
import type { Factura, ConfiguracionFactura, ClienteResponse, Cliente as FacturaCliente, Concepto as FacturaConcepto, ClienteCombinado, VentaFacturada, VentasFacturadasResponse } from '../../types/facturaWidget'
import Tabs from './Tabs'
import FacturaForm from './FacturaForm'
import ListaFacturas from './ListaFacturas'
import ListaClientes from './ListaClientes'
import ListaVentasFacturadas from './ListaVentasFacturadas'
import ListaFacturasGlobales from './ListaFacturasGlobales'
import ListaVentasCredito from './ListaVentasCredito'
import ModalCrearCliente from './ModalCrearCliente'
import ModalVerFactura from './ModalVerFactura'
import { showSuccess, showError, showWarning, showConfirm, showInfo } from '../../utils/sweetAlert'
import { useAuth } from '../../hooks/useAuth'
import api from '../../config/api'

const FacturacionWidget = () => {
  const { user, isAdmin } = useAuth()
  const [facturas, setFacturas] = useState<Factura[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [apiService, setApiService] = useState<FacturaBackendService | null>(null)
  const [config, setConfig] = useState<ConfiguracionFactura | null>(null)
  const [configError, setConfigError] = useState<string | null>(null)
  const [isModalClienteOpen, setIsModalClienteOpen] = useState(false)
  const [clienteEditar, setClienteEditar] = useState<ClienteCombinado | null>(null)
  const [idClienteLocalEditar, setIdClienteLocalEditar] = useState<number | null>(null)
  const [soloEditarCorreo, setSoloEditarCorreo] = useState(false)
  const [clientes, setClientes] = useState<ClienteCombinado[]>([])
  const [loadingClientes, setLoadingClientes] = useState(false)
    const [activeTab, setActiveTab] = useState<'clientes' | 'listado' | 'ventas' | 'globales' | 'creditos'>('clientes')
  const [ventasFacturadas, setVentasFacturadas] = useState<VentaFacturada[]>([])
  const [loadingVentas, setLoadingVentas] = useState(false)
  const [facturasGlobales, setFacturasGlobales] = useState<any[]>([])
  const [loadingGlobales, setLoadingGlobales] = useState(false)
  const [creditosFacturados, setCreditosFacturados] = useState<any[]>([])
  const [loadingCreditos, setLoadingCreditos] = useState(false)
  const [clienteSeleccionado, setClienteSeleccionado] = useState<ClienteCombinado | null>(null)
  const [clienteManual, setClienteManual] = useState<FacturaCliente | undefined>(undefined)
  const [conceptosIniciales, setConceptosIniciales] = useState<FacturaConcepto[] | undefined>(undefined)
  const [facturaTabEnabled, setFacturaTabEnabled] = useState(false)
  const [filtroRfc, setFiltroRfc] = useState<string>('')
  const [filtroClienteVentas, setFiltroClienteVentas] = useState<string>('')
  const [facturaSeleccionadaListado, setFacturaSeleccionadaListado] = useState<Factura | null>(null)
  const [facturaParaVer, setFacturaParaVer] = useState<Factura | null>(null)
  const [isModalVerFacturaOpen, setIsModalVerFacturaOpen] = useState(false)
  const [cancelSuccessMessage, setCancelSuccessMessage] = useState<string | null>(null)
  const [showCancelSuccessModal, setShowCancelSuccessModal] = useState(false)
  const [formasPago, setFormasPago] = useState<{ key: string; name: string }[]>([])
  const [metodosPago, setMetodosPago] = useState<{ key: string; name: string }[]>([])
  const [monedas, setMonedas] = useState<{ key: string; name: string }[]>([])

  useEffect(() => {
    try {
      const envConfig = getFacturaConfig()
      setConfig(envConfig)
      const service = new FacturaBackendService(envConfig)
      setApiService(service)
      setConfigError(null)
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Error al cargar la configuración'
      setConfigError(errorMessage)
      console.error('Error al cargar configuración desde .env:', err)
    }
  }, [])

  useEffect(() => {
    if (!apiService) return
    if (clientes.length > 0) return
    handleCargarClientes()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiService])

  useEffect(() => {
    const cargarCatalogos = async () => {
      if (!apiService) return
      const [formas, metodos, monedasResp] = await Promise.all([
        apiService.obtenerCatalogoFormaPago(),
        apiService.obtenerCatalogoMetodoPago(),
        apiService.obtenerCatalogoMoneda(),
      ])
      if (formas.success && formas.data) setFormasPago(formas.data)
      if (metodos.success && metodos.data) setMetodosPago(metodos.data)
      if (monedasResp.success && monedasResp.data) setMonedas(monedasResp.data)
    }
    cargarCatalogos()
  }, [apiService])

  useEffect(() => {
    const draftJson = sessionStorage.getItem('facturaDraft')
    if (draftJson) {
      sessionStorage.removeItem('facturaDraft')
      try {
        const draft = JSON.parse(draftJson)
        // Si solo hay conceptos (sin cliente), guardarlos pero NO activar la vista de facturación
        // El usuario debe seleccionar un cliente primero
        if (draft.conceptos && !draft.cliente) {
          setConceptosIniciales(draft.conceptos as FacturaConcepto[])
          // NO activar facturaTabEnabled - mostrar lista de clientes
          console.log('✅ Conceptos guardados desde ventas, esperando selección de cliente')
        } else if (draft.cliente) {
          // Si hay cliente (flujo antiguo), mantener la lógica anterior
          const clienteManual = draft.cliente as FacturaCliente
          setClienteManual(clienteManual)
          
          // Buscar el cliente en Factura.com por RFC para obtener su UID
          if (apiService && clienteManual.rfc && clienteManual.rfc !== 'XAXX010101000') {
            apiService.listarClientes().then((response) => {
              if (response.success && response.data) {
                const clienteEncontrado = response.data.find(
                  (c) => c && c.RFC && c.RFC.toUpperCase() === clienteManual.rfc?.toUpperCase()
                )
                if (clienteEncontrado && clienteEncontrado.UID) {
                  setClienteManual({
                    ...clienteManual,
                    id: clienteEncontrado.UID,
                  })
                  console.log('Cliente encontrado en Factura.com, UID:', clienteEncontrado.UID)
                } else {
                  console.log('ℹCliente no encontrado en Factura.com, se creará como nuevo')
                }
              }
            }).catch((err) => {
              console.error('Error al buscar cliente en Factura.com:', err)
            })
          }
          if (draft.conceptos) {
            setConceptosIniciales(draft.conceptos as FacturaConcepto[])
          }
          setFacturaTabEnabled(true)
        }
      } catch (err) {
        console.error('Error al cargar borrador de factura desde ventas:', err)
      }
    }
  }, [apiService])

  const resetFacturaFlow = () => {
    setClienteSeleccionado(null)
    setClienteManual(undefined)
    setConceptosIniciales(undefined)
    setFacturaTabEnabled(false)
    setActiveTab('clientes')
  }

  const mapClienteSeleccionadoToForm = (cliente?: ClienteResponse['Data'] | null): FacturaCliente | undefined => {
    if (!cliente) return undefined
    return {
      id: cliente.UID,
      nombre: cliente.Contacto?.Nombre || cliente.RazonSocial || '',
      email: cliente.Contacto?.Email || '',
      email2: cliente.Contacto?.Email2 || '',
      email3: cliente.Contacto?.Email3 || '',
      rfc: cliente.RFC || '',
      direccion: [cliente.Calle, cliente.Numero, cliente.Colonia].filter(Boolean).join(', '),
      codigoPostal: cliente.CodigoPostal || '',
      telefono: cliente.Contacto?.Telefono || '',
      regimenFiscal: cliente.RegimenId || '',
      usoCFDI: cliente.UsoCFDI || 'G03',
    }
  }

  const clienteFormData = clienteManual ?? mapClienteSeleccionadoToForm(clienteSeleccionado)
  const clienteDisplayName =
    clienteManual?.nombre ||
    (clienteSeleccionado ? clienteSeleccionado.Contacto?.Nombre || clienteSeleccionado.RazonSocial : '')
  const clienteDisplayRfc = clienteManual?.rfc || clienteSeleccionado?.RFC || ''

  const handleCrearFactura = async (facturaData: Omit<Factura, 'id' | 'subtotal' | 'totalImpuestos' | 'total'>) => {
    if (!apiService) {
      setError('Por favor configura la API primero')
      return
    }

    setLoading(true)
    setError(null)

    try {
      const { subtotal, totalImpuestos, total } = apiService.calcularTotales(facturaData.conceptos)
      
      const facturaCompleta: Omit<Factura, 'id'> = {
        ...facturaData,
        subtotal,
        totalImpuestos,
        total,
        fecha: facturaData.fecha || new Date().toISOString().split('T')[0],
        moneda: facturaData.moneda || config?.moneda || 'MXN',
        estado: 'pendiente',
        receptorId: facturaData.receptorId,
      }

      const response = await apiService.crearFactura(facturaCompleta)

      if (response.success && response.data) {
        setFacturas([...facturas, response.data])
        setFacturaParaVer(response.data)
        setIsModalVerFacturaOpen(true)
        resetFacturaFlow()
      } else {
        const errorMessage = response.error || response.message || 'Error al crear la factura'
        console.error('handleCrearFactura - Error:', errorMessage, response)
        setError(errorMessage)
        await showError(`Error al crear la factura: ${errorMessage}`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido')
    } finally {
      setLoading(false)
    }
  }

  const handleCargarClientes = async () => {
    if (!apiService) {
      setError('Por favor configura la API primero')
      return
    }

    setLoadingClientes(true)
    setError(null)

    try {
      // ✅ NUEVO: Usar método de clientes combinados (Factura.com + Local)
      const response = await apiService.listarClientesCombinados()
      if (response.success && response.data) {
        setClientes(response.data)
        if (response.data.length === 0) {
          setError(null)
        }
      } else {
        const errorMsg = response.error || 'Error al cargar los clientes'
        if (errorMsg.includes('405') || errorMsg.includes('Method Not Allowed') || errorMsg.includes('endpoint puede no estar disponible')) {
          console.warn('El endpoint para listar clientes no está disponible. Los clientes creados se mantendrán en la sesión actual.')
          setError(null)
        } else {
          setError(errorMsg)
        }
      }
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Error desconocido'
      if (errorMsg.includes('405') || errorMsg.includes('Method Not Allowed')) {
        console.warn('El endpoint para listar clientes no está disponible.')
        setError(null)
      } else {
        setError(errorMsg)
      }
    } finally {
      setLoadingClientes(false)
    }
  }

  // ✅ NUEVO: Sincronizar cliente local con Factura.com
  const handleSincronizarCliente = async (cliente: ClienteCombinado) => {
    if (!apiService) {
      await showError('Servicio de API no disponible')
      return
    }

    if (!cliente.id_cliente_local) {
      await showError('Cliente no tiene ID local')
      return
    }

    try {
      // Crear cliente en Factura.com usando la API
      const clienteCompleto = {
        rfc: cliente.RFC,
        razons: cliente.RazonSocial,
        codpos: parseInt(cliente.CodigoPostal) || 0,
        email: cliente.Contacto?.Email || '',
        usocfdi: cliente.UsoCFDI || 'G03',
        regimen: cliente.RegimenId || '616',
        calle: cliente.Calle || '',
        numero_exterior: cliente.Numero || '',
        numero_interior: cliente.Interior || '',
        colonia: cliente.Colonia || '',
        ciudad: cliente.Ciudad || '',
        delegacion: cliente.Delegacion || '',
        estado: cliente.Estado || '',
        pais: cliente.Pais || 'México',
        nombre: cliente.Contacto?.Nombre || '',
        apellidos: cliente.Contacto?.Apellidos || '',
        telefono: cliente.Contacto?.Telefono || ''
      }

      const response = await apiService.crearCliente(clienteCompleto)

      if (response.success && response.data) {
        await showSuccess('Cliente sincronizado exitosamente con Factura.com')

        // Recargar lista de clientes para actualizar el estado de sincronización
        await handleCargarClientes()
      } else {
        await showError(response.error || 'Error al sincronizar el cliente')
      }
    } catch (error: any) {
      await showError(error?.message || 'Error al sincronizar el cliente')
    }
  }

  const handleCargarFacturas = async () => {
    if (!apiService) {
      setError('Por favor configura la API primero')
      return
    }

    setLoading(true)
    setError(null)

    try {
      const filtros = filtroRfc.trim()
        ? { rfc: filtroRfc.trim(), page: 1, per_page: 20 }
        : { page: 1, per_page: 20 }

      const response = await apiService.listarFacturas(filtros)

      if (response.success) {
        if (response.data && Array.isArray(response.data)) {
          setFacturas(response.data)
          if (response.data.length === 0) {
            setError(null)
          }
        } else {
          setFacturas([])
          setError(null)
        }
      } else {
        const errorMsg = response.error || 'Error al cargar las facturas'
        console.error('handleCargarFacturas - Error en respuesta:', errorMsg)
        setError(errorMsg)
      }
    } catch (err) {
      console.error('handleCargarFacturas - Excepción capturada:', err)
      setError(err instanceof Error ? err.message : 'Error desconocido al cargar facturas')
    } finally {
      setLoading(false)
    }
  }

  const handleCargarVentasFacturadas = async () => {
    if (!user || !user.sucursal) {
      showError('No se pudo obtener la sucursal del usuario')
      return
    }

    setLoadingVentas(true)
    try {
      const response = await api.get<VentasFacturadasResponse>('/ventas/facturadas', {
        params: {
          sucursal: user.sucursal
        }
      })

      if (response.data.success) {
        setVentasFacturadas(response.data.data)
        showSuccess(`Se cargaron ${response.data.total} venta(s) facturada(s)`)
      } else {
        showError('No se pudieron cargar las ventas facturadas')
      }
    } catch (error: any) {
      console.error('Error al cargar ventas facturadas:', error)
      showError(error.response?.data?.message || 'Error al cargar ventas facturadas')
    } finally {
      setLoadingVentas(false)
    }
  }

  const handleCargarFacturasGlobales = async () => {
    setLoadingGlobales(true)
    try {
      const response = await api.get('/ventas/facturacion-global/listado')

      if (response.data.success) {
        setFacturasGlobales(response.data.data)
        if (response.data.total > 0) {
          showSuccess(`Se cargaron ${response.data.total} factura(s) global(es)`)
        }
      } else {
        showError('No se pudieron cargar las facturas globales')
      }
    } catch (error: any) {
      console.error('Error al cargar facturas globales:', error)
      showError(error.response?.data?.message || 'Error al cargar facturas globales')
    } finally {
      setLoadingGlobales(false)
    }
  }

  const handleCargarVentasCredito = async () => {
    setLoadingCreditos(true)
    try {
      const response = await api.get('/creditos')

      if (response.data.success) {
        // Filtrar solo créditos con venta facturada (que tengan cfdi_uuid)
        const todos = response.data.data || []
        const facturados = todos.filter((c: any) => c.venta?.cfdi_uuid)
        setCreditosFacturados(facturados)
        if (facturados.length > 0) {
          showSuccess(`Se cargaron ${facturados.length} venta(s) a crédito facturada(s)`)
        } else if (todos.length > 0) {
          showInfo(`Se encontraron ${todos.length} crédito(s), pero ninguno tiene factura PPD timbrada`)
        }
      } else {
        showError('No se pudieron cargar las ventas a crédito')
      }
    } catch (error: any) {
      console.error('Error al cargar ventas a crédito:', error)
      showError(error.response?.data?.message || 'Error al cargar ventas a crédito')
    } finally {
      setLoadingCreditos(false)
    }
  }

  const handleVerFacturaCreditoOriginal = (cfdiUuid: string) => {
    // Buscar en los créditos cargados para construir la factura para el modal
    const credito = creditosFacturados.find(
      (c: any) => c.venta?.cfdi_uuid === cfdiUuid
    )

    if (!credito) {
      showError('No se encontró la factura')
      return
    }

    const facturaParaModal: Factura = {
      id: credito.venta.cfdi_uuid,
      fecha: credito.venta.fecha,
      cliente: {
        nombre: `${credito.cliente.nombre} ${credito.cliente.apellidos}`.trim(),
        email: credito.cliente.email || '',
        rfc: credito.cliente.rfc
      },
      conceptos: (credito.venta.detalles || []).map((d: any) => ({
        descripcion: d.producto?.nombre || 'Producto',
        cantidad: d.cantidad,
        precioUnitario: d.precio_unitario
      })),
      subtotal: Number(credito.total) / 1.16,
      totalImpuestos: Number(credito.total) - Number(credito.total) / 1.16,
      total: Number(credito.total),
      moneda: 'MXN',
      serie: credito.venta.cfdi_folio_serie?.split('-')[0],
      folio: credito.venta.cfdi_folio_serie?.split('-')[1] || credito.venta.folio,
      metodoPago: 'PPD',
      estado: 'pendiente'
    }

    setFacturaParaVer(facturaParaModal)
    setIsModalVerFacturaOpen(true)
  }

  const handleVerFacturaAbono = (repUuid: string) => {
    // Buscar el pago por rep_uuid en los créditos cargados
    for (const credito of creditosFacturados) {
      const pago = (credito.pagos || []).find((p: any) => p.rep_uuid === repUuid)
      if (pago) {
        const facturaParaModal: Factura = {
          id: pago.rep_uid || repUuid, // rep_uid es el UID de Factura.com para descargar
          fecha: pago.rep_fecha_timbrado || pago.fecha_pago,
          cliente: {
            nombre: `${credito.cliente.nombre} ${credito.cliente.apellidos}`.trim(),
            email: credito.cliente.email || '',
            rfc: credito.cliente.rfc
          },
          conceptos: [{
            descripcion: 'Complemento de Pago',
            cantidad: 1,
            precioUnitario: Number(pago.monto)
          }],
          subtotal: 0,
          totalImpuestos: 0,
          total: Number(pago.monto),
          moneda: 'MXN',
          metodoPago: pago.metodo_pago,
          estado: 'pagada',
          esComplementoPago: true,
          montoPagoReal: Number(pago.monto)
        }

        setFacturaParaVer(facturaParaModal)
        setIsModalVerFacturaOpen(true)
        return
      }
    }
    showError('No se encontró la factura del abono')
  }

  const handleVerFacturaVenta = (venta: VentaFacturada) => {
    const facturaParaModal: Factura = {
      id: venta.cfdi_uuid,
      fecha: venta.cfdi_fecha_timbrado || venta.fecha,
      cliente: {
        nombre: `${venta.cliente.nombre} ${venta.cliente.apellidos}`,
        email: venta.cliente.email || '',
        email2: venta.cliente.email2,
        email3: venta.cliente.email3,
        rfc: venta.cliente.rfc,
        id: (venta.cliente as any).factura_com_uid || undefined,
      },
      conceptos: venta.detalles.map(detalle => ({
        descripcion: detalle.producto.nombre,
        cantidad: detalle.cantidad,
        precioUnitario: detalle.precio_unitario
      })),
      subtotal: venta.subtotal_sin_iva,
      totalImpuestos: venta.monto_iva,
      total: venta.total,
      moneda: 'MXN',
      serie: venta.cfdi_folio_serie?.split('-')[0],
      folio: venta.cfdi_folio_serie?.split('-')[1] || venta.folio,
      metodoPago: venta.tipoPago.tipo,
      estado: 'pagada'
    }

    setFacturaParaVer(facturaParaModal)
    setIsModalVerFacturaOpen(true)
  }

  const handleVerFacturaGlobal = (uuid: string) => {
    // Buscar la factura global por UUID
    const facturaGlobal = facturasGlobales.find(f => f.uuid === uuid)

    if (!facturaGlobal) {
      showError('No se encontró la factura global')
      return
    }

    // Construir el objeto Factura para el modal
    const facturaParaModal: Factura = {
      id: facturaGlobal.uuid,
      fecha: facturaGlobal.fecha_timbrado,
      cliente: {
        nombre: facturaGlobal.cliente.apellidos
          ? `${facturaGlobal.cliente.nombre} ${facturaGlobal.cliente.apellidos}`
          : facturaGlobal.cliente.nombre,
        email: facturaGlobal.cliente.email || '',
        email2: facturaGlobal.cliente.email2,
        email3: facturaGlobal.cliente.email3,
        rfc: facturaGlobal.cliente.rfc
      },
      conceptos: facturaGlobal.ventas.map((venta: any) => ({
        descripcion: `Venta #${venta.folio} - ${venta.tipo_pago}`,
        cantidad: 1,
        precioUnitario: venta.total
      })),
      subtotal: facturaGlobal.total / 1.16, // Aproximado sin IVA
      totalImpuestos: facturaGlobal.total - (facturaGlobal.total / 1.16),
      total: facturaGlobal.total,
      moneda: 'MXN',
      serie: facturaGlobal.folio_serie?.split('-')[0],
      folio: facturaGlobal.folio_serie?.split('-')[1],
      estado: facturaGlobal.cfdi_status === 'timbrado' ? 'pagada' : 'cancelada'
    }

    setFacturaParaVer(facturaParaModal)
    setIsModalVerFacturaOpen(true)
  }

  /** Enriquece la factura con email(s) y UID del cliente buscando por RFC en la lista de clientes */
  const enrichFacturaConClientePorRfc = (
    factura: Factura,
    listaClientes: ClienteCombinado[]
  ): Factura => {
    const rfc = factura.cliente?.rfc?.toUpperCase().trim()
    if (!rfc) return factura
    const found = listaClientes.find((c) => c.RFC?.toUpperCase().trim() === rfc)
    if (!found) return factura
    return {
      ...factura,
      cliente: {
        ...factura.cliente,
        email: found.Contacto?.Email ?? factura.cliente.email ?? '',
        email2: found.Contacto?.Email2 ?? factura.cliente.email2,
        email3: found.Contacto?.Email3 ?? factura.cliente.email3,
        id: found.UID ?? factura.cliente.id
      }
    }
  }

  /** Abre el modal Ver/Descargar enriqueciendo la factura con datos del cliente por RFC si faltan correos */
  const handleVerDescargarFacturaListado = async () => {
    if (!facturaSeleccionadaListado) return
    let listaClientes = clientes
    if (listaClientes.length === 0 && apiService) {
      const res = await apiService.listarClientesCombinados()
      if (res.success && res.data) {
        listaClientes = res.data
        setClientes(res.data)
      }
    }
    const enriched = enrichFacturaConClientePorRfc(facturaSeleccionadaListado, listaClientes)
    setFacturaParaVer(enriched)
    setIsModalVerFacturaOpen(true)
  }

  const handleModificarCorreo = () => {
    if (!facturaParaVer?.cliente) return
    const c = facturaParaVer.cliente
    const uid = c.id || ''
    const found = clientes.find(
      (x) => x.UID === uid || (x.RFC && c.rfc && x.RFC.toUpperCase() === c.rfc.toUpperCase())
    )
    const clienteData: ClienteCombinado = found
      ? { ...found }
      : {
          UID: uid,
          RazonSocial: c.nombre || '',
          RFC: c.rfc || '',
          CodigoPostal: '',
          Regimen: '616',
          RegimenId: '616',
          Pais: 'MEX',
          Contacto: {
            Nombre: '',
            Apellidos: '',
            Email: c.email || '',
            Email2: c.email2 || '',
            Email3: c.email3 || '',
            Telefono: ''
          },
          cfdis: 0,
          cuentas_banco: [],
          origen: 'factura.com',
          sincronizado: true,
          id_cliente_local: undefined
        }
    setClienteEditar(clienteData)
    setIdClienteLocalEditar(found?.id_cliente_local ?? null)
    setSoloEditarCorreo(true)
    setIsModalClienteOpen(true)
  }

  if (configError || !config) {


    return (
      <div className="max-w-2xl mx-auto animate-fade-in">
        <div className="bg-white dark:bg-dark-elevated rounded-xl border border-slate-200 dark:border-dark-border shadow-sm transition-all duration-200 hover:shadow-md p-8">
          <div className="flex items-start gap-4">
            <div className="w-10 h-10 rounded-full bg-red-50 dark:bg-red-900/30 flex items-center justify-center flex-shrink-0">
              <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-medium text-slate-900 dark:text-dark-text mb-2">
                Error de Configuración
              </h3>
              <p className="text-sm text-slate-600 dark:text-dark-muted mb-6">
                {configError || 'No se pudo inicializar el servicio de facturación.'}
              </p>
              <div className="bg-slate-50 dark:bg-dark-surface rounded-lg p-5 border border-slate-200 dark:border-dark-border">
                <p className="text-xs font-medium text-slate-700 dark:text-dark-subtle mb-3 uppercase tracking-wide">
                  Para solucionar este problema:
                </p>
                <ol className="space-y-2 text-sm text-slate-600 dark:text-dark-muted">
                  <li className="flex items-start gap-2">
                    <span className="text-slate-400 mt-0.5">1.</span>
                    <span>Verifica que el <strong>backend</strong> esté corriendo y accesible</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-slate-400 mt-0.5">2.</span>
                    <span>Configura las credenciales de Factura.com en el archivo <code className="bg-white px-1.5 py-0.5 rounded text-xs font-mono border border-slate-200">.env</code> del <strong>backend</strong>:</span>
                  </li>
                  <li className="flex items-start gap-2 ml-6">
                    <span className="text-slate-400 mt-0.5">•</span>
                    <span><code className="bg-white px-1.5 py-0.5 rounded text-xs font-mono border border-slate-200">FACTURA_ENV=production</code> (o <code className="bg-white px-1.5 py-0.5 rounded text-xs font-mono border border-slate-200">sandbox</code>)</span>
                  </li>
                  <li className="flex items-start gap-2 ml-6">
                    <span className="text-slate-400 mt-0.5">•</span>
                    <span><code className="bg-white px-1.5 py-0.5 rounded text-xs font-mono border border-slate-200">FACTURA_API_KEY_PRODUCTION</code> y <code className="bg-white px-1.5 py-0.5 rounded text-xs font-mono border border-slate-200">FACTURA_SECRET_KEY_PRODUCTION</code></span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-slate-400 mt-0.5">3.</span>
                    <span>Reinicia el <strong>backend</strong> para cargar las nuevas variables de entorno</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-slate-400 mt-0.5">4.</span>
                    <span>Verifica que el backend pueda conectarse a Factura.com</span>
                  </li>
                </ol>
                <p className="text-xs text-slate-500 mt-4 pt-4 border-t border-slate-200">
                  <strong>Nota:</strong> Las credenciales de Factura.com ahora se configuran en el backend, no en el frontend. El frontend se comunica con el backend que actúa como proxy.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Si la vista de facturas está activa, mostrar solo esa vista
  if (facturaTabEnabled) {
    return (
      <div className="space-y-4 sm:space-y-8 animate-fade-in p-3 sm:p-0">
        <div className="bg-white dark:bg-dark-elevated rounded-xl border border-slate-200 dark:border-dark-border shadow-sm transition-all duration-200 hover:shadow-md p-4 sm:p-8">
          <div className="flex flex-col gap-3 sm:gap-4 mb-4 sm:mb-6">
            <button
              onClick={resetFacturaFlow}
              className="w-full sm:w-auto flex items-center justify-center sm:justify-start gap-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-slate-600 dark:text-dark-muted bg-white dark:bg-dark-elevated border border-slate-200 dark:border-dark-border rounded-lg hover:bg-slate-50 dark:hover:bg-dark-hover hover:border-slate-300 dark:hover:border-dark-hover transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
              Volver
            </button>
            <div>
              <h1 className="text-2xl sm:text-3xl font-light text-slate-900 dark:text-dark-text mb-2">
                Crear Factura
              </h1>
              {(clienteDisplayName || clienteDisplayRfc) && (
                <p className="text-xs sm:text-sm text-slate-600 dark:text-dark-muted">
                  Cliente: {clienteDisplayName || 'Cliente sin nombre'}{' '}
                  {clienteDisplayRfc && `(${clienteDisplayRfc})`}
                </p>
              )}
            </div>
          </div>

          {error && (
            <div className="mb-4 sm:mb-6 p-3 sm:p-4 bg-red-50 border border-red-200 rounded-lg animate-slide-in">
              <p className="text-xs sm:text-sm text-red-700 flex items-center gap-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                {error}
              </p>
            </div>
          )}

          <div className="space-y-4 sm:space-y-6">
            <FacturaForm
              onSubmit={handleCrearFactura}
              loading={loading}
              config={config}
              formasPagoCatalogo={formasPago}
              metodosPagoCatalogo={metodosPago}
              monedasCatalogo={monedas}
              clienteInicial={clienteFormData}
              conceptosIniciales={conceptosIniciales}
              lugarExpedicion={user?.sucursal_codigo_postal}
            />
          </div>
        </div>
      </div>
    )
  }

  // Vista normal con pestañas (sin la pestaña de facturas)
  return (
    <div className="space-y-4 sm:space-y-8 animate-fade-in p-3 sm:p-0">
      <div className="bg-white dark:bg-dark-elevated rounded-xl border border-slate-200 dark:border-dark-border shadow-sm transition-all duration-200 hover:shadow-md p-4 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 mb-4 sm:mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-light text-slate-900 dark:text-dark-text mb-2">
              Facturación
            </h1>
          </div>
        </div>

        {error && (
          <div className="mb-4 sm:mb-6 p-3 sm:p-4 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-lg animate-slide-in">
            <p className="text-xs sm:text-sm text-red-700 dark:text-red-400 flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {error}
            </p>
          </div>
        )}

        <Tabs
          tabs={[
            {
              id: 'clientes',
              label: 'Clientes',
              content: (
                <div className="space-y-6">
                  <div className="flex w-full sm:justify-end">
                    <button
                      onClick={() => {
                        setClienteEditar(null)
                        setSoloEditarCorreo(false)
                        setIsModalClienteOpen(true)
                      }}
                      className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-2.5 bg-slate-900 text-white rounded-lg font-medium text-xs sm:text-sm transition-all duration-200 hover:bg-slate-800 hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0"
                    >
                      Crear Cliente
                    </button>
                  </div>
                  <ListaClientes
                    clientes={clientes}
                    apiService={apiService}
                    onEditar={(cliente) => {
                      setClienteEditar(cliente)
                      setIdClienteLocalEditar(cliente.id_cliente_local || null)
                      setSoloEditarCorreo(false)
                      setIsModalClienteOpen(true)
                    }}
                    onEliminar={(uid) => {
                      setClientes(clientes.filter(c => c && c.UID !== uid))
                    }}
                    onCrearFactura={(cliente) => {
                      // Si hay conceptos guardados desde ventas, mantenerlos
                      // Solo limpiar clienteManual si existe, pero mantener conceptosIniciales
                      setClienteManual(undefined)
                      // NO limpiar conceptosIniciales - pueden venir de ventas
                      setClienteSeleccionado(cliente)
                      setFacturaTabEnabled(true)
                    }}
                    onSincronizar={handleSincronizarCliente}
                    loading={loadingClientes}
                  />
                </div>
              ),
            },
            // Pestaña Listado CFDI - Solo visible para administradores
            ...(isAdmin ? [{
              id: 'listado' as const,
              label: 'Listado CFDI',
              content: (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 sm:gap-4">
                    <div className="w-full sm:w-auto">
                      <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-1">
                        RFC
                      </label>
                      <input
                        type="text"
                        value={filtroRfc}
                        onChange={(e) => setFiltroRfc(e.target.value.toUpperCase())}
                        placeholder="XAXX010101000"
                        className="w-full sm:w-64 px-3 sm:px-4 py-2 sm:py-2.5 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover"
                      />
                    </div>
                    <div className="flex w-full sm:w-auto sm:justify-end">
                      <button
                        onClick={handleCargarFacturas}
                        disabled={loading}
                        className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-2.5 bg-slate-900 text-white rounded-lg font-medium text-xs sm:text-sm transition-all duration-200 hover:bg-slate-800 hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0"
                      >
                        {loading ? (
                          <span className="flex items-center gap-2">
                            <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            Cargando...
                          </span>
                        ) : (
                          'Listar CFDI'
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 md:gap-8">
                    <ListaFacturas
                      facturas={facturas}
                      onSelect={(factura) => setFacturaSeleccionadaListado(factura)}
                      selectedId={facturaSeleccionadaListado?.id}
                    />
                    <div className="bg-white dark:bg-dark-elevated rounded-xl border border-slate-200 dark:border-dark-border shadow-sm p-4 sm:p-6">
                      <h3 className="text-xs sm:text-sm font-medium text-slate-700 dark:text-dark-subtle mb-3 sm:mb-4 uppercase tracking-wide">
                        Detalle
                      </h3>
                      {!facturaSeleccionadaListado ? (
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-dark-muted">
                          Selecciona un CFDI para ver detalles.
                        </p>
                      ) : (
                        <div className="space-y-2 sm:space-y-3 text-xs sm:text-sm text-slate-700 dark:text-dark-subtle">
                          <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-0">
                            <span className="font-medium text-slate-600 dark:text-dark-muted">Serie/Folio</span>
                            <span className="text-right sm:text-left">{facturaSeleccionadaListado.serie || '-'} {facturaSeleccionadaListado.folio || ''}</span>
                          </div>
                          <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-0">
                            <span className="font-medium text-slate-600 dark:text-dark-muted">Fecha</span>
                            <span className="text-right sm:text-left">{facturaSeleccionadaListado.fecha}</span>
                          </div>
                          <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-0">
                            <span className="font-medium text-slate-600 dark:text-dark-muted">Receptor</span>
                            <span className="text-right sm:text-left">{facturaSeleccionadaListado.cliente?.nombre || 'Sin nombre'}</span>
                          </div>
                          <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-0">
                            <span className="font-medium text-slate-600 dark:text-dark-muted">RFC</span>
                            <span className="text-right sm:text-left break-all">{facturaSeleccionadaListado.cliente?.rfc || 'Sin RFC'}</span>
                          </div>
                          <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-0">
                            <span className="font-medium text-slate-600 dark:text-dark-muted">Total</span>
                            <span className="text-right sm:text-left">
                              {new Intl.NumberFormat('es-MX', {
                                style: 'currency',
                                currency: facturaSeleccionadaListado.moneda || 'MXN',
                              }).format(facturaSeleccionadaListado.total || 0)}
                            </span>
                          </div>
                          <div className="pt-2 sm:pt-3 border-t border-slate-200 dark:border-dark-border mt-2 flex w-full sm:justify-end">
                            <button
                              onClick={handleVerDescargarFacturaListado}
                              className="w-full sm:w-auto px-3 sm:px-4 py-1.5 sm:py-2 bg-slate-900 text-white rounded-lg text-xs font-medium hover:bg-slate-800"
                            >
                              Ver/Descargar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ),
            }] : []),
            {
              id: 'ventas',
              label: 'Ventas Facturadas',
              content: (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 sm:gap-4">
                    <div className="w-full sm:w-auto">
                      <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-1">
                        Buscar cliente
                      </label>
                      <input
                        type="text"
                        value={filtroClienteVentas}
                        onChange={(e) => setFiltroClienteVentas(e.target.value)}
                        placeholder="Nombre o RFC del cliente..."
                        className="w-full sm:w-72 px-3 sm:px-4 py-2 sm:py-2.5 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover"
                      />
                    </div>
                    <div className="flex w-full sm:w-auto sm:justify-end">
                      <button
                        onClick={handleCargarVentasFacturadas}
                        disabled={loadingVentas}
                        className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-2.5 bg-slate-900 text-white rounded-lg font-medium text-xs sm:text-sm transition-all duration-200 hover:bg-slate-800 hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {loadingVentas ? (
                          <span className="flex items-center gap-2">
                            <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            Cargando...
                          </span>
                        ) : (
                          'Cargar Ventas Facturadas'
                        )}
                      </button>
                    </div>
                  </div>
                  <ListaVentasFacturadas
                    ventas={ventasFacturadas.filter(venta => {
                      if (!filtroClienteVentas.trim()) return true
                      const filtro = filtroClienteVentas.toLowerCase().trim()
                      const nombreCompleto = `${venta.cliente.nombre} ${venta.cliente.apellidos}`.toLowerCase()
                      const rfc = (venta.cliente.rfc || '').toLowerCase()
                      return nombreCompleto.includes(filtro) || rfc.includes(filtro)
                    })}
                    loading={loadingVentas}
                    onVerFactura={handleVerFacturaVenta}
                  />
                </div>
              ),
            },
            {
              id: 'globales',
              label: 'Facturas Globales',
              content: (
                <div className="space-y-6">
                  <div className="flex w-full sm:justify-end">
                    <button
                      onClick={handleCargarFacturasGlobales}
                      disabled={loadingGlobales}
                      className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-2.5 bg-slate-900 text-white rounded-lg font-medium text-xs sm:text-sm transition-all duration-200 hover:bg-slate-800 hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {loadingGlobales ? (
                        <span className="flex items-center gap-2">
                          <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          Cargando...
                        </span>
                      ) : (
                        'Cargar Facturas Globales'
                      )}
                    </button>
                  </div>
                  <ListaFacturasGlobales
                    facturas={facturasGlobales}
                    loading={loadingGlobales}
                    onVerFactura={handleVerFacturaGlobal}
                  />
                </div>
              ),
            },
            {
              id: 'creditos',
              label: 'Ventas a Crédito',
              content: (
                <div className="space-y-6">
                  <div className="flex w-full sm:justify-end">
                    <button
                      onClick={handleCargarVentasCredito}
                      disabled={loadingCreditos}
                      className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-2.5 bg-slate-900 text-white rounded-lg font-medium text-xs sm:text-sm transition-all duration-200 hover:bg-slate-800 hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {loadingCreditos ? (
                        <span className="flex items-center gap-2">
                          <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          Cargando...
                        </span>
                      ) : (
                        'Cargar Ventas a Crédito'
                      )}
                    </button>
                  </div>
                  <ListaVentasCredito
                    creditos={creditosFacturados}
                    loading={loadingCreditos}
                    onVerFactura={handleVerFacturaCreditoOriginal}
                    onVerAbono={handleVerFacturaAbono}
                  />
                </div>
              ),
            },
          ]}
          activeTab={activeTab}
          onTabChange={(tabId) => {
            setActiveTab(tabId as 'clientes' | 'listado' | 'ventas' | 'globales' | 'creditos')
          }}
        />
      </div>

      <ModalCrearCliente
        isOpen={isModalClienteOpen}
        onClose={() => {
          setIsModalClienteOpen(false)
          setClienteEditar(null)
          setIdClienteLocalEditar(null)
          setSoloEditarCorreo(false)
        }}
        onSuccess={async (cliente) => {
          if (cliente) {
            if (clienteEditar) {
              setClientes(clientes.map(c => c && c.UID === cliente.UID ? cliente : c).filter((c): c is ClienteResponse['Data'] => c !== undefined))
              await showSuccess(`Cliente ${cliente.RazonSocial} (${cliente.RFC}) actualizado exitosamente`)
              // Si se abrió desde "Modificar correo", actualizar los emails en la factura que se está viendo
              // para que el botón Enviar tenga los correos actualizados y no quede bloqueado
              if (soloEditarCorreo) {
                setFacturaParaVer((prev) =>
                  prev
                    ? {
                        ...prev,
                        cliente: {
                          ...prev.cliente,
                          email: cliente.Contacto?.Email ?? prev.cliente.email,
                          email2: cliente.Contacto?.Email2 ?? prev.cliente.email2,
                          email3: cliente.Contacto?.Email3 ?? prev.cliente.email3
                        }
                      }
                    : prev
                )
              }
            } else {
              setClientes([...clientes, cliente])
              await showSuccess(`Cliente ${cliente.RazonSocial} (${cliente.RFC}) creado exitosamente`)
            }
            setClienteEditar(null)
            setIdClienteLocalEditar(null)
          }
        }}
        apiService={apiService}
        clienteEditar={clienteEditar}
        idClienteLocal={idClienteLocalEditar}
        soloEditarCorreo={soloEditarCorreo}
      />
      <ModalVerFactura
        isOpen={isModalVerFacturaOpen}
        onClose={() => {
          setIsModalVerFacturaOpen(false)
          setFacturaParaVer(null)
          if (facturaTabEnabled) {
            resetFacturaFlow()
          }
        }}
        factura={facturaParaVer}
        apiService={apiService}
        onCfdiCancel={(message) => {
          setCancelSuccessMessage(message)
          setShowCancelSuccessModal(true)
        }}
        onModificarCorreo={handleModificarCorreo}
      />
      {showCancelSuccessModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 dark:bg-black/60">
          <div className="bg-white dark:bg-dark-elevated rounded-xl shadow-xl max-w-md w-full mx-4 p-6">
            <h3 className="text-base font-medium text-slate-900 dark:text-dark-text mb-3">
              CFDI cancelado
            </h3>
            <p className="text-sm text-slate-600 dark:text-dark-muted mb-6">
              {cancelSuccessMessage || 'El CFDI se canceló exitosamente.'}
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={async () => {
                  setShowCancelSuccessModal(false)
                  setCancelSuccessMessage(null)
                  await handleCargarFacturas()
                }}
                className="px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-medium hover:bg-slate-800"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default FacturacionWidget

