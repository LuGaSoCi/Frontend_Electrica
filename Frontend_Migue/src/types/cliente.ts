export interface ClienteCreate {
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

export interface ClienteFormData extends ClienteCreate {
  forma_pago_preferida?: string;
  metodo_pago_preferido?: string;
  notas?: string;
}

export const initialClienteForm: ClienteFormData = {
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
