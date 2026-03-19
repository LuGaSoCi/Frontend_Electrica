// Interfaces para los catálogos
export interface RegimenFiscal {
  id: string;
  nombre: string;
  clave: string;
}

export interface UsoCFDI {
  id: string;
  nombre: string;
  clave: string;
}

export interface Pais {
  id: string;
  nombre: string;
  clave: string;
}

// Interface para crear cliente en Factura.com
export interface FacturaComClienteCreate {
  rfc: string;
  razons: string;
  codpos: number;
  email: string;
  usocfdi?: string;
  regimen: string;
  calle?: string;
  numero_exterior?: string;
  numero_interior?: string;
  colonia?: string;
  ciudad?: string;
  delegacion?: string;
  localidad?: string;
  estado?: string;
  pais: string;
  numregidtrib?: string;
  nombre?: string;
  apellidos?: string;
  telefono?: string;
  email2?: string;
  email3?: string;
}

// Ya no se necesitan credenciales del frontend - el backend usa su propio .env
import api from '../config/api';

// Servicio para obtener catálogos y crear clientes en Factura.com
// IMPORTANTE: Todas las peticiones van a través del backend para evitar CORS
class FacturaComCatalogService {
  
  // Obtener catálogo de regímenes fiscales desde el backend
  async getRegimenesFiscales(): Promise<RegimenFiscal[]> {
    try {

      // Llamar al endpoint de catálogos del backend
      // El backend usa sus propias credenciales del .env
      const response = await api.get('/factura-com/catalogos');

      if (response.data.success && response.data.data.regimenes) {

        return response.data.data.regimenes.map((regimen: any) => ({
          id: regimen.clave || regimen.id,
          clave: regimen.clave || regimen.id,
          nombre: regimen.texto || regimen.nombre || regimen.description
        }));
      } else {
        throw new Error('Respuesta inválida del backend');
      }
    } catch (error) {
      console.warn("⚠️ Error obteniendo regímenes desde backend, usando fallback:", error);
      
      // Fallback con los más comunes
      return [
        { id: "601", clave: "601", nombre: "General de Ley Personas Morales" },
        { id: "603", clave: "603", nombre: "Personas Morales con Fines no Lucrativos" },
        { id: "605", clave: "605", nombre: "Sueldos y Salarios e Ingresos Asimilados a Salarios" },
        { id: "606", clave: "606", nombre: "Arrendamiento" },
        { id: "607", clave: "607", nombre: "Régimen de Enajenación o Adquisición de Bienes" },
        { id: "608", clave: "608", nombre: "Demás ingresos" },
        { id: "610", clave: "610", nombre: "Residentes en el Extranjero sin Establecimiento Permanente en México" },
        { id: "611", clave: "611", nombre: "Ingresos por Dividendos (socios y accionistas)" },
        { id: "612", clave: "612", nombre: "Personas Físicas con Actividades Empresariales y Profesionales" },
        { id: "614", clave: "614", nombre: "Ingresos por intereses" },
        { id: "615", clave: "615", nombre: "Régimen de los ingresos por obtención de premios" },
        { id: "616", clave: "616", nombre: "Sin obligaciones fiscales" },
        { id: "620", clave: "620", nombre: "Sociedades Cooperativas de Producción que optan por diferir sus ingresos" },
        { id: "621", clave: "621", nombre: "Incorporación Fiscal" },
        { id: "622", clave: "622", nombre: "Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras" },
        { id: "623", clave: "623", nombre: "Opcional para Grupos de Sociedades" },
        { id: "624", clave: "624", nombre: "Coordinados" },
        { id: "625", clave: "625", nombre: "Régimen de las Actividades Empresariales con ingresos a través de Plataformas Tecnológicas" },
        { id: "626", clave: "626", nombre: "Régimen Simplificado de Confianza" },
        { id: "628", clave: "628", nombre: "Hidrocarburos" },
        { id: "629", clave: "629", nombre: "De los Regímenes Fiscales Preferentes y de las Empresas Multinacionales" },
        { id: "630", clave: "630", nombre: "Enajenación de acciones en bolsa de valores" }
      ];
    }
  }

  // Obtener catálogo de usos de CFDI desde el backend
  async getUsosCFDI(): Promise<UsoCFDI[]> {
    try {

      // Los usos de CFDI están incluidos en la llamada de catálogos del backend
      // El backend usa sus propias credenciales del .env
      const response = await api.get('/factura-com/catalogos');

      if (response.data.success && response.data.data.usosCfdi) {

        return response.data.data.usosCfdi.map((uso: any) => ({
          id: uso.clave || uso.id,
          clave: uso.clave || uso.id,
          nombre: uso.texto || uso.nombre || uso.description
        }));
      } else {
        throw new Error('Respuesta inválida del backend');
      }
    } catch (error) {
      console.warn("⚠️ Error obteniendo usos de CFDI desde backend, usando fallback:", error);
      
      // Fallback con los más comunes
      return [
        { id: "G01", clave: "G01", nombre: "Adquisición de mercancias" },
        { id: "G02", clave: "G02", nombre: "Devoluciones, descuentos o bonificaciones" },
        { id: "G03", clave: "G03", nombre: "Gastos en general" },
        { id: "I01", clave: "I01", nombre: "Construcciones" },
        { id: "I02", clave: "I02", nombre: "Mobilario y equipo de oficina por inversiones" },
        { id: "I03", clave: "I03", nombre: "Equipo de transporte" },
        { id: "I04", clave: "I04", nombre: "Equipo de computo y accesorios" },
        { id: "I05", clave: "I05", nombre: "Dados, troqueles, moldes, matrices y herramental" },
        { id: "I06", clave: "I06", nombre: "Comunicaciones telefónicas" },
        { id: "I07", clave: "I07", nombre: "Comunicaciones satelitales" },
        { id: "I08", clave: "I08", nombre: "Otra maquinaria y equipo" },
        { id: "D01", clave: "D01", nombre: "Honorarios médicos, dentales y gastos hospitalarios" },
        { id: "D02", clave: "D02", nombre: "Gastos médicos por incapacidad o discapacidad" },
        { id: "D03", clave: "D03", nombre: "Gastos funerales" },
        { id: "D04", clave: "D04", nombre: "Donativos" },
        { id: "D05", clave: "D05", nombre: "Intereses reales efectivamente pagados por créditos hipotecarios (casa habitación)" },
        { id: "D06", clave: "D06", nombre: "Aportaciones voluntarias al SAR" },
        { id: "D07", clave: "D07", nombre: "Primas por seguros de gastos médicos" },
        { id: "D08", clave: "D08", nombre: "Gastos de transportación escolar obligatoria" },
        { id: "D09", clave: "D09", nombre: "Depósitos en cuentas para el ahorro, primas que tengan como base planes de pensiones" },
        { id: "D10", clave: "D10", nombre: "Pagos por servicios educativos (colegiaturas)" },
        { id: "P01", clave: "P01", nombre: "Por definir" }
      ];
    }
  }

  // Obtener catálogo de países desde el backend
  async getPaises(): Promise<Pais[]> {
    try {

      // Los países están incluidos en la llamada de catálogos del backend
      // El backend usa sus propias credenciales del .env
      const response = await api.get('/factura-com/catalogos');

      if (response.data.success && response.data.data.paises) {

        return response.data.data.paises.map((pais: any) => ({
          id: pais.clave || pais.id,
          clave: pais.clave || pais.id,
          nombre: pais.texto || pais.nombre || pais.description
        }));
      } else {
        throw new Error('Respuesta inválida del backend');
      }
    } catch (error) {
      console.warn("⚠️ Error obteniendo países desde backend, usando fallback:", error);
      
      // Fallback con los más comunes
      return [
        { id: "MEX", clave: "MEX", nombre: "México" },
        { id: "USA", clave: "USA", nombre: "Estados Unidos" },
        { id: "CAN", clave: "CAN", nombre: "Canadá" },
        { id: "ESP", clave: "ESP", nombre: "España" },
        { id: "COL", clave: "COL", nombre: "Colombia" },
        { id: "ARG", clave: "ARG", nombre: "Argentina" },
        { id: "BRA", clave: "BRA", nombre: "Brasil" },
        { id: "CHL", clave: "CHL", nombre: "Chile" },
        { id: "PER", clave: "PER", nombre: "Perú" },
        { id: "GTM", clave: "GTM", nombre: "Guatemala" }
      ];
    }
  }

  // Método para obtener todos los catálogos de una vez
  async getAllCatalogos() {
    try {
      const [regimenes, usosCfdi, paises] = await Promise.all([
        this.getRegimenesFiscales(),
        this.getUsosCFDI(),
        this.getPaises()
      ]);

      return {
        regimenes,
        usosCfdi,
        paises
      };
    } catch (error) {
      console.error("Error obteniendo catálogos:", error);
      return {
        regimenes: [],
        usosCfdi: [],
        paises: []
      };
    }
  }

  // Método para crear cliente en Factura.com a través del backend
  async createClienteFacturaCom(clienteData: FacturaComClienteCreate) {
    try {

      // Validar credenciales
      // El backend valida sus propias credenciales
      // Ya no es necesario validar desde el frontend
      if (false) {
        throw new Error('Credenciales de Factura.com no configuradas correctamente');
      }

      // Validar campos requeridos según Factura.com
      if (!clienteData.rfc || !clienteData.razons || !clienteData.codpos || !clienteData.email || !clienteData.regimen || !clienteData.pais) {
        throw new Error('Faltan campos requeridos para Factura.com: RFC, Razón Social, Código Postal, Email, Régimen y País son obligatorios');
      }

      // Llamar al endpoint del backend en lugar de Factura.com directamente
      // El backend usa sus propias credenciales del .env
      const response = await api.post('/factura-com/clientes', clienteData);

      if (response.data.success) {

        return {
          success: true,
          data: response.data.data,
          uid: response.data.data?.UID || response.data.data?.uid
        };
      } else {
        console.error('❌ Respuesta de error del backend:', response.data);
        throw new Error(`Error del backend: ${response.data.message || 'Error desconocido'}`);
      }

    } catch (error: any) {
      console.error('❌ Error al crear cliente en Factura.com vía backend:', error);
      
      // Manejar errores de la petición HTTP
      if (error.response?.data) {
        const errorMessage = error.response.data.message || error.response.data.error || 'Error desconocido del backend';
        throw new Error(`Error del servidor: ${errorMessage}`);
      }
      
      // Re-lanzar el error para que el componente pueda manejarlo
      if (error instanceof Error) {
        throw error;
      } else {
        throw new Error(`Error desconocido al crear cliente en Factura.com: ${String(error)}`);
      }
    }
  }
}

export const facturaComCatalogService = new FacturaComCatalogService();
export default facturaComCatalogService;
