import { useState, useEffect } from 'react'
import type { ClienteCompleto, ClienteResponse } from '../../types/facturaWidget'
import FacturaBackendService from '../../services/facturaBackendService'
import api from '../../config/api'

interface ModalCrearClienteProps {
  isOpen: boolean
  onClose: () => void
  onSuccess?: (cliente: ClienteResponse['Data']) => void
  apiService: FacturaBackendService | null
  clienteEditar?: ClienteResponse['Data'] | null
  idClienteLocal?: number | null  // ID del cliente en la BD local para sincronización
  /** Si true, solo se pueden editar los campos de correo (email, email2, email3) */
  soloEditarCorreo?: boolean
}

const REGIMENES_FISCALES = [
  { value: '601', label: 'General de Ley Personas Morales' },
  { value: '603', label: 'Personas Físicas con Actividades Empresariales' },
  { value: '605', label: 'Sueldos y Salarios e Ingresos Asimilados a Salarios' },
  { value: '606', label: 'Arrendamiento' },
  { value: '608', label: 'Demás ingresos' },
  { value: '610', label: 'Residentes en el Extranjero sin Establecimiento' },
  { value: '611', label: 'Ingresos por Dividendos' },
  { value: '612', label: 'Personas Físicas con Actividades Empresariales y Profesionales' },
  { value: '615', label: 'Régimen de los ingresos por obtención de premios' },
  { value: '616', label: 'Sin obligaciones fiscales' },
  { value: '620', label: 'Sociedades Cooperativas de Producción' },
  { value: '621', label: 'Incorporación Fiscal' },
  { value: '622', label: 'Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras' },
  { value: '623', label: 'Opcional para Grupos de Sociedades' },
  { value: '624', label: 'Coordinados' },
  { value: '625', label: 'Régimen de las Actividades Empresariales con ingresos a través de Plataformas Tecnológicas' },
  { value: '626', label: 'Régimen Simplificado de Confianza' },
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

const ModalCrearCliente = ({ isOpen, onClose, onSuccess, apiService, clienteEditar, idClienteLocal, soloEditarCorreo = false }: ModalCrearClienteProps) => {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [esEmpresa, setEsEmpresa] = useState(false)
  const [cliente, setCliente] = useState<ClienteCompleto>({
    rfc: '',
    razons: '',
    codpos: '',
    email: '',
    usocfdi: 'G03',
    regimen: '601',
    pais: 'MEX',
  })

  const isEditMode = !!clienteEditar

  useEffect(() => {
    if (isOpen && clienteEditar) {
      setCliente({
        rfc: clienteEditar.RFC,
        razons: clienteEditar.RazonSocial,
        codpos: clienteEditar.CodigoPostal || '',
        email: clienteEditar.Contacto?.Email || '',
        usocfdi: clienteEditar.UsoCFDI || 'G03',
        regimen: clienteEditar.RegimenId,
        calle: clienteEditar.Calle,
        numero_exterior: clienteEditar.Numero,
        numero_interior: clienteEditar.Interior,
        colonia: clienteEditar.Colonia,
        ciudad: clienteEditar.Ciudad,
        delegacion: clienteEditar.Delegacion,
        localidad: '',
        estado: clienteEditar.Estado,
        pais: clienteEditar.Pais,
        numregidtrib: clienteEditar.NumRegIdTrib,
        nombre: clienteEditar.Contacto?.Nombre,
        apellidos: clienteEditar.Contacto?.Apellidos,
        telefono: clienteEditar.Contacto?.Telefono,
        email2: clienteEditar.Contacto?.Email2,
        email3: clienteEditar.Contacto?.Email3,
      })
      // Detectar si es empresa (no tiene apellidos)
      setEsEmpresa(!clienteEditar.Contacto?.Apellidos)
    } else if (isOpen && !clienteEditar) {
      setCliente({
        rfc: '',
        razons: '',
        codpos: '',
        email: '',
        usocfdi: 'G03',
        regimen: '601',
        pais: 'MEX',
      })
      setEsEmpresa(false)
    }
  }, [isOpen, clienteEditar])

  const handleChange = (field: keyof ClienteCompleto, value: string | number) => {
    setCliente({ ...cliente, [field]: value })
    setError(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!apiService) {
      setError('Servicio de API no disponible')
      return
    }

    setLoading(true)
    setError(null)

    try {
      let response
      if (isEditMode && clienteEditar) {
        response = await apiService.actualizarCliente(clienteEditar.UID, cliente)

        // ✅ NUEVO: Si hay un cliente local vinculado, actualizar también la BD local
        if (response.success && idClienteLocal) {
          try {
            console.log('📤 Sincronizando edición a BD local, id_cliente:', idClienteLocal)

            await api.put(`/clientes/${idClienteLocal}`, {
              // Datos personales
              nombre: cliente.nombre || '',
              apellidos: cliente.apellidos || '',
              email: cliente.email,
              email2: cliente.email2 || null,
              email3: cliente.email3 || null,
              telefono: cliente.telefono || null,

              // Datos fiscales
              rfc: cliente.rfc || null,
              razons: cliente.razons || null,
              usocfdi: cliente.usocfdi || null,
              regimen: cliente.regimen || null,
              numregidtrib: cliente.numregidtrib || null,

              // Dirección
              calle: cliente.calle || null,
              numero_exterior: cliente.numero_exterior || null,
              numero_interior: cliente.numero_interior || null,
              colonia: cliente.colonia || null,
              ciudad: cliente.ciudad || null,
              delegacion: cliente.delegacion || null,
              localidad: cliente.localidad || null,
              estado: cliente.estado || null,
              codpos: cliente.codpos || null,
              pais: cliente.pais || 'MEX',
            })

            console.log('✅ Cliente actualizado en BD local exitosamente')
          } catch (dbError: any) {
            console.error('⚠️ Error al actualizar en BD local:', dbError)
            // No fallar el proceso, el cliente ya se actualizó en Factura.com
            console.warn('⚠️ El cliente se actualizó en Factura.com pero no se sincronizó a la BD local')
          }
        }
      } else {
        // ✅ NUEVO FLUJO: Crear en Factura.com Y guardar en BD local
        response = await apiService.crearCliente(cliente)

        if (response.success && response.data) {
          // ✅ Guardar en BD local con el UID obtenido
          try {
            console.log('📥 Guardando cliente en BD local con UID:', response.data.UID)

            const dbResponse = await api.post('/clientes/con-factura-com', {
              // Datos personales
              nombre: cliente.nombre || '',
              apellidos: cliente.apellidos || '',
              email: cliente.email,
              email2: cliente.email2 || null,
              email3: cliente.email3 || null,
              telefono: cliente.telefono || null,

              // Datos fiscales
              rfc: cliente.rfc || null,
              razons: cliente.razons || null,
              usocfdi: cliente.usocfdi || null,
              regimen: cliente.regimen || null,
              numregidtrib: cliente.numregidtrib || null,

              // Dirección
              calle: cliente.calle || null,
              numero_exterior: cliente.numero_exterior || null,
              numero_interior: cliente.numero_interior || null,
              colonia: cliente.colonia || null,
              ciudad: cliente.ciudad || null,
              delegacion: cliente.delegacion || null,
              localidad: cliente.localidad || null,
              estado: cliente.estado || null,
              codpos: cliente.codpos || null,
              pais: cliente.pais || 'MEX',

              // ✅ CRÍTICO: UID de Factura.com
              factura_com_uid: response.data.UID
            })

            if (dbResponse.data.isDuplicate || dbResponse.data.wasUpdated) {
              console.log('ℹ️ Cliente ya existía en BD, se actualizó con UID')
            } else {
              console.log('✅ Cliente nuevo guardado en BD local exitosamente')
            }
          } catch (dbError: any) {
            console.error('⚠️ Error al guardar en BD local:', dbError)
            console.error('⚠️ Detalles del error:', {
              status: dbError.response?.status,
              statusText: dbError.response?.statusText,
              data: dbError.response?.data,
              message: dbError.message
            })
            // No fallar el proceso, el cliente ya está en Factura.com
            console.warn('⚠️ El cliente se creó en Factura.com pero no se guardó en la BD local')
          }
        }
      }

      if (response.success && response.data) {
        if (onSuccess) {
          onSuccess(response.data)
        }
        setCliente({
          rfc: '',
          razons: '',
          codpos: '',
          email: '',
          usocfdi: 'G03',
          regimen: '601',
          pais: 'MEX',
        })
        onClose()
      } else {
        setError(response.error || `Error al ${isEditMode ? 'actualizar' : 'crear'} el cliente`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido')
    } finally {
      setLoading(false)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black bg-opacity-50 animate-fade-in">
      <div className="bg-white dark:bg-dark-elevated rounded-xl shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto animate-slide-in">
        <div className="sticky top-0 bg-white dark:bg-dark-elevated border-b border-slate-200 dark:border-dark-border px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between">
          <h2 className="text-lg sm:text-xl font-light text-slate-900 dark:text-dark-text">
            {soloEditarCorreo ? 'Modificar correo' : isEditMode ? 'Editar Cliente' : 'Crear Cliente'}
          </h2>
          <button
            onClick={onClose}
            className="text-slate-400 dark:text-dark-muted hover:text-slate-600 dark:hover:text-dark-subtle transition-colors"
            disabled={loading}
          >
            <svg className="w-5 sm:w-6 h-5 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 sm:space-y-6">
          {error && (
            <div className="p-4 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-lg">
              <p className="text-sm text-red-700 dark:text-red-400">{error}</p>
            </div>
          )}

          <div className="space-y-3 sm:space-y-4">
            <h3 className="text-xs sm:text-sm font-medium text-slate-700 dark:text-dark-subtle uppercase tracking-wide">Información Fiscal</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">
                  RFC <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={cliente.rfc}
                  onChange={(e) => handleChange('rfc', e.target.value.toUpperCase())}
                  required
                  disabled={soloEditarCorreo}
                  className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover disabled:bg-slate-50 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                  placeholder="XIA190128J61"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">
                  Razón Social <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={cliente.razons}
                  onChange={(e) => handleChange('razons', e.target.value)}
                  required
                  disabled={soloEditarCorreo}
                  className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover disabled:bg-slate-50 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                  placeholder="RAZON SOCIAL"
                />
                <p className="mt-1 text-xs text-slate-500">Sin el régimen capital (S.A. DE C.V., etc.)</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">
                  Código Postal <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={cliente.codpos || ''}
                  onChange={(e) => handleChange('codpos', e.target.value)}
                  required
                  maxLength={5}
                  pattern="[0-9]{5}"
                  disabled={soloEditarCorreo}
                  className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover disabled:bg-slate-50 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                  placeholder="01234"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">
                  Email <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  value={cliente.email}
                  onChange={(e) => handleChange('email', e.target.value)}
                  required
                  className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover disabled:bg-slate-50 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                  placeholder="cliente@ejemplo.com"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">
                  Régimen Fiscal <span className="text-red-500">*</span>
                </label>
                <select
                  value={cliente.regimen}
                  onChange={(e) => handleChange('regimen', e.target.value)}
                  required
                  disabled={soloEditarCorreo}
                  className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent hover:border-slate-300 dark:hover:border-dark-hover disabled:bg-slate-50 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                >
                  {REGIMENES_FISCALES.map(reg => (
                    <option key={reg.value} value={reg.value}>{reg.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">
                  Uso CFDI
                </label>
                <select
                  value={cliente.usocfdi || 'G03'}
                  onChange={(e) => handleChange('usocfdi', e.target.value)}
                  disabled={soloEditarCorreo}
                  className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent hover:border-slate-300 dark:hover:border-dark-hover disabled:bg-slate-50 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                >
                  {USOS_CFDI.map(uso => (
                    <option key={uso.value} value={uso.value}>{uso.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">
                  País <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={cliente.pais}
                  onChange={(e) => handleChange('pais', e.target.value.toUpperCase())}
                  required
                  disabled={soloEditarCorreo}
                  className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover disabled:bg-slate-50 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                  placeholder="MEX"
                  maxLength={3}
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 sm:space-y-4">
            <h3 className="text-xs sm:text-sm font-medium text-slate-700 dark:text-dark-subtle uppercase tracking-wide">Domicilio</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">Calle</label>
                <input
                  type="text"
                  value={cliente.calle || ''}
                  onChange={(e) => handleChange('calle', e.target.value)}
                  disabled={soloEditarCorreo}
                  className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover disabled:bg-slate-50 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                  placeholder="AV. CIRCUNVALACION"
                />
              </div>
              <div className="grid grid-cols-2 gap-2 sm:gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">Ext</label>
                  <input
                    type="text"
                    value={cliente.numero_exterior || ''}
                    onChange={(e) => handleChange('numero_exterior', e.target.value)}
                    disabled={soloEditarCorreo}
                    className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover disabled:bg-slate-50 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                    placeholder="7947"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">Int</label>
                  <input
                    type="text"
                    value={cliente.numero_interior || ''}
                    onChange={(e) => handleChange('numero_interior', e.target.value)}
                    disabled={soloEditarCorreo}
                    className="w-full px-3 sm:px-4 py-2 sm:py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-xs sm:text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover disabled:bg-slate-50 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                    placeholder="B-1"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">Colonia</label>
                <input
                  type="text"
                  value={cliente.colonia || ''}
                  onChange={(e) => handleChange('colonia', e.target.value)}
                  disabled={soloEditarCorreo}
                  className="w-full px-4 py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover disabled:bg-slate-50 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                  placeholder="Militar"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">Ciudad</label>
                <input
                  type="text"
                  value={cliente.ciudad || ''}
                  onChange={(e) => handleChange('ciudad', e.target.value)}
                  disabled={soloEditarCorreo}
                  className="w-full px-4 py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover disabled:bg-slate-50 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                  placeholder="SANTIAGO DE QUERETARO"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">Delegación</label>
                <input
                  type="text"
                  value={cliente.delegacion || ''}
                  onChange={(e) => handleChange('delegacion', e.target.value)}
                  disabled={soloEditarCorreo}
                  className="w-full px-4 py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover disabled:bg-slate-50 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                  placeholder="NAVARRO"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">Localidad</label>
                <input
                  type="text"
                  value={cliente.localidad || ''}
                  onChange={(e) => handleChange('localidad', e.target.value)}
                  disabled={soloEditarCorreo}
                  className="w-full px-4 py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover disabled:bg-slate-50 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                  placeholder="JALPAN DE SERRA"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">Estado</label>
                <input
                  type="text"
                  value={cliente.estado || ''}
                  onChange={(e) => handleChange('estado', e.target.value)}
                  disabled={soloEditarCorreo}
                  className="w-full px-4 py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover disabled:bg-slate-50 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                  placeholder="QUERETARO"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 sm:space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs sm:text-sm font-medium text-slate-700 dark:text-dark-subtle uppercase tracking-wide">Contacto</h3>
              <label className={`flex items-center space-x-2 ${soloEditarCorreo ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}>
                <input
                  type="checkbox"
                  checked={esEmpresa}
                  onChange={(e) => {
                    if (soloEditarCorreo) return
                    setEsEmpresa(e.target.checked)
                    if (e.target.checked) {
                      handleChange('apellidos', '')
                    }
                  }}
                  disabled={soloEditarCorreo}
                  className="w-4 h-4 text-slate-900 border-slate-300 rounded focus:ring-slate-900 focus:ring-2"
                />
                <span className="text-xs font-medium text-slate-600 dark:text-dark-muted">Es empresa</span>
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div className={esEmpresa ? 'sm:col-span-2' : ''}>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">
                  {esEmpresa ? 'Nombre de la Empresa' : 'Nombre'}
                </label>
                <input
                  type="text"
                  value={cliente.nombre || ''}
                  onChange={(e) => handleChange('nombre', e.target.value)}
                  disabled={soloEditarCorreo}
                  className="w-full px-4 py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover disabled:bg-slate-50 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                  placeholder={esEmpresa ? "NOMBRE DE LA EMPRESA" : "SAUL"}
                />
              </div>
              {!esEmpresa && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">Apellidos</label>
                  <input
                    type="text"
                    value={cliente.apellidos || ''}
                    onChange={(e) => handleChange('apellidos', e.target.value)}
                    disabled={soloEditarCorreo}
                    className="w-full px-4 py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover disabled:bg-slate-50 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                    placeholder="ESTRADA"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">Teléfono</label>
                <input
                  type="text"
                  value={cliente.telefono || ''}
                  onChange={(e) => handleChange('telefono', e.target.value)}
                  disabled={soloEditarCorreo}
                  className="w-full px-4 py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover disabled:bg-slate-50 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                  placeholder="3344556677"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">Email Alternativo 2</label>
                <input
                  type="email"
                  value={cliente.email2 || ''}
                  onChange={(e) => handleChange('email2', e.target.value)}
                  className="w-full px-4 py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover"
                  placeholder="altemail@mail.com"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">Email Alternativo 3</label>
                <input
                  type="email"
                  value={cliente.email3 || ''}
                  onChange={(e) => handleChange('email3', e.target.value)}
                  className="w-full px-4 py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover"
                  placeholder="emailrespaldo@mail.com"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-dark-muted mb-2">Número de Registro Fiscal (Extranjero)</label>
                <input
                  type="text"
                  value={cliente.numregidtrib || ''}
                  onChange={(e) => handleChange('numregidtrib', e.target.value)}
                  disabled={soloEditarCorreo}
                  className="w-full px-4 py-3 bg-white dark:bg-dark-input border border-slate-200 dark:border-dark-border rounded-lg text-sm text-slate-900 dark:text-dark-text transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent placeholder:text-slate-400 dark:placeholder:text-dark-muted hover:border-slate-300 dark:hover:border-dark-hover disabled:bg-slate-50 dark:disabled:bg-dark-surface disabled:cursor-not-allowed"
                  placeholder="Solo para residentes en el extranjero"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row gap-2 sm:gap-3 pt-4 border-t border-slate-200 dark:border-dark-border">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-2.5 bg-white dark:bg-dark-elevated border border-slate-200 dark:border-dark-border text-slate-700 dark:text-dark-subtle rounded-lg font-medium text-xs sm:text-sm transition-all duration-200 hover:bg-slate-50 dark:hover:bg-dark-hover hover:border-slate-300 dark:hover:border-dark-hover disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-2.5 bg-slate-900 text-white rounded-lg font-medium text-xs sm:text-sm transition-all duration-200 hover:bg-slate-800 hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  {isEditMode ? 'Actualizando...' : 'Creando...'}
                </span>
              ) : (
                isEditMode ? 'Actualizar' : 'Crear'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default ModalCrearCliente

