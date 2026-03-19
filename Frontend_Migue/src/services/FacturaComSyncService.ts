// services/FacturaComService.ts - Servicio para el frontend que usa tu backend

import api from '../config/api';

// Ya no se necesitan credenciales - el backend usa su propio .env
interface FacturaComConfig {
  // Config opcional para compatibilidad, pero el backend usa su .env
  sandbox?: boolean;
}

interface ClienteData {
  // ✅ Campos REQUERIDOS según la documentación de Factura.com
  rfc: string;           // RFC del cliente
  razons: string;        // Razón social (SIN el régimen capital)
  codpos: number;        // Código postal (numérico)
  email: string;         // Email principal
  regimen: string;       // Régimen fiscal (ejemplo: "601")
  pais: string;          // País (ejemplo: "MEX")
  
  // ✅ Campos OPCIONALES según la documentación de Factura.com
  usocfdi?: string;      // Uso de CFDI (ejemplo: "G01")
  nombre?: string;       // Nombre del contacto
  apellidos?: string;    // Apellidos del contacto (corregido de "apellido")
  telefono?: string;     // Teléfono
  email2?: string;       // Email alternativo 2
  email3?: string;       // Email alternativo 3
  
  // Datos de dirección (todos opcionales)
  calle?: string;
  numero_exterior?: string;
  numero_interior?: string;
  colonia?: string;
  ciudad?: string;
  delegacion?: string;
  localidad?: string;
  estado?: string;
  numregidtrib?: string; // Para extranjeros
}

interface ClienteFacturaCom {
  UID: string;
  RazonSocial?: string;
  RFC: string;
  Regimen?: string;
  CodigoPostal?: string;
  Email?: string;
  Telefono?: string;
}

export class FacturaComService {
  private config: FacturaComConfig;

  constructor(config?: FacturaComConfig) {
    // Config opcional - el backend usa sus propias credenciales del .env
    this.config = config || { sandbox: false };
    // El config ya no se usa para credenciales, solo para compatibilidad
  }

  async enviarCFDI(cfdiUID: string): Promise<any> {
    try {

      // El backend usa sus propias credenciales del .env
      const response = await api.post('/cfdi/enviar-email', {
        cfdi_uid: cfdiUID
      });

      return response.data;
    } catch (error) {
      console.error('❌ Error al enviar CFDI:', error);
      throw error;
    }
  }

  // Buscar cliente xd 
  async buscarClientePorRFC(rfc: string): Promise<ClienteFacturaCom | null> {
    try {

      // El backend usa sus propias credenciales del .env
      const response = await api.post('/cfdi/buscar-cliente', {
        rfc: rfc
      });

      if (response.data.response === 'success') {
        return response.data.cliente;
      } else {
        return null;
      }
    } catch (error: any) {

      if (error.response?.status === 404) {
        // Cliente no encontrado es normal
        return null;
      }
      
      // Re-throw otros errores
      throw new Error(error.response?.data?.message || error.message || 'Error al buscar cliente');
    }
  }

  // Crear cliente usando tu backend
  async crearCliente(clienteData: ClienteData): Promise<ClienteFacturaCom> {
    try {
      // Validar campos requeridos
      if (!clienteData.rfc) {
        throw new Error('El RFC es requerido');
      }
      if (!clienteData.email) {
        throw new Error('El email es requerido');
      }

      // Asegurarse de que los campos requeridos no sean undefined
      const clienteDataValidado = {
        ...clienteData,
        rfc: clienteData.rfc.trim(),
        email: clienteData.email.trim(),
        nombre: clienteData.nombre?.trim() || '',
        apellidos: clienteData.apellidos?.trim() || '',
      };
      
      // El backend usa sus propias credenciales del .env
      const response = await api.post('/cfdi/crear-cliente', {
        clienteData: clienteDataValidado
      });

      if (response.data.response === 'success') {
        // Transformar respuesta a formato esperado
        return {
          UID: response.data.UID || response.data.Data?.UID || response.data.uid,
          RFC: clienteData.rfc,
          RazonSocial: response.data.Data?.RazonSocial || `${clienteData.nombre || ''} ${clienteData.apellidos || ''}`.trim(),
          ...response.data.Data
        };
      } else {
        throw new Error(response.data.message || 'Error al crear cliente en Factura.com');
      }
    } catch (error: any) {
      console.error('❌ Error al crear cliente:', error);
      
      const errorMessage = error.response?.data?.message || error.message || 'Error desconocido al crear cliente';
      throw new Error(errorMessage);
    }
  }

  // Sincronizar cliente (buscar o crear) usando tu backend
  async sincronizarCliente(clienteData: ClienteData): Promise<{ uid: string; cliente?: ClienteFacturaCom; action: 'found' | 'created' }> {
    try {

      // El backend usa sus propias credenciales del .env
      const response = await api.post('/cfdi/sincronizar-cliente', {
        clienteData: clienteData
      });

      if (response.data.response === 'success') {
        return {
          uid: response.data.uid,
          cliente: response.data.cliente,
          action: response.data.action
        };
      } else {
        throw new Error(response.data.message || 'Error en sincronización de cliente');
      }
    } catch (error: any) {
      console.error('❌ Error en sincronización de cliente:', error);
      
      const errorMessage = error.response?.data?.message || error.message || 'Error desconocido en sincronización';
      throw new Error(errorMessage);
    }
  }

  // Reparar cliente (actualizar datos faltantes) usando tu backend
  async repararClientePorUID(uid: string, clienteData: ClienteData): Promise<boolean> {
    try {

      // El backend usa sus propias credenciales del .env
      const response = await api.post('/cfdi/reparar-cliente', {
        uid: uid,
        clienteData: clienteData
      });

      return response.data.response === 'success';
    } catch (error: any) {
      console.error('❌ Error al reparar cliente:', error);
      
      // No fallar el proceso si la reparación falla
      console.warn('⚠️ Continuando sin reparar cliente...');
      return false;
    }
  }

  // Verificar si un cliente necesita actualización
  necesitaActualizacion(clienteExistente: ClienteFacturaCom, clienteLocal: any): boolean {
    // Verificar si faltan datos importantes como código postal
    const faltaCodigoPostal = !clienteExistente.CodigoPostal || clienteExistente.CodigoPostal === '';
    const faltaEmail = !clienteExistente.Email && clienteLocal.email;
    const faltaTelefono = !clienteExistente.Telefono && clienteLocal.telefono;
    
    return faltaCodigoPostal || faltaEmail || faltaTelefono;
  }

  // Verificar CFDI por folio usando tu backend
  async verificarCFDIPorFolio(folio: string): Promise<any> {
    try {

      // El backend usa sus propias credenciales del .env
      const response = await api.post('/cfdi/verificar-folio', {
        folio: folio
      });

      return response.data;
    } catch (error: any) {
      console.error('❌ Error al verificar CFDI por folio:', error);
      
      const errorMessage = error.response?.data?.message || error.message || 'Error desconocido';
      throw new Error(errorMessage);
    }
  }

  // Descargar CFDI en formato PDF o XML usando tu backend o directamente Factura.com
  async descargarCFDI(cfdi_uuid: string, formato: 'pdf' | 'xml'): Promise<any> {
    try {
      
      
      // ESTRATEGIA 1: Intentar usar el backend primero
      try {
        // El backend usa sus propias credenciales del .env
        const response = await api.post('/cfdi/descargar', {
          cfdi_uuid: cfdi_uuid,
          formato: formato
        }, {
          responseType: 'blob' // Para recibir archivos binarios
        });

        
        
        // Crear blob para descarga
        const blob = new Blob([response.data], {
          type: formato === 'pdf' ? 'application/pdf' : 'application/xml'
        });
        
        return {
          success: true,
          blob: blob,
          filename: `CFDI_${cfdi_uuid}.${formato}`
        };
      } catch (backendError: any) {
        console.warn(`⚠️ Backend no disponible para descarga, usando llamada directa:`, backendError.response?.status);
        
        // ESTRATEGIA 2: Llamada directa a Factura.com si el backend no está disponible
        if (backendError.response?.status === 404) {

          return await this.descargarCFDIDirecto(cfdi_uuid, formato);
        }
        
        throw backendError;
      }
    } catch (error: any) {
      console.error(`❌ Error al descargar CFDI ${formato.toUpperCase()}:`, error);
      
      const errorMessage = error.response?.data?.message || error.message || 'Error desconocido';
      throw new Error(errorMessage);
    }
  }

  // Descargar CFDI usando el backend (ya no se hace llamada directa)
  private async descargarCFDIDirecto(cfdi_uuid: string, formato: 'pdf' | 'xml'): Promise<any> {
    // Este método ya no se usa - todo pasa por el backend
    // Se mantiene por compatibilidad pero debería eliminarse
    throw new Error('Descarga directa deshabilitada. Usa el backend para descargar CFDI.');
  }
}