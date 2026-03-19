import React, { useState, useEffect } from 'react';
import api from '../../config/api';
import { showSuccess, showError } from '../../utils/sweetAlert';

export interface ClienteFormData {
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
  notas?: string;
  forma_pago_preferida?: string;
  metodo_pago_preferido?: string;
}

export const initialClienteForm: ClienteFormData = {
  nombre: "",
  apellidos: "",
  email: "",
  email2: "",
  email3: "",
  telefono: "",
  rfc: "",
  razons: "",
  usocfdi: "",
  regimen: "601",
  numregidtrib: "",
  calle: "",
  numero_exterior: "",
  numero_interior: "",
  colonia: "",
  ciudad: "",
  delegacion: "",
  localidad: "",
  estado: "",
  codpos: "",
  pais: "MEX",
  notas: "",
  forma_pago_preferida: "",
  metodo_pago_preferido: ""
};

interface ClienteFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onClienteCreated: (cliente: any) => void;
  clienteEditando?: any;
}

export const ClienteFormModal: React.FC<ClienteFormModalProps> = ({
  isOpen,
  onClose,
  onClienteCreated,
  clienteEditando
}) => {
  const [clienteForm, setClienteForm] = useState<ClienteFormData>(initialClienteForm);
  const [clienteFormErrors, setClienteFormErrors] = useState<Partial<ClienteFormData>>({});
  const [creatingCliente, setCreatingCliente] = useState(false);
  const [esEmpresaCliente, setEsEmpresaCliente] = useState(false);

  // Reset form when modal opens/closes or when editing a different client
  useEffect(() => {
    if (isOpen) {
      if (clienteEditando) {
        setClienteForm({
          nombre: clienteEditando.nombre || "",
          apellidos: clienteEditando.apellidos || "",
          email: clienteEditando.email || "",
          email2: clienteEditando.email2 || "",
          email3: clienteEditando.email3 || "",
          telefono: clienteEditando.telefono || "",
          rfc: clienteEditando.rfc || "",
          razons: clienteEditando.razons || "",
          usocfdi: clienteEditando.usocfdi || "",
          regimen: clienteEditando.regimen || "601",
          numregidtrib: clienteEditando.numregidtrib || "",
          calle: clienteEditando.calle || "",
          numero_exterior: clienteEditando.numero_exterior || "",
          numero_interior: clienteEditando.numero_interior || "",
          colonia: clienteEditando.colonia || "",
          ciudad: clienteEditando.ciudad || "",
          delegacion: clienteEditando.delegacion || "",
          localidad: clienteEditando.localidad || "",
          estado: clienteEditando.estado || "",
          codpos: clienteEditando.codpos || "",
          pais: clienteEditando.pais || "MEX",
          notas: clienteEditando.notas || "",
          forma_pago_preferida: clienteEditando.forma_pago_preferida || "",
          metodo_pago_preferido: clienteEditando.metodo_pago_preferido || ""
        });
        setEsEmpresaCliente(!clienteEditando.apellidos);
      } else {
        setClienteForm(initialClienteForm);
        setEsEmpresaCliente(false);
      }
      setClienteFormErrors({});
    }
  }, [isOpen, clienteEditando]);

  const handleClienteFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;

    let processedValue: string = value;

    if (name === 'codpos') {
      const numericValue = value.replace(/\D/g, '').slice(0, 5);
      processedValue = numericValue;
    } else if (name === 'rfc') {
      processedValue = value.toUpperCase();
    } else if (name === 'email' || name === 'email2' || name === 'email3') {
      processedValue = value.toLowerCase();
    } else if (name === 'telefono') {
      processedValue = value.replace(/\D/g, '');
    }

    setClienteForm(prev => ({
      ...prev,
      [name]: processedValue,
    }));

    if (clienteFormErrors[name as keyof ClienteFormData]) {
      setClienteFormErrors(prev => ({
        ...prev,
        [name]: undefined,
      }));
    }
  };

  const validateClienteForm = (): boolean => {
    const errors: Partial<ClienteFormData> = {};

    if (!clienteForm.nombre?.trim()) {
      errors.nombre = "El nombre es requerido";
    }

    if (clienteForm.email?.trim() && !/\S+@\S+\.\S+/.test(clienteForm.email)) {
      errors.email = "El email no es válido";
    }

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

    if (!clienteForm.calle?.trim()) {
      errors.calle = "La calle es requerida";
    }

    if (!clienteForm.ciudad?.trim()) {
      errors.ciudad = "La ciudad es requerida";
    }

    if (!clienteForm.estado?.trim()) {
      errors.estado = "El estado es requerido";
    }

    const codposStr = String(clienteForm.codpos || '');
    if (!codposStr.trim() || codposStr.trim().length !== 5 || !/^\d{5}$/.test(codposStr.trim())) {
      errors.codpos = "El código postal debe ser un número de 5 dígitos";
    }

    setClienteFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSaveCliente = async () => {
    if (!validateClienteForm()) {
      return;
    }

    try {
      setCreatingCliente(true);

      const clienteData = {
        nombre: clienteForm.nombre.trim(),
        apellidos: esEmpresaCliente ? '' : clienteForm.apellidos.trim(),
        email: clienteForm.email.trim(),
        ...(clienteForm.email2?.trim() && { email2: clienteForm.email2.trim() }),
        ...(clienteForm.email3?.trim() && { email3: clienteForm.email3.trim() }),
        ...(clienteForm.telefono?.trim() && { telefono: clienteForm.telefono.trim() }),
        rfc: clienteForm.rfc?.trim().toUpperCase() || "",
        razons: clienteForm.razons?.trim() || "",
        usocfdi: clienteForm.usocfdi || "",
        regimen: clienteForm.regimen?.trim() || "601",
        ...(clienteForm.numregidtrib?.trim() && { numregidtrib: clienteForm.numregidtrib.trim() }),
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

      let response;
      let newCliente;

      if (clienteEditando) {
        response = await api.put(`/clientes/${clienteEditando.id_cliente}`, clienteData);
        newCliente = response.data;
      } else {
        response = await api.post("/clientes", clienteData);
        newCliente = response.data;
      }

      // Sincronizar con Factura.com si tiene email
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
        } catch (facturaError) {
          console.warn('No se pudo sincronizar con Factura.com:', facturaError);
        }
      }

      onClienteCreated(newCliente);
      handleClose();
      await showSuccess(clienteEditando ? 'Cliente actualizado exitosamente' : 'Cliente creado exitosamente');

    } catch (err: any) {
      console.error("ERROR en handleSaveCliente:", err);

      let errorMessage = "Error al crear el cliente.";

      if (err.response?.data?.message) {
        errorMessage = err.response.data.message;
      } else if (err.message) {
        errorMessage = err.message;
      }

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

  const handleClose = () => {
    setClienteForm(initialClienteForm);
    setClienteFormErrors({});
    setEsEmpresaCliente(false);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed z-[60] inset-0 overflow-y-auto">
      <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
        <div className="fixed inset-0 transition-opacity" aria-hidden="true">
          <div className="absolute inset-0 bg-gray-500 dark:bg-black opacity-75"></div>
        </div>

        <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-6xl sm:w-full">
          <div className="bg-white dark:bg-dark-elevated px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-dark-text">
                {clienteEditando ? 'Editar Cliente' : 'Nuevo Cliente'}
              </h3>
              <button
                onClick={handleClose}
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
                          setEsEmpresaCliente(e.target.checked);
                          if (e.target.checked) {
                            setClienteForm({ ...clienteForm, apellidos: '' });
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
                          className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text placeholder-gray-400 dark:placeholder-dark-muted focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                        />
                        {clienteFormErrors.nombre && (
                          <p className="mt-1 text-sm text-red-600">{clienteFormErrors.nombre}</p>
                        )}
                      </div>

                      {!esEmpresaCliente && (
                        <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                            Apellidos
                          </label>
                          <input
                            type="text"
                            name="apellidos"
                            value={clienteForm.apellidos}
                            onChange={handleClienteFormChange}
                            className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text placeholder-gray-400 dark:placeholder-dark-muted focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                          />
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        Email Principal
                      </label>
                      <input
                        type="email"
                        name="email"
                        value={clienteForm.email}
                        onChange={handleClienteFormChange}
                        className="block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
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
                          className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text placeholder-gray-400 dark:placeholder-dark-muted focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                        />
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
                          className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text placeholder-gray-400 dark:placeholder-dark-muted focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                        />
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
                        className="block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                        placeholder="10 dígitos"
                      />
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
                          className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text placeholder-gray-400 dark:placeholder-dark-muted focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm uppercase"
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
                          className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text placeholder-gray-400 dark:placeholder-dark-muted focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm"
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
                        className="block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm"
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
                          className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text placeholder-gray-400 dark:placeholder-dark-muted focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm"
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
                          <option value="D05">D05 - Intereses reales efectivamente pagados por créditos hipotecarios</option>
                          <option value="D06">D06 - Aportaciones voluntarias al SAR</option>
                          <option value="D07">D07 - Primas por seguros de gastos médicos</option>
                          <option value="D08">D08 - Gastos de transportación escolar obligatoria</option>
                          <option value="D09">D09 - Depósitos en cuentas para el ahorro</option>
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
                          className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text placeholder-gray-400 dark:placeholder-dark-muted focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm"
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
                        className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text placeholder-gray-400 dark:placeholder-dark-muted focus:outline-none focus:ring-yellow-500 focus:border-yellow-500 sm:text-sm"
                      />
                      {clienteFormErrors.calle && (
                        <p className="mt-1 text-sm text-red-600">{clienteFormErrors.calle}</p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                          Número Exterior
                        </label>
                        <input
                          type="text"
                          name="numero_exterior"
                          value={clienteForm.numero_exterior}
                          onChange={handleClienteFormChange}
                          className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text placeholder-gray-400 dark:placeholder-dark-muted focus:outline-none focus:ring-yellow-500 focus:border-yellow-500 sm:text-sm"
                        />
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
                          className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text placeholder-gray-400 dark:placeholder-dark-muted focus:outline-none focus:ring-yellow-500 focus:border-yellow-500 sm:text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        Colonia
                      </label>
                      <input
                        type="text"
                        name="colonia"
                        value={clienteForm.colonia}
                        onChange={handleClienteFormChange}
                        className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text placeholder-gray-400 dark:placeholder-dark-muted focus:outline-none focus:ring-yellow-500 focus:border-yellow-500 sm:text-sm"
                      />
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
                          className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text placeholder-gray-400 dark:placeholder-dark-muted focus:outline-none focus:ring-yellow-500 focus:border-yellow-500 sm:text-sm"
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
                          className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text placeholder-gray-400 dark:placeholder-dark-muted focus:outline-none focus:ring-yellow-500 focus:border-yellow-500 sm:text-sm"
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
                        className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text placeholder-gray-400 dark:placeholder-dark-muted focus:outline-none focus:ring-yellow-500 focus:border-yellow-500 sm:text-sm"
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
                          className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text placeholder-gray-400 dark:placeholder-dark-muted focus:outline-none focus:ring-yellow-500 focus:border-yellow-500 sm:text-sm"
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
                          className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text placeholder-gray-400 dark:placeholder-dark-muted focus:outline-none focus:ring-yellow-500 focus:border-yellow-500 sm:text-sm"
                          readOnly
                        />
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
              onClick={handleClose}
              className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 dark:border-dark-border shadow-sm px-4 py-2 bg-white dark:bg-dark-elevated text-base font-medium text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
            >
              Cancelar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ClienteFormModal;
