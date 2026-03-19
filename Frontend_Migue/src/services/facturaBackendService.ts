// src/services/facturaBackendService.ts
// Servicio que usa el backend como proxy hacia Factura.com
// Evita problemas de CORS y centraliza las credenciales

import api from '../config/api'; // axios configurado con baseURL del backend
import type {
  Factura,
  FacturaResponse,
  ConfiguracionFactura,
  ListarFacturasParams,
  ClienteCompleto,
  ClienteResponse,
  ClienteCombinado
} from '../types/facturaWidget'

class FacturaBackendService {
  private config: ConfiguracionFactura

  constructor(config: ConfiguracionFactura) {
    this.config = config
  }

  /**
   * Obtiene los headers para enviar al backend
   * El backend usa sus propias credenciales del .env, no necesita recibirlas del frontend
   */
  private getHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      // El backend usa sus propias credenciales del .env
      // Solo enviamos el plugin si está configurado
      ...(this.config.plugin && { 'F-PLUGIN': this.config.plugin }),
    }
  }

  // ==================== MÉTODOS DE CFDI ====================

  async crearFactura(factura: Omit<Factura, 'id'>): Promise<FacturaResponse> {
    try {
      let receptor: any
      if (factura.receptorId) {
        receptor = { UID: factura.receptorId }
      } else {
        receptor = {
          Rfc: factura.cliente.rfc || '',
          Nombre: factura.cliente.nombre || '',
          UsoCFDI: factura.cliente.usoCFDI || 'G03',
          RegimenFiscal: factura.cliente.regimenFiscal || '',
          DomicilioFiscalReceptor: factura.cliente.codigoPostal || '',
        }
      }

      const conceptos = factura.conceptos.map(concepto => {
        const importe = concepto.cantidad * concepto.precioUnitario;

        // ✅ Construir estructura correcta de Impuestos para CFDI 4.0
        const impuestosTraslados = concepto.impuestos?.map(imp => ({
          Base: importe.toFixed(2),
          Impuesto: imp.tipo === 'IVA' ? '002' : imp.tipo === 'IEPS' ? '003' : '001',
          TipoFactor: 'Tasa',
          TasaOCuota: (imp.tasa / 100).toFixed(6), // Convertir 16 a 0.160000
          Importe: imp.importe.toFixed(2),
        })) || [];

        return {
          ClaveProdServ: concepto.ClaveProdServ || '01010101',
          Cantidad: concepto.cantidad.toString(),
          ClaveUnidad: concepto.ClaveUnidad || concepto.unidad || 'H87',
          Unidad: concepto.unidad || 'Pieza',
          Descripcion: concepto.descripcion,
          ValorUnitario: concepto.precioUnitario.toFixed(2),
          Importe: importe.toFixed(2),
          ObjetoImp: concepto.ObjetoImp || '02',
          Impuestos: {
            Traslados: impuestosTraslados
          },
        }
      })

      const facturaData: any = {
        TipoDocumento: 'factura',
        Receptor: receptor,
        Conceptos: conceptos,
        UsoCFDI: factura.cliente.usoCFDI || 'G03',
        Serie: factura.serie || this.config.serie,
        Moneda: factura.moneda || this.config.moneda || 'MXN',
      }

      if (factura.metodoPago || this.config.metodoPago) {
        facturaData.MetodoPago = factura.metodoPago || this.config.metodoPago
      }
      if (factura.formaPago || this.config.formaPago) {
        facturaData.FormaPago = factura.formaPago || this.config.formaPago
      }

      // Agregar lugar de expedición (código postal de la sucursal)
      if (factura.lugarExpedicion) {
        facturaData.LugarExpedicion = factura.lugarExpedicion
        console.log(`📍 LugarExpedicion incluido en factura: ${factura.lugarExpedicion}`)
      }

      const response = await api.post('/v4/cfdi40/create', facturaData, {
        headers: this.getHeaders()
      })
      
      const data = response.data
      
      if (data && typeof data === 'object') {
        if (data.response === 'error' || data.success === false || data.status === 'error') {
          const errorMsg = data.message || data.error || 'Error desconocido al crear la factura'
          if (typeof errorMsg === 'object') {
            const errorText = Object.entries(errorMsg)
              .map(([field, messages]) => `${field}: ${Array.isArray(messages) ? messages.join(', ') : messages}`)
              .join('; ')
            return {
              success: false,
              error: errorText,
            }
          }
          return {
            success: false,
            error: typeof errorMsg === 'string' ? errorMsg : 'Error desconocido al crear la factura',
          }
        }
        
        if (data.success === true || data.status === 'success' || data.response === 'success') {
          const facturaData = data.data || data.Data || data
          // Mapear el UID del CFDI al campo id
          if (facturaData && !facturaData.id) {
            facturaData.id = facturaData.UID || facturaData.uid || facturaData.cfdi_uid || facturaData.uuid
          }
          return {
            success: true,
            data: facturaData,
          }
        }
        
        if (data.data || data.Data) {
          const facturaData = data.data || data.Data
          if (facturaData && !facturaData.id) {
            facturaData.id = facturaData.UID || facturaData.uid || facturaData.cfdi_uid || facturaData.uuid
          }
          return {
            success: true,
            data: facturaData,
          }
        }
      }
      
      // Mapear el UID del CFDI al campo id si la respuesta es directa
      if (data && typeof data === 'object' && !data.id) {
        data.id = data.UID || data.uid || data.cfdi_uid || data.uuid
      }
      
      return {
        success: true,
        data: data,
      }
    } catch (error: any) {
      console.error('crearFactura - Excepción capturada:', error)
      return {
        success: false,
        error: error?.response?.data?.message || error?.message || 'Error desconocido',
      }
    }
  }

  async obtenerFactura(id: string): Promise<FacturaResponse> {
    try {
      const response = await api.get(`/v4/cfdi40/${id}`, {
        headers: this.getHeaders()
      })
      return {
        success: true,
        data: response.data
      }
    } catch (error: any) {
      return {
        success: false,
        error: error?.response?.data?.message || error?.message || 'Error desconocido',
      }
    }
  }

  async listarFacturas(params?: ListarFacturasParams): Promise<{ success: boolean; data?: Factura[]; error?: string }> {
    try {
      const response = await api.post('/v4/cfdi/list', params || {}, {
        headers: this.getHeaders()
      })

      const data = response.data

      if (data && typeof data === 'object' && data.status === 'error') {
        const errorMsg = data.message || 'Error al listar CFDI'
        return {
          success: false,
          error: typeof errorMsg === 'string' ? errorMsg : 'Error al listar CFDI',
        }
      }

      if (data && typeof data === 'object' && Array.isArray(data.data)) {
        const facturasApi = data.data as any[]

        const facturas: Factura[] = facturasApi.map((item) => {
          const subtotalNumber = item.Subtotal ? Number(item.Subtotal) : 0
          const totalNumber = item.Total ? Number(item.Total) : 0
          const totalImpuestos = totalNumber - subtotalNumber
          const esComplemento = item.EsComplementoPago === true
          const montoPagoReal = esComplemento && item.MontoPagoReal ? Number(item.MontoPagoReal) : undefined

          let estado: Factura['estado'] = 'pendiente'
          const rawStatus = (item.Status || '').toString().toLowerCase()
          if (rawStatus.includes('cancel')) {
            estado = 'cancelada'
          } else if (rawStatus.includes('pag')) {
            estado = 'pagada'
          } else if (rawStatus.includes('envi') || rawStatus.includes('vigen') || rawStatus === '') {
            estado = 'pagada'
          }

          return {
            id: item.UID || item.UUID,
            serie: undefined,
            folio: item.Folio,
            fecha: item.FechaTimbrado,
            cliente: {
              nombre: item.RazonSocialReceptor,
              email: '',
              rfc: item.Receptor,
            },
            conceptos: [],
            subtotal: subtotalNumber,
            totalImpuestos: totalImpuestos > 0 ? totalImpuestos : 0,
            total: esComplemento && montoPagoReal ? montoPagoReal : totalNumber,
            moneda: 'MXN',
            estado,
            esComplementoPago: esComplemento,
            montoPagoReal,
          }
        })

        return {
          success: true,
          data: facturas,
        }
      }

      // Si viene en formato Data (del backend)
      if (data && typeof data === 'object' && Array.isArray(data.Data)) {
        const facturasApi = data.Data as any[]

        const facturas: Factura[] = facturasApi.map((item) => {
          const subtotalNumber = item.Subtotal ? Number(item.Subtotal) : 0
          const totalNumber = item.Total ? Number(item.Total) : 0
          const totalImpuestos = totalNumber - subtotalNumber
          const esComplemento = item.EsComplementoPago === true
          const montoPagoReal = esComplemento && item.MontoPagoReal ? Number(item.MontoPagoReal) : undefined

          let estado: Factura['estado'] = 'pendiente'
          const rawStatus = (item.Status || '').toString().toLowerCase()
          if (rawStatus.includes('cancel')) {
            estado = 'cancelada'
          } else if (rawStatus.includes('pag')) {
            estado = 'pagada'
          } else if (rawStatus.includes('envi') || rawStatus.includes('vigen') || rawStatus === '') {
            estado = 'pagada'
          }

          return {
            id: item.UID || item.UUID,
            serie: undefined,
            folio: item.Folio,
            fecha: item.FechaTimbrado,
            cliente: {
              nombre: item.RazonSocialReceptor,
              email: '',
              rfc: item.Receptor,
            },
            conceptos: [],
            subtotal: subtotalNumber,
            totalImpuestos: totalImpuestos > 0 ? totalImpuestos : 0,
            total: esComplemento && montoPagoReal ? montoPagoReal : totalNumber,
            moneda: 'MXN',
            estado,
            esComplementoPago: esComplemento,
            montoPagoReal,
          }
        })

        return {
          success: true,
          data: facturas,
        }
      }

      console.warn('listarFacturas - Formato de respuesta desconocido:', data)
      return {
        success: false,
        error: 'Formato de respuesta desconocido de la API al listar CFDI',
      }
    } catch (error: any) {
      console.error('listarFacturas - Error:', error)
      return {
        success: false,
        error: error?.response?.data?.message || error?.message || 'Error desconocido',
      }
    }
  }

  async cancelarFactura(
    id: string,
    motivo: string,
    folioSustituto?: string
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      const payload: any = { motivo }
      if (motivo === '01') {
        payload.folioSustituto = folioSustituto || ''
      }

      const response = await api.post(`/v4/cfdi40/${id}/cancel`, payload, {
        headers: this.getHeaders()
      })

      const data = response.data

      if (data.response === 'error') {
        let msg: any = data.message || 'Error al cancelar CFDI'
        if (msg && typeof msg === 'object') {
          msg = Object.entries(msg)
            .map(([field, messages]) =>
              `${field}: ${Array.isArray(messages) ? messages.join(', ') : String(messages)}`
            )
            .join('; ')
        }
        return {
          success: false,
          error: typeof msg === 'string' ? msg : 'Error al cancelar CFDI',
        }
      }

      return {
        success: true,
        message: data.message || 'CFDI cancelado correctamente.',
      }
    } catch (error: any) {
      return {
        success: false,
        error: error?.response?.data?.message || error?.message || 'Error desconocido al cancelar CFDI',
      }
    }
  }

  async descargarCfdiPdf(cfdiUid: string): Promise<Blob> {
    const response = await api.get(`/v4/cfdi40/${cfdiUid}/pdf`, {
      headers: this.getHeaders(),
      responseType: 'blob'
    })
    return response.data
  }

  async descargarCfdiXml(cfdiUid: string): Promise<Blob> {
    const response = await api.get(`/v4/cfdi40/${cfdiUid}/xml`, {
      headers: this.getHeaders(),
      responseType: 'blob'
    })
    return response.data
  }

  async obtenerCatalogoFormaPago(): Promise<{ success: boolean; data?: { key: string; name: string }[]; error?: string }> {
    try {
      const response = await api.get('/v3/catalogo/FormaPago', {
        headers: this.getHeaders()
      })

      const data = response.data

      if (data && data.response === 'success' && Array.isArray(data.data)) {
        return {
          success: true,
          data: data.data as { key: string; name: string }[],
        }
      }

      // Si viene en formato Data
      if (data && data.status === 'success' && Array.isArray(data.Data)) {
        return {
          success: true,
          data: data.Data as { key: string; name: string }[],
        }
      }

      return {
        success: false,
        error: data?.message || 'No se pudo obtener el catálogo de forma de pago',
      }
    } catch (error: any) {
      return {
        success: false,
        error: error?.response?.data?.message || error?.message || 'Error desconocido al obtener catálogo de forma de pago',
      }
    }
  }

  async obtenerCatalogoMetodoPago(): Promise<{ success: boolean; data?: { key: string; name: string }[]; error?: string }> {
    try {
      const response = await api.get('/v3/catalogo/MetodoPago', {
        headers: this.getHeaders()
      })

      const data = response.data

      if (data && data.response === 'success' && Array.isArray(data.data)) {
        return {
          success: true,
          data: data.data as { key: string; name: string }[],
        }
      }

      // Si viene en formato Data
      if (data && data.status === 'success' && Array.isArray(data.Data)) {
        return {
          success: true,
          data: data.Data as { key: string; name: string }[],
        }
      }

      return {
        success: false,
        error: data?.message || 'No se pudo obtener el catálogo de método de pago',
      }
    } catch (error: any) {
      return {
        success: false,
        error: error?.response?.data?.message || error?.message || 'Error desconocido al obtener catálogo de método de pago',
      }
    }
  }

  async obtenerCatalogoMoneda(): Promise<{ success: boolean; data?: { key: string; name: string }[]; error?: string }> {
    try {
      const response = await api.get('/v3/catalogo/Moneda', {
        headers: this.getHeaders()
      })

      const data = response.data

      if (data && data.response === 'success' && Array.isArray(data.data)) {
        return {
          success: true,
          data: data.data as { key: string; name: string }[],
        }
      }

      // Si viene en formato Data
      if (data && data.status === 'success' && Array.isArray(data.Data)) {
        return {
          success: true,
          data: data.Data as { key: string; name: string }[],
        }
      }

      return {
        success: false,
        error: data?.message || 'No se pudo obtener el catálogo de monedas',
      }
    } catch (error: any) {
      return {
        success: false,
        error: error?.response?.data?.message || error?.message || 'Error desconocido al obtener catálogo de monedas',
      }
    }
  }

  async enviarCfdiEmail(cfdiUid: string, email?: string): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      // Si se proporciona un email específico, añadirlo como query param
      const url = email
        ? `/v4/cfdi40/${cfdiUid}/email?email=${encodeURIComponent(email)}`
        : `/v4/cfdi40/${cfdiUid}/email`

      const response = await api.get(url, {
        headers: this.getHeaders()
      })

      const data = response.data

      if (data.response === 'error') {
        const msg = data.message || 'Error al enviar CFDI'
        return { success: false, error: msg }
      }

      return {
        success: true,
        message: data.message || 'CFDI enviado correctamente por correo.',
      }
    } catch (error: any) {
      return {
        success: false,
        error: error?.response?.data?.message || error?.message || 'Error desconocido al enviar CFDI por correo',
      }
    }
  }

  /**
   * Envía el CFDI a múltiples correos electrónicos
   * Hace una llamada por cada email proporcionado
   */
  async enviarCfdiEmailMultiple(cfdiUid: string, emails: string[]): Promise<{
    success: boolean;
    message?: string;
    error?: string;
    enviados: string[];
    fallidos: { email: string; error: string }[];
  }> {
    const enviados: string[] = []
    const fallidos: { email: string; error: string }[] = []

    // Filtrar emails vacíos o inválidos
    const emailsValidos = emails.filter(email => email && email.trim() && email.includes('@'))

    if (emailsValidos.length === 0) {
      return {
        success: false,
        error: 'No hay correos electrónicos válidos para enviar',
        enviados: [],
        fallidos: []
      }
    }

    // Enviar a cada email
    for (const email of emailsValidos) {
      try {
        const result = await this.enviarCfdiEmail(cfdiUid, email.trim())
        if (result.success) {
          enviados.push(email)
        } else {
          fallidos.push({ email, error: result.error || 'Error desconocido' })
        }
      } catch (error: any) {
        fallidos.push({
          email,
          error: error?.message || 'Error desconocido'
        })
      }
    }

    // Determinar el resultado general
    const todosExitosos = fallidos.length === 0
    const algunoExitoso = enviados.length > 0

    if (todosExitosos) {
      return {
        success: true,
        message: `CFDI enviado correctamente a ${enviados.length} correo(s): ${enviados.join(', ')}`,
        enviados,
        fallidos
      }
    } else if (algunoExitoso) {
      return {
        success: true,
        message: `CFDI enviado a ${enviados.length} de ${emailsValidos.length} correo(s). Exitosos: ${enviados.join(', ')}. Fallidos: ${fallidos.map(f => f.email).join(', ')}`,
        enviados,
        fallidos
      }
    } else {
      return {
        success: false,
        error: `No se pudo enviar el CFDI a ningún correo. Errores: ${fallidos.map(f => `${f.email}: ${f.error}`).join('; ')}`,
        enviados,
        fallidos
      }
    }
  }

  // ==================== MÉTODOS DE CLIENTES ====================

  async crearCliente(cliente: ClienteCompleto): Promise<{ success: boolean; data?: ClienteResponse['Data']; error?: string }> {
    try {
      const response = await api.post('/v1/clients/create', cliente, {
        headers: this.getHeaders()
      })

      const data = response.data

      if (data.status === 'success' && data.Data) {
        return {
          success: true,
          data: data.Data,
        }
      } else {
        let errorMessage = 'Error al crear el cliente'
        if (data.message) {
          if (typeof data.message === 'string') {
            errorMessage = data.message
          } else if (typeof data.message === 'object') {
            const errors = Object.entries(data.message)
              .map(([field, messages]) => `${field}: ${Array.isArray(messages) ? messages.join(', ') : String(messages)}`)
              .join('; ')
            errorMessage = errors
          }
        }
        return {
          success: false,
          error: errorMessage,
        }
      }
    } catch (error: any) {
      console.error('crearCliente - Error:', error)
      return {
        success: false,
        error: error?.response?.data?.message || error?.message || 'Error desconocido',
      }
    }
  }

  /**
   * Añadir email adicional (email2) al cliente en Factura.com.
   * El backend obtiene el cliente por UID, mergea email2 y actualiza.
   */
  async agregarEmail2AlCliente(uid: string, email2: string): Promise<{ success: boolean; message?: string; error?: string }> {
    console.log('[facturaBackendService] agregarEmail2AlCliente: uid=', uid, 'email2=', email2)
    try {
      const response = await api.post(`/v1/clients/${uid}/email-adicional`, { email2 }, {
        headers: this.getHeaders()
      })
      const data = response.data
      console.log('[facturaBackendService] email-adicional response:', response.status, data)
      if (data.response === 'success') {
        return { success: true, message: data.message || 'Email adicional guardado' }
      }
      return {
        success: false,
        error: data.message || 'Error al guardar el email adicional',
      }
    } catch (error: any) {
      console.error('[facturaBackendService] email-adicional error:', error?.response?.status, error?.response?.data, error?.message)
      return {
        success: false,
        error: error?.response?.data?.message || error?.message || 'Error al guardar el email adicional',
      }
    }
  }

  async actualizarCliente(uid: string, cliente: ClienteCompleto): Promise<{ success: boolean; data?: ClienteResponse['Data']; error?: string }> {
    try {
      const response = await api.post(`/v1/clients/${uid}/update`, cliente, {
        headers: this.getHeaders()
      })

      const data = response.data

      if (data.status === 'success' && data.Data) {
        return {
          success: true,
          data: data.Data,
        }
      } else {
        let errorMessage = 'Error al actualizar el cliente'
        if (data.message) {
          if (typeof data.message === 'string') {
            errorMessage = data.message
          } else if (typeof data.message === 'object') {
            const errors = Object.entries(data.message)
              .map(([field, messages]) => `${field}: ${Array.isArray(messages) ? messages.join(', ') : String(messages)}`)
              .join('; ')
            errorMessage = errors
          }
        }
        return {
          success: false,
          error: errorMessage,
        }
      }
    } catch (error: any) {
      console.error('actualizarCliente - Error:', error)
      return {
        success: false,
        error: error?.response?.data?.message || error?.message || 'Error desconocido',
      }
    }
  }

  async eliminarCliente(uid: string): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      const response = await api.post(`/v1/clients/destroy/${uid}`, {}, {
        headers: this.getHeaders()
      })

      const data = response.data

      if (data.response === 'success') {
        return {
          success: true,
          message: data.message,
        }
      } else {
        return {
          success: false,
          error: data.message || 'Error al eliminar el cliente',
        }
      }
    } catch (error: any) {
      console.error('eliminarCliente - Error:', error)
      return {
        success: false,
        error: error?.response?.data?.message || error?.message || 'Error desconocido',
      }
    }
  }

  async listarClientes(): Promise<{ success: boolean; data?: ClienteResponse['Data'][]; error?: string }> {
    try {
      const response = await api.get('/v1/clients', {
        headers: this.getHeaders()
      })

      const data = response.data

      if (data.status === 'success' && data.response === 'success' && data.data) {
        if (Array.isArray(data.data)) {
          return {
            success: true,
            data: data.data as ClienteResponse['Data'][],
          }
        } else {
          return {
            success: true,
            data: [data.data] as ClienteResponse['Data'][],
          }
        }
      } else if (data.data && Array.isArray(data.data)) {
        return {
          success: true,
          data: data.data as ClienteResponse['Data'][],
        }
      } else if (data.Data && Array.isArray(data.Data)) {
        return {
          success: true,
          data: data.Data as ClienteResponse['Data'][],
        }
      } else if (Array.isArray(data)) {
        return {
          success: true,
          data: data as ClienteResponse['Data'][],
        }
      } else {
        console.warn('listarClientes - Formato de respuesta desconocido:', data)
        return {
          success: false,
          error: 'Formato de respuesta desconocido de la API',
        }
      }
    } catch (error: any) {
      console.error('listarClientes - Error:', error)
      return {
        success: false,
        error: error?.response?.data?.message || error?.message || 'Error desconocido al listar clientes',
      }
    }
  }

  // ✅ NUEVO: Listar clientes combinados (Factura.com + Local)
  async listarClientesCombinados(): Promise<{ success: boolean; data?: ClienteCombinado[]; error?: string }> {
    try {
      // 1. Obtener clientes de Factura.com
      const clientesFacturaCom = await this.listarClientes()

      // 2. Obtener clientes de la base de datos local
      const clientesLocalResponse = await api.get('/clientes')
      const clientesLocal = clientesLocalResponse.data || []

      const clientesCombinados: ClienteCombinado[] = []

      // 3. Agregar clientes de Factura.com (todos están sincronizados)
      if (clientesFacturaCom.success && clientesFacturaCom.data) {
        for (const cliente of clientesFacturaCom.data) {
          if (!cliente) continue
          clientesCombinados.push({
            ...cliente,
            RazonSocial: cliente.RazonSocial ?? '',
            RFC: cliente.RFC ?? '',
            Regimen: cliente.Regimen ?? cliente.RegimenId ?? '616',
            RegimenId: cliente.RegimenId ?? '616',
            CodigoPostal: cliente.CodigoPostal ?? '',
            Pais: cliente.Pais ?? 'MEX',
            UID: cliente.UID ?? '',
            cfdis: typeof cliente.cfdis === 'number' ? cliente.cfdis : 0,
            cuentas_banco: Array.isArray(cliente.cuentas_banco) ? cliente.cuentas_banco : [],
            origen: 'factura.com',
            sincronizado: true
          })
        }
      }

      // 4. Agregar clientes locales que NO están en Factura.com
      let clientesLocalesDuplicados = 0

      clientesLocal.forEach((clienteLocal: any) => {
        const rfc = clienteLocal.rfc?.toUpperCase().trim()

        // Verificar si este RFC ya existe en los clientes de Factura.com
        const existeEnFacturaCom = clientesCombinados.some(
          c => c.RFC?.toUpperCase().trim() === rfc
        )

        if (!existeEnFacturaCom) {
          // Cliente local NO sincronizado con Factura.com
          clientesCombinados.push({
            RazonSocial: clienteLocal.nombre || '',
            RFC: rfc || '',
            Regimen: clienteLocal.regimen_fiscal || '616',
            RegimenId: clienteLocal.regimen_fiscal || '616',
            Calle: clienteLocal.calle || '',
            Numero: clienteLocal.numero_exterior || '',
            Interior: clienteLocal.numero_interior || '',
            Colonia: clienteLocal.colonia || '',
            CodigoPostal: clienteLocal.codpos?.toString() || '',
            Ciudad: clienteLocal.ciudad || '',
            Delegacion: clienteLocal.delegacion || '',
            Estado: clienteLocal.estado || '',
            Pais: 'México',
            UsoCFDI: clienteLocal.uso_cfdi || 'G03',
            Contacto: {
              Nombre: clienteLocal.nombre?.split(' ')[0] || '',
              Apellidos: clienteLocal.nombre?.split(' ').slice(1).join(' ') || '',
              Email: clienteLocal.email || '',
              Email2: clienteLocal.email2 || '',
              Email3: clienteLocal.email3 || '',
              Telefono: clienteLocal.telefono || ''
            },
            UID: '', // No tiene UID porque no está en Factura.com
            cfdis: 0,
            cuentas_banco: [],
            // Campos adicionales
            origen: 'local',
            sincronizado: false,
            id_cliente_local: clienteLocal.id_cliente
          })
        } else {
          // El cliente local SÍ está en Factura.com (RFC duplicado)
          // ✅ IMPORTANTE: No agregamos el cliente local, solo vinculamos el id_cliente_local
          // Esto evita mostrar duplicados - solo aparece la versión sincronizada
          clientesLocalesDuplicados++

          const clienteCombinado = clientesCombinados.find(
            c => c.RFC?.toUpperCase().trim() === rfc
          )
          if (clienteCombinado) {
            clienteCombinado.id_cliente_local = clienteLocal.id_cliente
            // ✅ NUEVO: Copiar emails secundarios desde la base de datos local
            // Ya que Factura.com solo soporta 1 email, los secundarios vienen de local
            if (clienteCombinado.Contacto) {
              if (clienteLocal.email2) {
                clienteCombinado.Contacto.Email2 = clienteLocal.email2
              }
              if (clienteLocal.email3) {
                clienteCombinado.Contacto.Email3 = clienteLocal.email3
              }
            }
          }
        }
      })

      // 5. Filtrar solo clientes sincronizados con Factura.com
      const clientesSincronizados = clientesCombinados.filter(c => c.sincronizado === true)

      // 6. Ordenar por RazonSocial
      clientesSincronizados.sort((a, b) => {
        return a.RazonSocial.localeCompare(b.RazonSocial)
      })

      if (clientesLocalesDuplicados > 0) {

      }

      return {
        success: true,
        data: clientesSincronizados
      }
    } catch (error: any) {
      console.error('listarClientesCombinados - Error:', error)
      return {
        success: false,
        error: error?.message || 'Error al listar clientes combinados'
      }
    }
  }

  calcularTotales(conceptos: Factura['conceptos']) {
    const subtotal = conceptos.reduce((sum, concepto) => {
      const importe = concepto.cantidad * concepto.precioUnitario
      return sum + importe
    }, 0)

    const totalImpuestos = conceptos.reduce((sum, concepto) => {
      const importe = concepto.cantidad * concepto.precioUnitario
      const impuestosConcepto = concepto.impuestos?.reduce((impSum, imp) => {
        return impSum + (importe * (imp.tasa / 100))
      }, 0) || 0
      return sum + impuestosConcepto
    }, 0)

    const total = subtotal + totalImpuestos

    return { subtotal, totalImpuestos, total }
  }
}

export default FacturaBackendService

