// Catálogos SAT / factura.com más usados en la app
export interface CatalogoOpcion {
  clave: string
  descripcion: string
}

// c_ClaveUnidad (CFDI 4.0)
export const CATALOGO_CLAVE_UNIDAD: CatalogoOpcion[] = [
  { clave: 'H87', descripcion: 'Pieza' },
  { clave: 'E48', descripcion: 'Unidad de servicio' },
  { clave: 'MTR', descripcion: 'Metro' },
  { clave: 'KGM', descripcion: 'Kilogramo' },
  { clave: 'LTR', descripcion: 'Litro' },
  { clave: 'HUR', descripcion: 'Hora' },
  { clave: 'ACT', descripcion: 'Actividad' },
]

// c_UsoCFDI (Uso CFDI del receptor)
export const CATALOGO_USO_CFDI: CatalogoOpcion[] = [
  { clave: 'G01', descripcion: 'Adquisición de mercancías' },
  { clave: 'G02', descripcion: 'Devoluciones, descuentos o bonificaciones' },
  { clave: 'G03', descripcion: 'Gastos en general' },
  { clave: 'I01', descripcion: 'Construcciones' },
  { clave: 'I02', descripcion: 'Mobilario y equipo de oficina por inversiones' },
  { clave: 'I03', descripcion: 'Equipo de transporte' },
  { clave: 'I04', descripcion: 'Equipo de cómputo y accesorios' },
  { clave: 'I08', descripcion: 'Otra maquinaria y equipo' },
  { clave: 'D01', descripcion: 'Honorarios médicos, dentales y gastos hospitalarios' },
  { clave: 'D02', descripcion: 'Gastos médicos por incapacidad o discapacidad' },
  { clave: 'D03', descripcion: 'Gastos funerales' },
  { clave: 'D04', descripcion: 'Donativos' },
  { clave: 'D05', descripcion: 'Intereses reales por créditos hipotecarios' },
  { clave: 'D07', descripcion: 'Primas por seguros de gastos médicos' },
  { clave: 'P01', descripcion: 'Por definir' },
]

// c_RegimenFiscalReceptor (régimen fiscal del receptor)
export const CATALOGO_REGIMEN_FISCAL: CatalogoOpcion[] = [
  { clave: '601', descripcion: 'General de Ley Personas Morales' },
  { clave: '603', descripcion: 'Personas Físicas con Actividades Empresariales y Profesionales' },
  { clave: '605', descripcion: 'Sueldos y Salarios e Ingresos Asimilados a Salarios' },
  { clave: '606', descripcion: 'Arrendamiento' },
  { clave: '607', descripcion: 'Régimen de Enajenación o Adquisición de Bienes' },
  { clave: '608', descripcion: 'Demás ingresos' },
  { clave: '610', descripcion: 'Residentes en el Extranjero sin Establecimiento Permanente en México' },
  { clave: '611', descripcion: 'Ingresos por Dividendos (socios y accionistas)' },
  { clave: '612', descripcion: 'Personas Físicas con Actividades Empresariales y Profesionales' },
  { clave: '614', descripcion: 'Ingresos por intereses' },
  { clave: '615', descripcion: 'Régimen de los ingresos por obtención de premios' },
  { clave: '616', descripcion: 'Sin obligaciones fiscales' },
  { clave: '620', descripcion: 'Sociedades Cooperativas de Producción que optan por diferir sus ingresos' },
  { clave: '621', descripcion: 'Incorporación Fiscal' },
  { clave: '622', descripcion: 'Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras' },
  { clave: '623', descripcion: 'Opcional para Grupos de Sociedades' },
  { clave: '624', descripcion: 'Coordinados' },
  { clave: '625', descripcion: 'Régimen de las Actividades Empresariales con ingresos a través de Plataformas Tecnológicas' },
  { clave: '626', descripcion: 'Régimen Simplificado de Confianza' },
  { clave: '628', descripcion: 'Hidrocarburos' },
  { clave: '629', descripcion: 'De los Regímenes Fiscales Preferentes y de las Empresas Multinacionales' },
  { clave: '630', descripcion: 'Enajenación de acciones en bolsa de valores' },
]

// c_Moneda
export const CATALOGO_MONEDA: CatalogoOpcion[] = [
  { clave: 'MXN', descripcion: 'Peso Mexicano' },
  { clave: 'USD', descripcion: 'Dólar estadounidense' },
  { clave: 'EUR', descripcion: 'Euro' },
]

// c_MetodoPago
export const CATALOGO_METODO_PAGO: CatalogoOpcion[] = [
  { clave: 'PUE', descripcion: 'Pago en una sola exhibición' },
  { clave: 'PPD', descripcion: 'Pago en parcialidades o diferido' },
]

// c_FormaPago
export const CATALOGO_FORMA_PAGO: CatalogoOpcion[] = [
  { clave: '01', descripcion: 'Efectivo' },
  { clave: '02', descripcion: 'Cheque nominativo' },
  { clave: '03', descripcion: 'Transferencia electrónica de fondos' },
  { clave: '04', descripcion: 'Tarjeta de crédito' },
  { clave: '28', descripcion: 'Tarjeta de débito' },
  { clave: '99', descripcion: 'Por definir' },
]

// c_Pais
export const CATALOGO_PAIS: CatalogoOpcion[] = [
  { clave: 'MEX', descripcion: 'México' },
  { clave: 'USA', descripcion: 'Estados Unidos de América' },
  { clave: 'CAN', descripcion: 'Canadá' },
]

