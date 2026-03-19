import { useState, useMemo, useEffect } from 'react'
import type { Factura, Concepto, Cliente, ConfiguracionFactura, Impuesto } from '../../types/facturaWidget'
import { CATALOGO_FORMA_PAGO, CATALOGO_METODO_PAGO, CATALOGO_MONEDA } from '../../config/catalogosFacturacion'
import { showWarning } from '../../utils/sweetAlert'

interface FacturaFormProps {
  onSubmit: (factura: Omit<Factura, 'id' | 'subtotal' | 'totalImpuestos' | 'total'>) => void
  loading: boolean
  config: ConfiguracionFactura
  clienteInicial?: Cliente
  formasPagoCatalogo?: { key: string; name: string }[]
  metodosPagoCatalogo?: { key: string; name: string }[]
  monedasCatalogo?: { key: string; name: string }[]
  conceptosIniciales?: Concepto[]
  lugarExpedicion?: string // Código postal del lugar de expedición (sucursal)
}

const UNIDADES_SAT = [
  { value: 'H87', label: 'Pieza (H87)' },
  { value: 'MTR', label: 'Metro (MTR)' },
  { value: 'KGM', label: 'Kilogramo (KGM)' },
  { value: 'LTR', label: 'Litro (LTR)' },
  { value: 'HUR', label: 'Hora (HUR)' },
  { value: 'ACT', label: 'Actividad (ACT)' },
  { value: 'E48', label: 'Unidad de servicio (E48)' },
]

const REGIMENES_FISCALES = [
  { value: '601', label: 'General de Ley Personas Morales' },
  { value: '603', label: 'Personas Físicas con Actividades Empresariales' },
  { value: '605', label: 'Sueldos y Salarios e Ingresos Asimilados a Salarios' },
  { value: '606', label: 'Arrendamiento' },
  { value: '607', label: 'Régimen de Enajenación o Adquisición de Bienes' },
  { value: '608', label: 'Demás ingresos' },
  { value: '610', label: 'Residentes en el Extranjero sin Establecimiento' },
  { value: '611', label: 'Ingresos por Dividendos' },
  { value: '612', label: 'Personas Físicas con Actividades Empresariales y Profesionales' },
  { value: '614', label: 'Ingresos por intereses' },
  { value: '615', label: 'Régimen de los ingresos por obtención de premios' },
  { value: '616', label: 'Sin obligaciones fiscales' },
  { value: '620', label: 'Sociedades Cooperativas de Producción' },
  { value: '621', label: 'Incorporación Fiscal' },
  { value: '622', label: 'Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras' },
  { value: '623', label: 'Opcional para Grupos de Sociedades' },
  { value: '624', label: 'Coordinados' },
  { value: '625', label: 'Régimen de las Actividades Empresariales con ingresos a través de Plataformas Tecnológicas' },
  { value: '626', label: 'Régimen Simplificado de Confianza' },
  { value: '628', label: 'Hidrocarburos' },
  { value: '629', label: 'De los Regímenes Fiscales Preferentes y de las Empresas Multinacionales' },
  { value: '630', label: 'Enajenación de acciones en bolsa de valores' },
]

const USOS_CFDI = [
  { value: 'G01', label: 'Adquisición de mercancías' },
  { value: 'G02', label: 'Devoluciones, descuentos o bonificaciones' },
  { value: 'G03', label: 'Gastos en general' },
  { value: 'I01', label: 'Construcciones' },
  { value: 'I02', label: 'Mobilario y equipo de oficina por inversiones' },
  { value: 'I03', label: 'Equipo de transporte' },
  { value: 'I04', label: 'Equipo de computo y accesorios' },
  { value: 'I05', label: 'Dados, troqueles, moldes, matrices y herramental' },
  { value: 'I06', label: 'Comunicaciones telefónicas' },
  { value: 'I07', label: 'Comunicaciones satelitales' },
  { value: 'I08', label: 'Otra maquinaria y equipo' },
  { value: 'D01', label: 'Honorarios médicos, dentales y gastos hospitalarios' },
  { value: 'D02', label: 'Gastos médicos por incapacidad o discapacidad' },
  { value: 'D03', label: 'Gastos funerales' },
  { value: 'D04', label: 'Donativos' },
  { value: 'D05', label: 'Intereses reales efectivamente pagados por créditos hipotecarios' },
  { value: 'D06', label: 'Aportaciones voluntarias al SAR' },
  { value: 'D07', label: 'Primas por seguros de gastos médicos' },
  { value: 'D08', label: 'Gastos de transportación escolar obligatoria' },
  { value: 'D09', label: 'Depósitos en cuentas para el ahorro' },
  { value: 'D10', label: 'Pagos por servicios educativos' },
  { value: 'S01', label: 'Sin efectos fiscales' },
  { value: 'P01', label: 'Por definir' },
  { value: 'CP01', label: 'Pagos' },
  { value: 'CN01', label: 'Nómina' },
]

const FacturaForm = ({ onSubmit, loading, config, clienteInicial, formasPagoCatalogo, metodosPagoCatalogo, monedasCatalogo, conceptosIniciales, lugarExpedicion }: FacturaFormProps) => {
  const FORMA_PAGO_POR_DEFINIR = '99'
  const METODO_PAGO_PPD = 'PPD'
  const METODO_PAGO_PUE = 'PUE'

  const [cliente, setCliente] = useState<Cliente>({
    nombre: '',
    email: '',
    rfc: '',
    direccion: '',
    codigoPostal: '',
    telefono: '',
    regimenFiscal: '',
    usoCFDI: 'G03',
  })
  const [formaPago, setFormaPago] = useState<string>(config.formaPago || '03')
  const [metodoPago, setMetodoPago] = useState<string>(config.metodoPago || 'PUE')
  const [moneda, setMoneda] = useState<string>(config.moneda || 'MXN')

  const getDefaultFormaPagoForPUE = () => {
    const preferida = (config.formaPago || '03').toString()
    // Para PUE, evitar 99 (Por definir)
    if (preferida !== FORMA_PAGO_POR_DEFINIR) return preferida
    return '03'
  }

  useEffect(() => {
    if (clienteInicial) {
      setCliente(clienteInicial)
    }
  }, [clienteInicial])

  // Reglas SAT/CFDI:
  // - Si MetodoPago = PPD => FormaPago debe ser 99 (Por definir)
  // - Si MetodoPago = PUE => FormaPago no debe ser 99
  useEffect(() => {
    if (metodoPago === METODO_PAGO_PPD) {
      if (formaPago !== FORMA_PAGO_POR_DEFINIR) {
        setFormaPago(FORMA_PAGO_POR_DEFINIR)
      }
      return
    }
    if (metodoPago === METODO_PAGO_PUE) {
      if (formaPago === FORMA_PAGO_POR_DEFINIR) {
        setFormaPago(getDefaultFormaPagoForPUE())
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metodoPago])

  const [conceptos, setConceptos] = useState<Concepto[]>(() => {
    if (conceptosIniciales && conceptosIniciales.length > 0) {
      return conceptosIniciales
    }
    return [
      {
        descripcion: '',
        cantidad: 1,
        precioUnitario: 0,
        unidad: 'H87',
        impuestos: [{ tipo: 'IVA', tasa: 16, importe: 0 }],
      },
    ]
  })

  useEffect(() => {
    if (conceptosIniciales && conceptosIniciales.length > 0) {
      setConceptos(conceptosIniciales)
    }
  }, [conceptosIniciales])

  const handleClienteChange = (field: keyof Cliente, value: string) => {
    setCliente({ ...cliente, [field]: value })
  }

  const handleConceptoChange = (index: number, field: keyof Concepto, value: string | number) => {
    const nuevosConceptos = [...conceptos]
    nuevosConceptos[index] = { ...nuevosConceptos[index], [field]: value }
    
    if (field === 'cantidad' || field === 'precioUnitario') {
      const concepto = nuevosConceptos[index]
      const subtotalConcepto = concepto.cantidad * concepto.precioUnitario
      if (concepto.impuestos && concepto.impuestos.length > 0) {
        concepto.impuestos = concepto.impuestos.map(imp => ({
          ...imp,
          importe: subtotalConcepto * (imp.tasa / 100),
        }))
      }
    }
    
    setConceptos(nuevosConceptos)
  }

  const handleImpuestoChange = (conceptoIndex: number, impuestoIndex: number, field: keyof Impuesto, value: string | number) => {
    const nuevosConceptos = [...conceptos]
    const concepto = nuevosConceptos[conceptoIndex]
    const impuesto = concepto.impuestos?.[impuestoIndex]
    
    if (impuesto) {
      const nuevoImpuesto = { ...impuesto, [field]: value }
      if (field === 'tasa') {
        const subtotalConcepto = concepto.cantidad * concepto.precioUnitario
        nuevoImpuesto.importe = subtotalConcepto * (Number(value) / 100)
      }
      
      if (!concepto.impuestos) concepto.impuestos = []
      concepto.impuestos[impuestoIndex] = nuevoImpuesto
      setConceptos(nuevosConceptos)
    }
  }

  const agregarConcepto = () => {
    setConceptos([
      ...conceptos,
      {
        descripcion: '',
        cantidad: 1,
        precioUnitario: 0,
        unidad: 'H87',
        impuestos: [{ tipo: 'IVA', tasa: 16, importe: 0 }],
      },
    ])
  }

  const totales = useMemo(() => {
    const subtotal = conceptos.reduce((sum, concepto) => {
      return sum + (concepto.cantidad * concepto.precioUnitario)
    }, 0)

    const totalImpuestos = conceptos.reduce((sum, concepto) => {
      const impuestosConcepto = concepto.impuestos?.reduce((impSum, imp) => {
        return impSum + (imp.importe || 0)
      }, 0) || 0
      return sum + impuestosConcepto
    }, 0)

    return {
      subtotal,
      totalImpuestos,
      total: subtotal + totalImpuestos,
    }
  }, [conceptos])

  const eliminarConcepto = (index: number) => {
    if (conceptos.length > 1) {
      setConceptos(conceptos.filter((_, i) => i !== index))
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!cliente.nombre || !cliente.email) {
      await showWarning('Por favor completa los datos del cliente')
      return
    }

    // Validaciones de combinación MetodoPago / FormaPago
    if (metodoPago === METODO_PAGO_PPD && formaPago !== FORMA_PAGO_POR_DEFINIR) {
      await showWarning('Para PPD, la forma de pago debe ser 99 (Por definir). Se ajustará automáticamente.')
      setFormaPago(FORMA_PAGO_POR_DEFINIR)
      return
    }
    if (metodoPago === METODO_PAGO_PUE && formaPago === FORMA_PAGO_POR_DEFINIR) {
      await showWarning('Para PUE, selecciona una forma de pago distinta a 99 (Por definir).')
      return
    }

    if (conceptos.some(c => !c.descripcion || c.precioUnitario <= 0)) {
      await showWarning('Por favor completa todos los conceptos correctamente')
      return
    }

    const facturaData: Omit<Factura, 'id' | 'subtotal' | 'totalImpuestos' | 'total'> = {
      cliente,
      conceptos,
      fecha: new Date().toISOString().split('T')[0],
      moneda: config.moneda || 'MXN',
    }

    if (cliente.id) {
      facturaData.receptorId = cliente.id
    }

    facturaData.formaPago = formaPago
    facturaData.metodoPago = metodoPago
    facturaData.moneda = moneda || (config.moneda || 'MXN')

    // Agregar lugar de expedición (código postal de la sucursal)
    if (lugarExpedicion) {
      facturaData.lugarExpedicion = lugarExpedicion
    }

    onSubmit(facturaData)

    if (!clienteInicial) {
      setCliente({
        nombre: '',
        email: '',
        rfc: '',
        direccion: '',
        codigoPostal: '',
        telefono: '',
        regimenFiscal: '',
        usoCFDI: 'G03',
      })
    } else {
      setCliente(clienteInicial)
    }
    setConceptos([
      {
        descripcion: '',
        cantidad: 1,
        precioUnitario: 0,
        unidad: 'H87',
        impuestos: [{ tipo: 'IVA', tasa: 16, importe: 0 }],
      },
    ])
  }

  const formatearMoneda = (cantidad: number) => {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: moneda || config.moneda || 'MXN',
    }).format(cantidad)
  }

  return (
    <div className="space-y-4 sm:space-y-6 p-3 sm:p-0">
      <div className="flex items-center gap-2 sm:gap-3 mb-4 sm:mb-6">
        <div className="w-1 h-6 sm:h-8 bg-slate-900 dark:bg-dark-text rounded-full"></div>
        <h3 className="text-xl sm:text-2xl font-light text-slate-900 dark:text-dark-text">
          Nueva Factura
        </h3>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-6">
        <div className="bg-white dark:bg-dark-elevated rounded-xl border border-slate-200 dark:border-dark-border shadow-sm transition-all duration-200 hover:shadow-md p-4 sm:p-6">
          <h4 className="text-xs sm:text-sm font-medium text-slate-700 dark:text-dark-subtle mb-4 sm:mb-5 uppercase tracking-wide">Datos Cliente</h4>
          <div className="space-y-3 sm:space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-subtle mb-2">
                  Nombre o Razón Social *
                </label>
                <input
                  type="text"
                  value={cliente.nombre}
                  onChange={(e) => handleClienteChange('nombre', e.target.value)}
                  className="w-full px-4 py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-border"
                  placeholder="Ej: Juan Pérez"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-subtle mb-2">
                  Email *
                </label>
                <input
                  type="email"
                  value={cliente.email}
                  onChange={(e) => handleClienteChange('email', e.target.value)}
                  className="w-full px-4 py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-border"
                  placeholder="cliente@ejemplo.com"
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-subtle mb-2">
                  RFC
                </label>
                <input
                  type="text"
                  value={cliente.rfc}
                  onChange={(e) => handleClienteChange('rfc', e.target.value.toUpperCase())}
                  className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-border"
                  placeholder="XAXX010101000"
                  maxLength={13}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-subtle mb-2">
                  Teléfono
                </label>
                <input
                  type="tel"
                  value={cliente.telefono}
                  onChange={(e) => handleClienteChange('telefono', e.target.value)}
                  className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-border"
                  placeholder="5551234567"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-subtle mb-2">
                  Código Postal
                </label>
                <input
                  type="text"
                  value={cliente.codigoPostal}
                  onChange={(e) => handleClienteChange('codigoPostal', e.target.value)}
                  className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-border"
                  placeholder="01000"
                  maxLength={5}
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 dark:text-dark-subtle mb-1.5">
                Dirección
              </label>
              <input
                type="text"
                value={cliente.direccion}
                onChange={(e) => handleClienteChange('direccion', e.target.value)}
                className="w-full px-4 py-2.5 bg-white dark:bg-dark-input border border-gray-300 dark:border-dark-border rounded-lg text-gray-900 dark:text-dark-text focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                placeholder="Calle, número, colonia, ciudad"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-subtle mb-2">
                  Régimen
                </label>
                <select
                  value={cliente.regimenFiscal}
                  onChange={(e) => handleClienteChange('regimenFiscal', e.target.value)}
                  className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 hover:border-slate-300 dark:hover:border-dark-border"
                >
                  <option value="">Seleccionar...</option>
                  {REGIMENES_FISCALES.map(reg => (
                    <option key={reg.value} value={reg.value}>{reg.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-subtle mb-2">
                  Uso CFDI
                </label>
                <select
                  value={cliente.usoCFDI}
                  onChange={(e) => handleClienteChange('usoCFDI', e.target.value)}
                  className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 hover:border-slate-300 dark:hover:border-dark-border"
                >
                  {USOS_CFDI.map(uso => (
                    <option key={uso.value} value={uso.value}>{uso.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-subtle mb-2">
                  Forma de pago
                </label>
                <select
                  value={formaPago}
                  onChange={(e) => setFormaPago(e.target.value)}
                  disabled={metodoPago === METODO_PAGO_PPD}
                  className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 hover:border-slate-300 dark:hover:border-dark-border disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {(formasPagoCatalogo && formasPagoCatalogo.length > 0
                    ? formasPagoCatalogo.map(fp => ({ clave: fp.key, descripcion: fp.name }))
                    : CATALOGO_FORMA_PAGO
                  ).map(fp => (
                    <option key={fp.clave} value={fp.clave}>
                      {fp.clave} - {fp.descripcion}
                    </option>
                  ))}
                </select>
                {metodoPago === METODO_PAGO_PPD && (
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-dark-muted">
                    En PPD la forma de pago debe ser 99 (Por definir). La forma real se reporta en el Complemento de Pagos.
                  </p>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mt-3 sm:mt-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-subtle mb-2">
                  Método de pago
                </label>
                <select
                  value={metodoPago}
                  onChange={(e) => setMetodoPago(e.target.value)}
                  className="w-full px-4 py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 hover:border-slate-300 dark:hover:border-dark-border"
                >
                  {(metodosPagoCatalogo && metodosPagoCatalogo.length > 0
                    ? metodosPagoCatalogo.map(mp => ({ clave: mp.key, descripcion: mp.name }))
                    : CATALOGO_METODO_PAGO
                  ).map(mp => (
                    <option key={mp.clave} value={mp.clave}>
                      {mp.clave} - {mp.descripcion}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-subtle mb-2">
                  Moneda
                </label>
                <select
                  value={moneda}
                  onChange={(e) => setMoneda(e.target.value)}
                  className="w-full px-4 py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 hover:border-slate-300 dark:hover:border-dark-border"
                >
                  {(monedasCatalogo && monedasCatalogo.length > 0
                    ? monedasCatalogo.map(m => ({ clave: m.key, descripcion: m.name }))
                    : CATALOGO_MONEDA
                  ).map(m => (
                    <option key={m.clave} value={m.clave}>
                      {m.clave} - {m.descripcion}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-dark-elevated p-5 rounded-lg shadow-sm border border-gray-200 dark:border-dark-border">
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-0 mb-4 sm:mb-4">
            <div className="flex items-center gap-2">
              <div className="w-1 h-6 bg-green-600 rounded-full"></div>
              <h4 className="font-semibold text-sm sm:text-lg text-gray-800 dark:text-dark-text">Conceptos</h4>
            </div>
            <button
              type="button"
              onClick={agregarConcepto}
              className="w-full sm:w-auto px-3 sm:px-4 py-2 bg-green-600 text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-green-700 transition-colors flex items-center justify-center sm:justify-start gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Agregar
            </button>
          </div>
          <div className="space-y-3 sm:space-y-4 overflow-x-auto -mx-3 sm:mx-0">
            <div className="space-y-3 sm:space-y-4 min-w-min sm:min-w-full">
              {conceptos.map((concepto, index) => {
                const subtotalConcepto = concepto.cantidad * concepto.precioUnitario
                const impuestosConcepto = concepto.impuestos?.reduce((sum, imp) => {
                  return sum + (subtotalConcepto * imp.tasa / 100)
                }, 0) || 0
                const totalConcepto = subtotalConcepto + impuestosConcepto

                return (
                <div key={index} className="border border-slate-200 dark:border-dark-border rounded-lg p-3 sm:p-5 bg-slate-50/50 dark:bg-dark-surface">
                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-2 sm:gap-0 mb-3 sm:mb-4">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 bg-slate-900 dark:bg-dark-hover text-white rounded-full flex items-center justify-center text-xs font-medium">
                        {index + 1}
                      </span>
                      <span className="text-xs font-medium text-slate-600 dark:text-dark-subtle uppercase tracking-wide">
                        Item {index + 1}
                      </span>
                    </div>
                    {conceptos.length > 1 && (
                      <button
                        type="button"
                        onClick={() => eliminarConcepto(index)}
                        className="w-full sm:w-auto text-xs text-slate-400 dark:text-dark-muted hover:text-slate-600 dark:hover:text-dark-subtle transition-colors text-center sm:text-left"
                      >
                        Eliminar
                      </button>
                    )}
                  </div>
                  <div className="space-y-2 sm:space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 dark:text-dark-subtle mb-1.5">
                        Descripción *
                      </label>
                      <input
                        type="text"
                        placeholder="Ej: Consultoría"
                        value={concepto.descripcion}
                        onChange={(e) => handleConceptoChange(index, 'descripcion', e.target.value)}
                        className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-border"
                        required
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3">
                      <div>
                        <label className="block text-xs font-medium text-gray-600 dark:text-dark-subtle mb-1.5">
                          Cantidad
                        </label>
                        <input
                          type="number"
                          placeholder="1"
                          value={concepto.cantidad}
                          onChange={(e) => handleConceptoChange(index, 'cantidad', parseFloat(e.target.value) || 0)}
                          className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-border"
                          min="0.01"
                          step="0.01"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-600 dark:text-dark-subtle mb-1.5">
                          Unidad
                        </label>
                        <select
                          value={concepto.unidad}
                          onChange={(e) => handleConceptoChange(index, 'unidad', e.target.value)}
                          className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 hover:border-slate-300 dark:hover:border-dark-border"
                        >
                          {UNIDADES_SAT.map(uni => (
                            <option key={uni.value} value={uni.value}>{uni.label}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-600 dark:text-dark-subtle mb-1.5">
                          Precio
                        </label>
                        <input
                          type="number"
                          placeholder="0.00"
                          value={concepto.precioUnitario}
                          onChange={(e) => handleConceptoChange(index, 'precioUnitario', parseFloat(e.target.value) || 0)}
                          className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-border"
                          min="0"
                          step="0.01"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-600 dark:text-dark-subtle mb-1.5">
                          IVA
                        </label>
                        <select
                          value={concepto.impuestos?.[0]?.tasa || 16}
                          onChange={(e) => {
                            const tasa = parseFloat(e.target.value)
                            handleImpuestoChange(index, 0, 'tasa', tasa)
                          }}
                          className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 hover:border-slate-300 dark:hover:border-dark-border"
                        >
                          <option value="0">0%</option>
                          <option value="8">8%</option>
                          <option value="16">16%</option>
                        </select>
                      </div>
                    </div>
                    <div className="bg-slate-100 dark:bg-dark-hover rounded-lg p-3 sm:p-4 border border-slate-200 dark:border-dark-border text-xs sm:text-sm">
                      <div className="flex justify-between text-slate-600 dark:text-dark-subtle mb-1">
                        <span>Subtotal</span>
                        <span className="font-medium">{formatearMoneda(subtotalConcepto)}</span>
                      </div>
                      {impuestosConcepto > 0 && (
                        <div className="flex justify-between text-slate-600 dark:text-dark-subtle mb-2">
                          <span>IVA</span>
                          <span className="font-medium">{formatearMoneda(impuestosConcepto)}</span>
                        </div>
                      )}
                      <div className="flex justify-between mt-2 pt-2 border-t border-slate-300 dark:border-dark-border">
                        <span className="font-medium text-slate-900 dark:text-dark-text">Total</span>
                        <span className="font-semibold text-slate-900 dark:text-dark-text">{formatearMoneda(totalConcepto)}</span>
                      </div>
                    </div>
                  </div>
                </div>
                )
              })}
            </div>
          </div>
        </div>

        <div className="bg-slate-900 rounded-xl shadow-lg border border-slate-700 p-4 sm:p-6 text-white">
          <h4 className="text-xs sm:text-sm font-medium mb-3 sm:mb-5 uppercase tracking-wide text-slate-300">Resumen</h4>
          <div className="space-y-2 sm:space-y-3 text-xs sm:text-sm">
            <div className="flex justify-between">
              <span className="text-slate-300">Subtotal</span>
              <span className="font-medium text-white">{formatearMoneda(totales.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-300">IVA</span>
              <span className="font-medium text-white">{formatearMoneda(totales.totalImpuestos)}</span>
            </div>
            <div className="flex justify-between text-sm sm:text-lg pt-2 sm:pt-4 border-t border-slate-700">
              <span className="font-medium text-white">Total</span>
              <span className="font-semibold text-white text-base sm:text-xl">{formatearMoneda(totales.total)}</span>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full px-4 sm:px-6 py-2 sm:py-2.5 bg-slate-900 text-white rounded-lg font-medium text-xs sm:text-sm transition-all duration-200 hover:bg-slate-800 hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0"
        >
          {loading ? (
            <span className="flex items-center justify-center gap-2">
              <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              Creando...
            </span>
          ) : (
            'Crear Factura'
          )}
        </button>
      </form>
    </div>
  )
}

export default FacturaForm

