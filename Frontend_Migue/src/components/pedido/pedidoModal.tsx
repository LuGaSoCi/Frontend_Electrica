import { useState, useEffect } from "react";
import { useForm, useFieldArray, Controller } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import api from "../../config/api";
import { createVenta } from "../../services/ventasService";
import facturaComCatalogService, { RegimenFiscal, UsoCFDI, Pais, FacturaComClienteCreate } from "../../services/facturaComCatalogService";
import { showSuccess, showError, showWarning, showInfo } from '../../utils/sweetAlert';
import { ClienteSearchSelect } from "../common/ClienteSearchSelect";
import { useAuth } from "../../hooks/useAuth";

interface Producto {
  id_producto: number;
  nombre: string;
  descripcion: string;
  precio_venta: number;
  costo: number;
  id_unidad: number;
  id_categoria: number;
  activo: boolean;
  stock_minimo: number;
  stock_total?: number;
  categoria?: {
    id_categoria: number;
    nombre: string;
  };
  unidadMedida?: {
    id_unidad: number;
    nombre: string;
  };
  inventarios?: Array<any>;
}

interface Cliente {
  id_cliente: number;
  nombre: string;
  apellido: string;
  apellidos?: string;
  email: string;
  rfc: string;
  telefono?: string;
  direccion?: string;
  activo: boolean;
  es_mayorista?: boolean;
  fechaCreacion?: Date;
  fechaActualizacion?: Date;
}

interface ClienteCreate {
  nombre: string;
  apellidos: string;
  email?: string;  // Email ya no es obligatorio
  email2?: string;
  email3?: string;
  telefono?: string;
  rfc?: string;
  razons?: string;
  usocfdi?: string;
  regimen?: string;
  numregidtrib?: string;
  calle?: string;
  numero_exterior?: string;
  numero_interior?: string;
  colonia?: string;
  ciudad?: string;
  delegacion?: string;
  localidad?: string;
  estado?: string;
  codpos?: string;  // ✅ Cambiado de number a string para preservar ceros iniciales
  pais?: string;
}

interface Pedido {
  id_pedido: number;
  cliente: Cliente;
  id_cliente: number;
  detalles: {
    id_detalle?: number;
    id_producto: number;
    cantidad: number;
    precio_unitario: number;
    subtotal: number;
    producto?: Producto;
  }[];
  numero_seguimiento?: string;
  fecha: string;
  estado: "pendiente" | "en_transito" | "entregado" | "cancelado";
  total: number | string;
  anticipo?: number;
  total_pendiente?: number;
}

interface OrderFormData {
  cliente: string;
  fecha: string;
  estado: "pendiente" | "en_transito" | "entregado" | "cancelado";
  productos: {
    id_producto: number;
    nombre: string;
    cantidad: number;
    precio: number;
  }[];
  numero_seguimiento?: string;
}

const schema = yup.object().shape({
  cliente: yup.string().required("El cliente es requerido"),
  fecha: yup.string().required("La fecha es requerida"),
  estado: yup.string().required("El estado es requerido"),
  productos: yup
    .array()
    .of(
      yup.object().shape({
        id_producto: yup.number().required("El producto es requerido"),
        nombre: yup.string().required("El nombre del producto es requerido"),
        cantidad: yup
          .number()
          .required("La cantidad es requerida")
          .min(1, "La cantidad debe ser mayor a 0")
          .integer("La cantidad debe ser un número entero"),
        precio: yup
          .number()
          .required("El precio es requerido")
          .min(0, "El precio no puede ser negativo"),
      })
    )
    .min(1, "Debe agregar al menos un producto"),
  numero_seguimiento: yup.string(),
});

// Interface para producto seleccionado
interface ProductoSeleccionado {
  id_fila: string;
  id_producto: number;
  nombre: string;
  precio_unitario: number;
  precio_editable: number;
  cantidad: number;
  stock_disponible: number;
}

interface Categoria {
  id_categoria: number;
  nombre: string;
}

interface PedidoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onError: (error: string) => void;
  selectedOrder: Pedido | null;
  clientes: Cliente[];
  productos: Producto[];
  onUpdateClientes: (clientes: Cliente[]) => void;
}

export default function PedidoModal({
  isOpen,
  onClose,
  onSuccess,
  onError,
  selectedOrder,
  clientes,
  productos,
  onUpdateClientes,
}: PedidoModalProps) {
  const { userBranchId } = useAuth();
  const [showClienteModal, setShowClienteModal] = useState(false);
  const [showEditClienteModal, setShowEditClienteModal] = useState(false);
  const [selectedClienteForEdit, setSelectedClienteForEdit] = useState<Cliente | null>(null);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState<number>(0);
  const [anticipo, setAnticipo] = useState<number>(0);
  const [productoSearchTerm, setProductoSearchTerm] = useState("");
  const [filteredProductos, setFilteredProductos] = useState<Producto[]>([]);
  const [showProductoResults, setShowProductoResults] = useState(false);
  const [activeProductIndex, setActiveProductIndex] = useState(-1);
  const [searchActiveRow, setSearchActiveRow] = useState(-1);

  // Nuevos estados para modal de selección de productos (estilo ventas)
  const [showProductoModal, setShowProductoModal] = useState(false);
  const [productosSeleccionados, setProductosSeleccionados] = useState<ProductoSeleccionado[]>([]);
  const [categoriaFiltro, setCategoriaFiltro] = useState<string>("todos");
  const [permitirSinStock, setPermitirSinStock] = useState(false);
  const [categorias, setCategorias] = useState<Categoria[]>([]);


const [clienteForm, setClienteForm] = useState<ClienteCreate>({
  // Datos básicos (requeridos)
  nombre: "",
  apellidos: "",
  email: "",

  // Datos opcionales
  email2: "",
  email3: "",
  telefono: "",

  // Datos fiscales
  rfc: "",
  razons: "",
  usocfdi: "G01",
  regimen: "601",
  numregidtrib: "",

  // Dirección completa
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
});
  const [clienteFormErrors, setClienteFormErrors] = useState<
    Partial<ClienteCreate>
  >({});
  const [creatingCliente, setCreatingCliente] = useState(false);
  const [updatingCliente, setUpdatingCliente] = useState(false);

  // Estados para los catálogos de Factura.com
  const [regimenesFiscales, setRegimenesFiscales] = useState<RegimenFiscal[]>([]);
  const [usosCFDI, setUsosCFDI] = useState<UsoCFDI[]>([]);
  const [paises, setPaises] = useState<Pais[]>([]);
  const [loadingCatalogos, setLoadingCatalogos] = useState(false);

  // Función para generar número de seguimiento aleatorio
  const generateTrackingNumber = () => {
    const prefix = 'PED';
    const timestamp = Date.now().toString().slice(-8);
    const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    return `${prefix}-${timestamp}-${random}`;
  };

  const {
    register,
    handleSubmit,
    reset,
    control,
    watch,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<OrderFormData>({
    resolver: yupResolver(schema),
    defaultValues: {
      cliente: "",
      productos: [{ id_producto: 0, nombre: "", cantidad: 1, precio: 0 }],
      numero_seguimiento: generateTrackingNumber(),
      fecha: new Date().toISOString().split("T")[0],
      estado: "pendiente",
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "productos",
  });

  const productos_watch = watch("productos");

  // Función para filtrar clientes, excluyendo "público en general" y variantes
  const getClientesParaCredito = (clientes: Cliente[]) => {
    return clientes.filter((cliente) => {
      const nombreCompleto = `${cliente.nombre || ''} ${cliente.apellidos || ''}`.toLowerCase();
      const email = (cliente.email || '').toLowerCase();
      
      // Filtrar variantes comunes de "público en general"
      const patronesPublico = [
        'publico',
        'público',
        'general',
        'publico en general',
        'público en general',
        'cliente general',
        'sin cliente',
        'anonimo',
        'anónimo',
        'default',
        'generico',
        'genérico'
      ];
      
      return !patronesPublico.some(patron =>
        nombreCompleto.includes(patron) ||
        email.includes(patron) ||
        cliente.nombre?.toLowerCase().includes(patron) ||
        cliente.apellidos?.toLowerCase().includes(patron)
      );
    });
  };

  // Obtener clientes filtrados para créditos
  const clientesParaCredito = getClientesParaCredito(clientes);

  // Función para formatear nombre del cliente (compatible con ClienteSearchSelect)
  const formatClientName = (cliente: { id_cliente: number; nombre: string; apellidos?: string; apellido?: string }) => {
    const apellido = cliente.apellidos || cliente.apellido || '';
    return `${cliente.nombre} ${apellido}`.trim();
  };

  // Cargar categorías cuando se abre el modal
  useEffect(() => {
    if (isOpen) {
      // Extraer categorías únicas de los productos
      const categoriasUnicas = productos.reduce((acc: Categoria[], producto) => {
        if (producto.categoria && !acc.find(c => c.id_categoria === producto.categoria?.id_categoria)) {
          acc.push(producto.categoria);
        }
        return acc;
      }, []);
      setCategorias(categoriasUnicas);

      // Resetear productos seleccionados si no hay orden seleccionada
      if (!selectedOrder) {
        setProductosSeleccionados([]);
      }
    }
  }, [isOpen, productos, userBranchId, selectedOrder]);

  // Generar ID único para fila de producto
  const generarIdFila = () => {
    return `fila_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  };

  // Filtrar productos según búsqueda y categoría
  const getProductosFiltrados = () => {
    let filtrados = productos.filter(p => p.activo);

    // Filtrar por término de búsqueda
    if (productoSearchTerm.trim()) {
      const term = productoSearchTerm.toLowerCase();
      filtrados = filtrados.filter(p =>
        p.nombre.toLowerCase().includes(term) ||
        p.id_producto.toString().includes(term) ||
        p.descripcion?.toLowerCase().includes(term)
      );
    }

    // Filtrar por categoría
    if (categoriaFiltro !== "todos") {
      filtrados = filtrados.filter(p => p.id_categoria === Number(categoriaFiltro));
    }

    // Filtrar por stock si no se permite sin stock
    if (!permitirSinStock) {
      filtrados = filtrados.filter(p => (p.stock_total || 0) > 0);
    }

    return filtrados;
  };

  // Manejar selección de producto desde el modal
  const handleSeleccionarProducto = (producto: Producto) => {
    const nuevoProducto: ProductoSeleccionado = {
      id_fila: generarIdFila(),
      id_producto: producto.id_producto,
      nombre: producto.nombre,
      precio_unitario: producto.precio_venta,
      precio_editable: producto.precio_venta,
      cantidad: 1,
      stock_disponible: producto.stock_total || 999,
    };

    setProductosSeleccionados(prev => [...prev, nuevoProducto]);
    setShowProductoModal(false);
  };

  // Cambiar cantidad de producto
  const handleCantidadChange = (id_fila: string, cantidad: number) => {
    setProductosSeleccionados(prev =>
      prev.map(p =>
        p.id_fila === id_fila
          ? { ...p, cantidad: Math.max(1, Math.min(cantidad, p.stock_disponible)) }
          : p
      )
    );
  };

  // Cambiar precio de producto
  const handlePrecioChange = (id_fila: string, precio: number) => {
    setProductosSeleccionados(prev =>
      prev.map(p =>
        p.id_fila === id_fila
          ? { ...p, precio_editable: Math.max(0, precio) }
          : p
      )
    );
  };

  // Quitar producto
  const handleQuitarProducto = (id_fila: string) => {
    setProductosSeleccionados(prev => prev.filter(p => p.id_fila !== id_fila));
  };

  // Calcular total de productos seleccionados
  const calcularTotalProductos = () => {
    return productosSeleccionados.reduce((sum, p) => sum + (p.precio_editable * p.cantidad), 0);
  };

  // Actualizar total cuando cambien los productos seleccionados
  useEffect(() => {
    setTotal(calcularTotalProductos());
  }, [productosSeleccionados]);

  const handleProductSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    setProductoSearchTerm(e.target.value);
    setShowProductoResults(true);
    setActiveProductIndex(-1);
  };

  const getTargetIndex = () => {
    const existingProducts = watch("productos");

    const emptyRowIndex = existingProducts.findIndex(
      (p) => !p.id_producto || p.id_producto === 0
    );

    if (emptyRowIndex >= 0) {
      return emptyRowIndex;
    }

    append({ id_producto: 0, nombre: "", cantidad: 1, precio: 0 });
    return existingProducts.length;
  };

  const handleSelectProductFromSearch = (
    producto: Producto,
    productIndex: number
  ) => {
    // Verificar si el producto ya existe en la lista
    const productosActuales = watch("productos") || [];
    const productoExistenteIndex = productosActuales.findIndex(
      (p: any, idx: number) => idx !== productIndex && p.id_producto === Number(producto.id_producto)
    );

    if (productoExistenteIndex >= 0) {
      // El producto ya existe, incrementar cantidad
      const cantidadActual = Number(productosActuales[productoExistenteIndex].cantidad) || 0;
      const nuevaCantidad = cantidadActual + 1;

      setValue(`productos.${productoExistenteIndex}.cantidad`, nuevaCantidad);

      // Remover la fila vacía actual si no tiene producto
      if (productosActuales[productIndex].id_producto === 0 || !productosActuales[productIndex].nombre) {
        remove(productIndex);
      }

      showInfo(
        'Producto ya agregado',
        `Se incrementó la cantidad de "${producto.nombre}" a ${nuevaCantidad}`
      );
    } else {
      // Producto nuevo, agregarlo normalmente
      setValue(
        `productos.${productIndex}.id_producto`,
        Number(producto.id_producto)
      );
      setValue(`productos.${productIndex}.nombre`, String(producto.nombre));
      setValue(`productos.${productIndex}.precio`, Number(producto.precio_venta));

      const currentCantidad =
        Number(watch(`productos.${productIndex}.cantidad`)) || 0;
      if (currentCantidad < 1) {
        setValue(`productos.${productIndex}.cantidad`, 1);
      }

      const currentProductos = [...(watch("productos") || [])];
      setValue("productos", currentProductos);
    }

    setProductoSearchTerm("");
    setShowProductoResults(false);
    setActiveProductIndex(-1);
    setSearchActiveRow(-1);

    setTimeout(() => {
      const allProducts = getValues("productos");
      const nuevoTotal = allProducts.reduce((sum, prod) => {
        return sum + (Number(prod.cantidad) || 0) * (Number(prod.precio) || 0);
      }, 0);
      setTotal(nuevoTotal);
    }, 0);
  };

  useEffect(() => {
    if (productos && productos.length > 0) {
      if (!productoSearchTerm.trim()) {
        setFilteredProductos(productos);
      } else {
        const termLower = productoSearchTerm.toLowerCase().trim();
        const filtered = productos.filter(
          (producto) =>
            producto.nombre?.toLowerCase().includes(termLower) ||
            producto.id_producto.toString().includes(termLower)
        );
        setFilteredProductos(filtered);
      }
    } else {
      setFilteredProductos([]);
    }
  }, [productoSearchTerm, productos]);

  useEffect(() => {
    const calculatedTotal =
      productos_watch?.reduce((sum, product) => {
        const cantidad = Number(product.cantidad) || 0;
        const precio = Number(product.precio) || 0;
        const subtotal = cantidad * precio;

        return sum + subtotal;
      }, 0) || 0;

    setTotal(calculatedTotal);
  }, [productos_watch]);

  // Cargar catálogos de Factura.com cuando se abre el modal de crear cliente
  useEffect(() => {
    if (showClienteModal) {
      const loadCatalogos = async () => {
        setLoadingCatalogos(true);
        try {
          const catalogos = await facturaComCatalogService.getAllCatalogos();
          setRegimenesFiscales(catalogos.regimenes);
          setUsosCFDI(catalogos.usosCfdi);
          setPaises(catalogos.paises);
        } catch (error) {
          console.error("Error cargando catálogos:", error);
        } finally {
          setLoadingCatalogos(false);
        }
      };
      
      loadCatalogos();
    }
  }, [showClienteModal]);

  useEffect(() => {
    if (isOpen && !selectedOrder) {
      reset({
        cliente: "",
        productos: [{ id_producto: 0, nombre: "", cantidad: 1, precio: 0 }],
        numero_seguimiento: generateTrackingNumber(), // Generar número automáticamente
        fecha: new Date().toISOString().split("T")[0],
        estado: "pendiente",
      });
      setAnticipo(0);
      setTotal(0);
    } else if (isOpen && selectedOrder) {
      reset({
        cliente: `${selectedOrder.cliente.nombre} ${selectedOrder.cliente.apellidos}`,
        productos: selectedOrder.detalles.map((d) => ({
          id_producto: d.id_producto,
          nombre: d.producto?.nombre || "",
          cantidad: Number(d.cantidad),
          precio: Number(d.precio_unitario),
        })),
        numero_seguimiento: selectedOrder.numero_seguimiento || generateTrackingNumber(),
        fecha: new Date(selectedOrder.fecha).toISOString().split("T")[0],
        estado: selectedOrder.estado,
      });
      // Cargar anticipo y total del pedido
      setAnticipo(Number(selectedOrder.anticipo) || 0);
      setTotal(Number(selectedOrder.total) || 0);
    }
  }, [isOpen, selectedOrder, reset]);

  const onSubmit = async (data: OrderFormData) => {
    try {
      const productsValid = data.productos.every(
        (p) => p.id_producto && p.nombre && p.cantidad > 0 && p.precio > 0
      );

      if (!productsValid) {
        onError(
          "Por favor completa todos los datos de los productos correctamente"
        );
        return;
      }

      const clienteCompleto = data.cliente;
      const clienteEncontrado = clientesParaCredito.find(
        (c) => formatClientName(c) === clienteCompleto
      );

      if (!clienteEncontrado) {
        onError("Debe seleccionar un cliente válido para el crédito");
        return;
      }

      const detalles = data.productos.map((p) => ({
        id_producto: p.id_producto,
        cantidad: p.cantidad,
      }));

      const totalPendiente = Math.max(0, total - anticipo);

      const pedidoData = {
        id_cliente: clienteEncontrado.id_cliente,
        detalles: detalles,
        total: total,
        anticipo: anticipo > 0 ? anticipo : 0,
        total_pendiente: totalPendiente,
        estado: data.estado,
        numero_seguimiento: data.numero_seguimiento || null,
        fecha: data.fecha,
      };

      setLoading(true);

      let response;

      if (selectedOrder) {
        response = await api.put(
          `/pedidos/${selectedOrder.id_pedido}`,
          pedidoData
        );
        
        if (
          data.estado === "entregado" &&
          selectedOrder.estado !== "entregado"
        ) {
          const ventaData = {
            id_cliente: clienteEncontrado.id_cliente,
            fecha: new Date().toISOString().split("T")[0],
            estado: "completada",
            detalles: detalles.map((detalle) => ({
              id_producto: detalle.id_producto,
              cantidad: detalle.cantidad,
              precio_unitario:
                data.productos.find(
                  (p) => p.id_producto === detalle.id_producto
                )?.precio || 0,
            })),
            total: total,
            observaciones: `Venta generada automáticamente a partir del crédito #${selectedOrder.id_pedido}`,
            id_tipo_pago: 1,
            id_sucursal: 1,
          };

          try {
            const ventaResponse = await createVenta(ventaData);
            await showSuccess(
              `Crédito actualizado y registrado como venta correctamente. ID de venta: ${ventaResponse.id_venta}`
            );
          } catch (ventaError) {
            await showWarning(
              "Se actualizó el crédito, pero hubo un error al registrarlo como venta."
            );
          }
        }
      } else {
        response = await api.post("/pedidos", pedidoData);
      }

      handleClose();

      await showSuccess(`Pedido ${selectedOrder ? "actualizado" : "creado"} correctamente`);

      onSuccess();
    } catch (err: any) {
      let errorMessage =
        "Error al guardar el pedido. Por favor, verifica los datos e intenta nuevamente.";

      if (err.response && err.response.data) {
        errorMessage = err.response.data.message || errorMessage;
      } else if (err.message) {
        errorMessage = err.message;
      }

      onError(errorMessage);
      await showError(`Error: ${errorMessage}`);
    } finally {
      setLoading(false);
    }
  };

  const handleAddProduct = () => {
    append({
      id_producto: 0,
      nombre: "",
      cantidad: 1,
      precio: 0,
    });
  };

  const handleRemoveProduct = (index: number) => {
    if (fields.length > 1) {
      remove(index);
    }
  };

  const handleProductChange = (index: number, productId: number) => {
    const selectedProduct = productos.find(
      (p) => p.id_producto === Number(productId)
    );

    if (selectedProduct) {
      setValue(`productos.${index}.nombre`, selectedProduct.nombre);
      setValue(`productos.${index}.precio`, selectedProduct.precio_venta);

      const cantidad = Number(getValues(`productos.${index}.cantidad`)) || 1;

      setTimeout(() => {
        const allProducts = getValues("productos");
        const nuevoTotal = allProducts.reduce((sum, prod) => {
          return (
            sum + (Number(prod.cantidad) || 0) * (Number(prod.precio) || 0)
          );
        }, 0);

        setTotal(nuevoTotal);
      }, 0);
    } else {
      setValue(`productos.${index}.nombre`, "");
      setValue(`productos.${index}.precio`, 0);
    }
  };

  const validateClienteForm = () => {
    const errors: Partial<ClienteCreate> = {};

    if (!clienteForm.nombre.trim()) {
      errors.nombre = "El nombre es requerido";
    }

    // Apellidos es opcional

    // Email ya no es obligatorio - solo validar formato si se proporciona
    if (clienteForm.email && clienteForm.email.trim() && !/\S+@\S+\.\S+/.test(clienteForm.email)) {
      errors.email = "El email no es válido";
    }

    setClienteFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

const handleCreateCliente = async () => {
  if (!validateClienteForm()) {
    return;
  }
  
  try {
    setCreatingCliente(true);

    // 🎯 FLUJO CORREGIDO: Una sola petición a tu backend
    // Tu backend se encarga de guardar local + Factura.com
    const clienteDataCompleto: any = {
      // Datos básicos (requeridos)
      nombre: clienteForm.nombre.trim(),
      apellidos: clienteForm.apellidos.trim(),
    };

    // Datos opcionales - solo agregar si tienen valor
    if (clienteForm.email?.trim()) {
      clienteDataCompleto.email = clienteForm.email.trim();
    }
    if (clienteForm.email2?.trim()) {
      clienteDataCompleto.email2 = clienteForm.email2.trim();
    }
    if (clienteForm.email3?.trim()) {
      clienteDataCompleto.email3 = clienteForm.email3.trim();
    }
    if (clienteForm.telefono?.trim()) {
      clienteDataCompleto.telefono = clienteForm.telefono.trim();
    }

    // Agregar datos fiscales (solo si tienen valor)
    if (clienteForm.rfc?.trim()) {
      clienteDataCompleto.rfc = clienteForm.rfc.trim().toUpperCase();
    }
    if (clienteForm.razons?.trim()) {
      clienteDataCompleto.razons = clienteForm.razons.trim();
    }
    if (clienteForm.numregidtrib?.trim()) {
      clienteDataCompleto.numregidtrib = clienteForm.numregidtrib.trim();
    }

    // Siempre incluir estos con valores por defecto
    clienteDataCompleto.usocfdi = clienteForm.usocfdi?.trim() || "G01";
    clienteDataCompleto.regimen = clienteForm.regimen?.trim() || "616";
    clienteDataCompleto.pais = clienteForm.pais?.trim() || "MEX";

    // Agregar dirección (solo si tienen valor)
    if (clienteForm.calle?.trim()) {
      clienteDataCompleto.calle = clienteForm.calle.trim();
    }
    if (clienteForm.numero_exterior?.trim()) {
      clienteDataCompleto.numero_exterior = clienteForm.numero_exterior.trim();
    }
    if (clienteForm.numero_interior?.trim()) {
      clienteDataCompleto.numero_interior = clienteForm.numero_interior.trim();
    }
    if (clienteForm.colonia?.trim()) {
      clienteDataCompleto.colonia = clienteForm.colonia.trim();
    }
    if (clienteForm.ciudad?.trim()) {
      clienteDataCompleto.ciudad = clienteForm.ciudad.trim();
    }
    if (clienteForm.delegacion?.trim()) {
      clienteDataCompleto.delegacion = clienteForm.delegacion.trim();
    }
    if (clienteForm.localidad?.trim()) {
      clienteDataCompleto.localidad = clienteForm.localidad.trim();
    }
    if (clienteForm.estado?.trim()) {
      clienteDataCompleto.estado = clienteForm.estado.trim();
    }
    if (clienteForm.codpos && clienteForm.codpos.trim()) {
      clienteDataCompleto.codpos = clienteForm.codpos.trim();
    }

    // Flag para sincronización con Factura.com
    clienteDataCompleto.sync_factura_com = !!(
      clienteForm.rfc?.trim() &&
      clienteForm.razons?.trim() &&
      clienteForm.codpos &&
      clienteForm.regimen?.trim()
    );

    // Debug: ver qué se está enviando
    console.log("📤 Datos que se enviarán al backend:", clienteDataCompleto);

    // ✅ UNA SOLA PETICIÓN: Tu backend maneja todo
    const response = await api.post("/clientes", clienteDataCompleto);
    const newCliente = response.data;

    // Mensaje basado en la respuesta del backend
    const mensaje = newCliente.factura_com_synced
      ? 'Cliente creado exitosamente en el sistema local y sincronizado con Factura.com'
      : 'Cliente creado exitosamente en el sistema local';

    await showSuccess(mensaje);

    // Actualizar lista de clientes en el componente padre
    onUpdateClientes([...clientes, newCliente]);

    // Seleccionar automáticamente el nuevo cliente en el formulario
    setValue("cliente", `${newCliente.nombre} ${newCliente.apellidos}`);

    // Cerrar modal y limpiar formulario
    setShowClienteModal(false);
    
    // Resetear formulario con valores iniciales completos
    setClienteForm({
      nombre: "",
      apellidos: "",
      email: "",
      email2: "",
      email3: "",
      telefono: "",
      rfc: "",
      razons: "",
      usocfdi: "G01",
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
      pais: "MEX"
    });

    // Limpiar errores
    setClienteFormErrors({});

  } catch (err: any) {
    console.error("❌ Error al crear cliente:", err);
    
    // Procesar mensaje de error más robusto
    let errorMessage = "Error al crear el cliente.";
    
    if (err.response?.data?.message) {
      errorMessage = err.response.data.message;
    } else if (err.response?.data?.error) {
      errorMessage = err.response.data.error;
    } else if (err.response?.data) {
      // Si hay datos pero no message ni error, intentar extraer información útil
      errorMessage = JSON.stringify(err.response.data);
    } else if (err.message) {
      errorMessage = err.message;
    }

    console.error("❌ Mensaje de error procesado:", errorMessage);

    // Mostrar error específico en el campo correspondiente
    if (errorMessage.toLowerCase().includes('email') || 
        errorMessage.toLowerCase().includes('correo') ||
        errorMessage.toLowerCase().includes('duplicate') && errorMessage.toLowerCase().includes('email')) {
      setClienteFormErrors({
        email: "Este email ya está registrado. Por favor usa otro email.",
      });
    } else if (errorMessage.toLowerCase().includes('rfc') ||
               (errorMessage.toLowerCase().includes('duplicate') && errorMessage.toLowerCase().includes('rfc'))) {
      setClienteFormErrors({
        rfc: "Este RFC ya está registrado. Por favor verifica el RFC.",
      });
    } else if (errorMessage.toLowerCase().includes('telefono') || 
               errorMessage.toLowerCase().includes('teléfono') ||
               errorMessage.toLowerCase().includes('phone')) {
      setClienteFormErrors({
        telefono: "Error con el número de teléfono. Verifica el formato.",
      });
    } else if (errorMessage.toLowerCase().includes('nombre') ||
               errorMessage.toLowerCase().includes('name')) {
      setClienteFormErrors({
        nombre: "Error con el nombre del cliente.",
      });
    } else {
      // Error general - mostrar en el campo nombre
      setClienteFormErrors({
        nombre: `Error: ${errorMessage}`,
      });
    }
    
    // También mostrar alert con el error para debugging
    await showError(`Error al crear cliente: ${errorMessage}`);
    
  } finally {
    // Siempre resetear el estado de carga
    setCreatingCliente(false);
  }
};
  const handleEditCliente = (cliente: Cliente) => {
    setSelectedClienteForEdit(cliente);
    setClienteForm({
      nombre: cliente.nombre,
      apellidos: cliente.apellido, // Corregir: debería ser apellido no apellidos
      email: cliente.email,
      telefono: cliente.telefono || "",
    });
    setClienteFormErrors({});
    setShowEditClienteModal(true);
  };

  const handleUpdateCliente = async () => {
    if (!validateClienteForm() || !selectedClienteForEdit) {
      return;
    }
    try {
      setUpdatingCliente(true);

      const response = await api.put(`/clientes/${selectedClienteForEdit.id_cliente}`, clienteForm);
      const updatedCliente = response.data;

      // Actualizar la lista de clientes
      const updatedClientes = clientes.map(c => 
        c.id_cliente === selectedClienteForEdit.id_cliente ? updatedCliente : c
      );
      onUpdateClientes(updatedClientes);

      // Si el cliente editado es el actualmente seleccionado en el formulario, actualizar el valor
      const currentClienteValue = watch("cliente");
      const oldClienteName = `${selectedClienteForEdit.nombre} ${selectedClienteForEdit.apellido}`;
      if (currentClienteValue === oldClienteName) {
        setValue("cliente", `${updatedCliente.nombre} ${updatedCliente.apellido}`);
      }

      setShowEditClienteModal(false);
      setSelectedClienteForEdit(null);
      setClienteForm({
        nombre: "",
        apellidos: "",
        email: "",
        telefono: "",
      });
      setClienteFormErrors({});

      await showSuccess("Cliente actualizado correctamente");
    } catch (err: any) {
      let errorMessage = "Error al actualizar el cliente.";
      if (err.response && err.response.data && err.response.data.message) {
        errorMessage = err.response.data.message;
      } else if (err.message) {
        errorMessage = err.message;
      }

      setClienteFormErrors({
        email: `Error al actualizar el cliente: ${errorMessage}`,
      });
    } finally {
      setUpdatingCliente(false);
    }
  };

const handleClienteFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
  const { name, value } = e.target;
  
  // Procesar el valor según el tipo de campo
  let processedValue: string | number = value;
  
  // Campos numéricos especiales
  if (name === 'codpos') {
    // Código postal: solo dígitos, máximo 5, mantener como string para preservar ceros iniciales
    const numericValue = value.replace(/\D/g, '').slice(0, 5);
    processedValue = numericValue;
  } else if (name === 'rfc') {
    // RFC siempre en mayúsculas - NO hacer trim aquí
    processedValue = value.toUpperCase();
  } else if (name === 'email' || name === 'email2' || name === 'email3') {
    // Emails en minúsculas - NO hacer trim aquí
    processedValue = value.toLowerCase();
  } else if (name === 'telefono') {
    // Solo números para teléfono
    processedValue = value.replace(/\D/g, '');
  } else {
    processedValue = value;
  }
  
  setClienteForm(prev => ({
    ...prev,
    [name]: processedValue,
  }));

  // Limpiar error del campo si existe
  if (clienteFormErrors[name as keyof ClienteCreate]) {
    setClienteFormErrors(prev => ({
      ...prev,
      [name]: undefined,
    }));
  }
};
  const handleClose = () => {
    reset();
    setProductoSearchTerm("");
    setShowProductoResults(false);
    setActiveProductIndex(-1);
    setSearchActiveRow(-1);
    setTotal(0);
    setAnticipo(0);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Modal principal de crédito */}
      <div className="fixed inset-0 z-50 overflow-y-auto">
        <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
          <div
            className="fixed inset-0 bg-gray-500 dark:bg-black bg-opacity-75 dark:bg-opacity-60 transition-opacity"
            onClick={handleClose}
          ></div>

          <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>

          <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-4xl sm:w-full">
            <form onSubmit={handleSubmit(onSubmit)}>
              <div className="bg-white dark:bg-dark-elevated p-4 sm:p-6">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg sm:text-xl leading-6 font-medium text-gray-900 dark:text-dark-text">
                    {selectedOrder ? "Editar Crédito" : "Nuevo Crédito"}
                  </h3>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="text-gray-400 dark:text-dark-muted hover:text-gray-500 dark:hover:text-dark-subtle"
                  >
                    <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                <div className="space-y-4">

              {/* Selección de Cliente con búsqueda */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                  Cliente <span className="text-red-500">*</span>
                </label>
                <ClienteSearchSelect
                  clientes={clientesParaCredito.map(c => ({
                    id_cliente: c.id_cliente,
                    nombre: c.nombre,
                    apellidos: c.apellidos || c.apellido || '',
                    email: c.email || '',
                    rfc: c.rfc || '',
                    telefono: c.telefono,
                    activo: c.activo
                  }))}
                  value={watch("cliente") || ""}
                  onChange={(clienteFormatted) => {
                    setValue("cliente", clienteFormatted);
                  }}
                  onCreateNew={() => setShowClienteModal(true)}
                  error={errors.cliente?.message}
                  disabled={false}
                  formatClientName={formatClientName}
                />
                <p className="mt-1 text-xs text-gray-500 dark:text-dark-muted">
                  Solo se muestran clientes registrados válidos para créditos (excluye público en general)
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                    Fecha
                  </label>
                  <input
                    type="date"
                    {...register("fecha")}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-xs sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                  {errors.fecha && (
                    <p className="mt-1 text-sm text-red-600">
                      {errors.fecha.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                    Estado
                  </label>
                  <select
                    {...register("estado")}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-xs sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  >
                    <option value="pendiente">Pendiente</option>
                    <option value="entregado">Cobrado</option>
                    <option value="cancelado">Cancelado</option>
                  </select>
                  {errors.estado && (
                    <p className="mt-1 text-sm text-red-600">
                      {errors.estado.message}
                    </p>
                  )}
                </div>
              </div>

              {/* Sección de Productos - Nuevo diseño estilo Ventas */}
              <div>
                <div className="flex justify-between items-center gap-2 mb-3">
                  <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle">
                    Productos
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setProductoSearchTerm("");
                      setShowProductoModal(true);
                    }}
                    className="inline-flex items-center px-3 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                  >
                    <svg className="h-5 w-5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                    </svg>
                    Buscar Producto
                  </button>
                </div>

                {/* Tabla de productos seleccionados */}
                {productosSeleccionados.length > 0 ? (
                  <div className="border border-gray-200 dark:border-dark-border rounded-lg overflow-hidden">
                    {/* Header de la tabla */}
                    <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3">
                      <div className="grid grid-cols-12 gap-3 text-sm font-medium text-gray-700 dark:text-dark-subtle">
                        <div className="col-span-4">Producto</div>
                        <div className="col-span-2 text-center">Cantidad</div>
                        <div className="col-span-3 text-center">Precio Unit. (Editable)</div>
                        <div className="col-span-2 text-center">Subtotal</div>
                        <div className="col-span-1 text-center">Acción</div>
                      </div>
                    </div>

                    {/* Filas de productos */}
                    <div className="bg-white dark:bg-dark-elevated divide-y divide-gray-200 dark:divide-dark-border">
                      {productosSeleccionados.map((producto) => {
                        const subtotal = producto.precio_editable * producto.cantidad;
                        return (
                          <div key={producto.id_fila} className="px-4 py-3">
                            <div className="grid grid-cols-12 gap-3 items-center">
                              {/* Producto */}
                              <div className="col-span-4">
                                <button
                                  type="button"
                                  className="w-full text-left px-3 py-2 border border-gray-300 dark:border-dark-border rounded-md text-sm hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900 dark:text-dark-text"
                                >
                                  {producto.nombre}
                                </button>
                              </div>

                              {/* Cantidad */}
                              <div className="col-span-2">
                                <input
                                  type="number"
                                  min="1"
                                  max={producto.stock_disponible}
                                  value={producto.cantidad}
                                  onChange={(e) => handleCantidadChange(producto.id_fila, Number(e.target.value))}
                                  className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 text-center font-medium focus:outline-none focus:ring-blue-500 focus:border-blue-500 text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                                />
                              </div>

                              {/* Precio Unitario Editable */}
                              <div className="col-span-3">
                                <div className="relative">
                                  <span className="absolute left-3 top-2 text-gray-500 dark:text-dark-muted text-sm">$</span>
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={producto.precio_editable}
                                    onChange={(e) => handlePrecioChange(producto.id_fila, Number(e.target.value))}
                                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 pl-7 pr-3 text-center font-medium bg-white dark:bg-dark-input focus:outline-none focus:ring-blue-500 focus:border-blue-500 text-sm text-gray-900 dark:text-dark-text"
                                  />
                                </div>
                              </div>

                              {/* Subtotal */}
                              <div className="col-span-2">
                                <div className="text-center p-2 border rounded-md bg-green-50 dark:bg-green-900/30 border-green-200 dark:border-green-700">
                                  <span className="font-bold text-green-800 dark:text-green-400">
                                    ${subtotal.toFixed(2)}
                                  </span>
                                </div>
                              </div>

                              {/* Acción - Eliminar */}
                              <div className="col-span-1 flex justify-center">
                                <button
                                  type="button"
                                  onClick={() => handleQuitarProducto(producto.id_fila)}
                                  className="inline-flex items-center justify-center h-8 w-8 rounded-full text-red-500 hover:bg-red-100 hover:text-red-700 transition-colors"
                                >
                                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                  </svg>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="border border-gray-200 dark:border-dark-border rounded-lg p-8 text-center text-gray-500 dark:text-dark-muted">
                    <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                    </svg>
                    <p className="mt-2">No hay productos agregados</p>
                    <p className="text-sm">Haz clic en "Buscar Producto" para agregar</p>
                  </div>
                )}
              </div>

              {/* Campo de Anticipo */}
              <div>
                <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                  Anticipo / Dinero Disponible del Cliente
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-gray-500 dark:text-dark-muted">$</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={anticipo}
                    onChange={(e) => {
                      const valor = parseFloat(e.target.value) || 0;
                      setAnticipo(valor >= 0 ? valor : 0);
                    }}
                    className="block w-full pl-8 pr-3 py-2 border-2 border-gray-300 dark:border-dark-border bg-gray-50 dark:bg-dark-surface text-gray-900 dark:text-dark-text rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 sm:text-sm hover:border-gray-400 transition-colors"
                    placeholder="0.00"
                  />
                </div>
                <p className="mt-1 text-xs text-gray-500 dark:text-dark-muted">
                  Cantidad que el cliente tiene disponible/adelantada para este pedido
                </p>
              </div>

              <div className="border-t border-gray-200 dark:border-dark-border pt-3 sm:pt-4 space-y-2 sm:space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle">
                    Subtotal:
                  </span>
                  <span className="text-sm sm:text-base font-medium text-gray-900 dark:text-dark-text">
                    ${total.toFixed(2)}
                  </span>
                </div>

                {anticipo > 0 && (
                  <>
                    <div className="flex justify-between items-center text-green-600">
                      <span className="text-xs sm:text-sm font-medium">
                        Anticipo:
                      </span>
                      <span className="text-sm sm:text-base font-medium">
                        - ${anticipo.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center pt-2 border-t border-gray-200 dark:border-dark-border">
                      <span className="text-sm sm:text-base font-semibold text-gray-900 dark:text-dark-text">
                        Total Pendiente:
                      </span>
                      <span className="text-lg sm:text-xl font-bold text-blue-600">
                        ${Math.max(0, total - anticipo).toFixed(2)}
                      </span>
                    </div>
                  </>
                )}

                {anticipo === 0 && (
                  <div className="flex justify-between items-center pt-2 border-t border-gray-200 dark:border-dark-border">
                    <span className="text-sm sm:text-base font-semibold text-gray-900 dark:text-dark-text">
                      Total del Crédito:
                    </span>
                    <span className="text-lg sm:text-xl font-bold text-gray-900 dark:text-dark-text">
                      ${total.toFixed(2)}
                    </span>
                  </div>
                )}
              </div>
              </div>
            </div>

            <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3 sm:px-6 flex flex-col-reverse sm:flex-row gap-2 sm:gap-3">
              <button
                type="button"
                onClick={handleClose}
                disabled={loading}
                className="w-full sm:w-auto inline-flex justify-center rounded-md border border-gray-300 dark:border-dark-border shadow-sm px-4 py-2 bg-white dark:bg-dark-input text-base sm:text-sm font-medium text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={loading || total === 0}
                className="w-full sm:w-auto inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-blue-600 text-base sm:text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                {loading
                  ? "Guardando..."
                  : selectedOrder
                  ? "Guardar Cambios"
                  : "Crear Crédito"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>

      {/* Modal de Crear Cliente */}
      {showClienteModal && (
        <div className="fixed z-[60] inset-0 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div
              className="fixed inset-0 transition-opacity"
              aria-hidden="true"
              onClick={() => setShowClienteModal(false)}
            >
              <div className="absolute inset-0 bg-gray-500 dark:bg-black opacity-75 dark:opacity-60"></div>
            </div>
            <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-4xl sm:w-full max-h-[85vh] overflow-y-auto">
              <div className="bg-white dark:bg-dark-elevated p-4 sm:p-6">
                <h3 className="text-lg sm:text-xl leading-6 font-medium text-gray-900 dark:text-dark-text mb-4">
                  Nuevo Cliente
                </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            {/* Información Personal */}
            <div className="space-y-3 sm:space-y-4">
              <h4 className="text-sm sm:text-md font-medium text-gray-800 dark:text-dark-text border-b dark:border-dark-border pb-2">Información Personal</h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Nombre *
                  </label>
                  <input
                    type="text"
                    name="nombre"
                    value={clienteForm.nombre}
                    onChange={handleClienteFormChange}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                  {clienteFormErrors.nombre && (
                    <p className="mt-1 text-sm text-red-600">{clienteFormErrors.nombre}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Apellidos *
                  </label>
                  <input
                    type="text"
                    name="apellidos"
                    value={clienteForm.apellidos}
                    onChange={handleClienteFormChange}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                  {clienteFormErrors.apellidos && (
                    <p className="mt-1 text-sm text-red-600">{clienteFormErrors.apellidos}</p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                  Email Principal (Opcional)
                </label>
                <input
                  type="text"
                  name="email"
                  value={clienteForm.email || ""}
                  onChange={handleClienteFormChange}
                  placeholder="correo@ejemplo.com"
                  className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                />
                {clienteFormErrors.email && (
                  <p className="mt-1 text-sm text-red-600">{clienteFormErrors.email}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Email 2
                  </label>
                  <input
                    type="email"
                    name="email2"
                    value={clienteForm.email2 || ""}
                    onChange={handleClienteFormChange}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Email 3
                  </label>
                  <input
                    type="email"
                    name="email3"
                    value={clienteForm.email3 || ""}
                    onChange={handleClienteFormChange}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                  Teléfono
                </label>
                <input
                  type="tel"
                  name="telefono"
                  value={clienteForm.telefono || ""}
                  onChange={handleClienteFormChange}
                  className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                />
              </div>
            </div>

            {/* Información Fiscal y Dirección */}
            <div className="space-y-3 sm:space-y-4">
              <h4 className="text-sm sm:text-md font-medium text-gray-800 dark:text-dark-text border-b dark:border-dark-border pb-2">Información Fiscal</h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    RFC
                  </label>
                  <input
                    type="text"
                    name="rfc"
                    value={clienteForm.rfc || ""}
                    onChange={handleClienteFormChange}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                  {clienteFormErrors.rfc && (
                    <p className="mt-1 text-sm text-red-600">{clienteFormErrors.rfc}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Régimen Fiscal
                  </label>
                  <select
                    name="regimen"
                    value={clienteForm.regimen || ""}
                    onChange={handleClienteFormChange}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                    disabled={loadingCatalogos}
                  >
                    <option value="">
                      {loadingCatalogos ? "Cargando..." : "Seleccionar régimen fiscal"}
                    </option>
                    {regimenesFiscales.map((regimen) => (
                      <option key={regimen.clave} value={regimen.clave}>
                        {regimen.clave} - {regimen.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                  Razón Social
                </label>
                <input
                  type="text"
                  name="razons"
                  value={clienteForm.razons || ""}
                  onChange={handleClienteFormChange}
                  className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Uso de CFDI
                  </label>
                  <select
                    name="usocfdi"
                    value={clienteForm.usocfdi || ""}
                    onChange={handleClienteFormChange}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                    disabled={loadingCatalogos}
                  >
                    <option value="">
                      {loadingCatalogos ? "Cargando..." : "Seleccionar uso de CFDI"}
                    </option>
                    {usosCFDI.map((uso) => (
                      <option key={uso.clave} value={uso.clave}>
                        {uso.clave} - {uso.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Número de Registro ID Tributario
                  </label>
                  <input
                    type="text"
                    name="numregidtrib"
                    value={clienteForm.numregidtrib || ""}
                    onChange={handleClienteFormChange}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                </div>
              </div>

              <h4 className="text-sm sm:text-md font-medium text-gray-800 dark:text-dark-text border-b dark:border-dark-border pb-2 mt-4 sm:mt-6">Dirección</h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                <div className="col-span-1 sm:col-span-2">
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Calle
                  </label>
                  <input
                    type="text"
                    name="calle"
                    value={clienteForm.calle || ""}
                    onChange={handleClienteFormChange}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    No. Exterior (Opcional)
                  </label>
                  <input
                    type="text"
                    name="numero_exterior"
                    value={clienteForm.numero_exterior || ""}
                    onChange={handleClienteFormChange}
                    placeholder="Número exterior"
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    No. Interior
                  </label>
                  <input
                    type="text"
                    name="numero_interior"
                    value={clienteForm.numero_interior || ""}
                    onChange={handleClienteFormChange}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Colonia
                  </label>
                  <input
                    type="text"
                    name="colonia"
                    value={clienteForm.colonia || ""}
                    onChange={handleClienteFormChange}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Ciudad
                  </label>
                  <input
                    type="text"
                    name="ciudad"
                    value={clienteForm.ciudad || ""}
                    onChange={handleClienteFormChange}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Delegación/Municipio
                  </label>
                  <input
                    type="text"
                    name="delegacion"
                    value={clienteForm.delegacion || ""}
                    onChange={handleClienteFormChange}
                    placeholder="Opcional"
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Localidad
                  </label>
                  <input
                    type="text"
                    name="localidad"
                    value={clienteForm.localidad || ""}
                    onChange={handleClienteFormChange}
                    placeholder="Opcional"
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Estado
                  </label>
                  <input
                    type="text"
                    name="estado"
                    value={clienteForm.estado || ""}
                    onChange={handleClienteFormChange}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    Código Postal
                  </label>
                  <input
                    type="text"
                    name="codpos"
                    value={clienteForm.codpos || ""}
                    onChange={handleClienteFormChange}
                    placeholder="5 dígitos"
                    maxLength={5}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                    País *
                  </label>
                  <select
                    name="pais"
                    value={clienteForm.pais || ""}
                    onChange={handleClienteFormChange}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                    disabled={loadingCatalogos}
                  >
                    <option value="">
                      {loadingCatalogos ? "Cargando..." : "Seleccionar país"}
                    </option>
                    {paises.map((pais) => (
                      <option key={pais.clave} value={pais.clave}>
                        {pais.clave} - {pais.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3 sm:px-6 flex flex-col-reverse sm:flex-row-reverse gap-2 sm:gap-3">
          <button
            type="button"
            onClick={handleCreateCliente}
            disabled={creatingCliente}
            className="w-full sm:w-auto inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-primary-600 text-xs sm:text-sm font-medium text-white hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
          >
            {creatingCliente ? (
              <span className="flex items-center">
                <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Guardando...
              </span>
            ) : (
              "Guardar Cliente"
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowClienteModal(false);
              setClienteForm({
                nombre: "",
                apellidos: "",
                email: "",
                email2: "",
                email3: "",
                telefono: "",
                rfc: "",
                razons: "",
                usocfdi: "G01",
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
                pais: "MEX"
              });
              setClienteFormErrors({});
            }}
            className="w-full sm:w-auto inline-flex justify-center rounded-md border border-gray-300 dark:border-dark-border shadow-sm px-4 py-2 bg-white dark:bg-dark-input text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  </div>
      )}

      {/* Modal de Editar Cliente */}
      {showEditClienteModal && selectedClienteForEdit && (
        <div className="fixed z-[60] inset-0 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div
              className="fixed inset-0 transition-opacity"
              aria-hidden="true"
              onClick={() => setShowEditClienteModal(false)}
            >
              <div className="absolute inset-0 bg-gray-500 dark:bg-black opacity-75 dark:opacity-60"></div>
            </div>
            <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-2xl sm:w-full">
              <div className="bg-white dark:bg-dark-elevated p-4 sm:p-6 space-y-4 sm:space-y-5">
                <h3 className="text-lg sm:text-xl leading-6 font-medium text-gray-900 dark:text-dark-text">
                  Editar Cliente: {formatClientName(selectedClienteForEdit)}
                </h3>

                <div className="space-y-3 sm:space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div>
                      <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        Nombre *
                      </label>
                      <input
                        type="text"
                        name="nombre"
                        value={clienteForm.nombre}
                        onChange={handleClienteFormChange}
                        className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                      />
                      {clienteFormErrors.nombre && (
                        <p className="mt-1 text-sm text-red-600">
                          {clienteFormErrors.nombre}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                        Apellidos *
                      </label>
                      <input
                        type="text"
                        name="apellidos"
                        value={clienteForm.apellidos}
                        onChange={handleClienteFormChange}
                        className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                      />
                      {clienteFormErrors.apellidos && (
                        <p className="mt-1 text-sm text-red-600">
                          {clienteFormErrors.apellidos}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                      Email *
                    </label>
                    <input
                      type="email"
                      name="email"
                      value={clienteForm.email}
                      onChange={handleClienteFormChange}
                      className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                    />
                    {clienteFormErrors.email && (
                      <p className="mt-1 text-sm text-red-600">
                        {clienteFormErrors.email}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                      Teléfono
                    </label>
                    <input
                      type="tel"
                      name="telefono"
                      value={clienteForm.telefono || ""}
                      onChange={handleClienteFormChange}
                      className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3 sm:px-6 flex flex-col-reverse sm:flex-row-reverse gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={handleUpdateCliente}
                  disabled={updatingCliente}
                  className="w-full sm:w-auto inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-blue-600 text-xs sm:text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                >
                  {updatingCliente ? (
                    <span className="flex items-center">
                      <svg
                        className="animate-spin -ml-1 mr-2 h-4 w-4 text-white"
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                      >
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        ></circle>
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        ></path>
                      </svg>
                      Actualizando...
                    </span>
                  ) : (
                    "Actualizar Cliente"
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowEditClienteModal(false);
                    setSelectedClienteForEdit(null);
                    setClienteForm({
                      nombre: "",
                      apellidos: "",
                      email: "",
                      telefono: "",
                    });
                    setClienteFormErrors({});
                  }}
                  className="w-full sm:w-auto inline-flex justify-center rounded-md border border-gray-300 dark:border-dark-border shadow-sm px-4 py-2 bg-white dark:bg-dark-input text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Selección de Producto */}
      {showProductoModal && (
        <div className="fixed z-[60] inset-0 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div
              className="fixed inset-0 transition-opacity"
              aria-hidden="true"
              onClick={() => setShowProductoModal(false)}
            >
              <div className="absolute inset-0 bg-gray-500 dark:bg-black opacity-75 dark:opacity-60"></div>
            </div>

            <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
              <div className="bg-white dark:bg-dark-elevated px-4 pt-5 pb-4 sm:p-6">
                {/* Header */}
                <div className="flex justify-between items-start mb-4">
                  <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-dark-text">
                    Seleccionar Producto
                  </h3>
                  <button
                    onClick={() => setShowProductoModal(false)}
                    className="text-gray-400 dark:text-dark-muted hover:text-gray-500 dark:hover:text-dark-subtle"
                  >
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                {/* Buscador */}
                <div className="mb-4">
                  <input
                    type="text"
                    value={productoSearchTerm}
                    onChange={(e) => setProductoSearchTerm(e.target.value)}
                    placeholder="Buscar producto por nombre, ID o descripción..."
                    className="w-full px-4 py-2 border border-gray-300 dark:border-dark-border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                    autoFocus
                  />
                </div>

                {/* Filtros */}
                <div className="flex flex-wrap gap-3 mb-4">
                  <select
                    value={categoriaFiltro}
                    onChange={(e) => setCategoriaFiltro(e.target.value)}
                    className="px-3 py-2 border border-gray-300 dark:border-dark-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  >
                    <option value="todos">Todos los productos</option>
                    {categorias.map((cat) => (
                      <option key={cat.id_categoria} value={cat.id_categoria}>
                        {cat.nombre}
                      </option>
                    ))}
                  </select>

                  <label className="inline-flex items-center text-sm">
                    <input
                      type="checkbox"
                      checked={permitirSinStock}
                      onChange={(e) => setPermitirSinStock(e.target.checked)}
                      className="h-4 w-4 text-blue-600 border-gray-300 dark:border-dark-border rounded focus:ring-blue-500"
                    />
                    <span className="ml-2 text-gray-600 dark:text-dark-subtle">Generar cotización (permitir productos sin stock)</span>
                  </label>
                </div>

                {/* Lista de productos */}
                <div className="max-h-96 overflow-y-auto">
                  {getProductosFiltrados().length === 0 ? (
                    <p className="text-center text-gray-500 dark:text-dark-muted py-8">
                      No se encontraron productos.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {getProductosFiltrados().map((producto) => (
                        <button
                          key={producto.id_producto}
                          type="button"
                          onClick={() => handleSeleccionarProducto(producto)}
                          className="w-full text-left p-4 border border-gray-200 dark:border-dark-border rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/20 hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
                        >
                          <div className="flex justify-between items-center">
                            <div>
                              <p className="font-medium text-gray-900 dark:text-dark-text">
                                {producto.id_producto} - {producto.nombre}
                              </p>
                              <p className="text-sm text-gray-500 dark:text-dark-muted">{producto.descripcion}</p>
                            </div>
                            <div className="text-right">
                              <p className="font-bold text-lg text-green-600">
                                ${Number(producto.precio_venta).toFixed(2)}
                              </p>
                              <p className="text-xs text-green-500">
                                Stock: {producto.stock_total || 0}
                              </p>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

    </>
  );
}