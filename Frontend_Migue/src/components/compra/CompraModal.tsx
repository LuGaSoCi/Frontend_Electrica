import { useState, useEffect } from "react";
import { useForm, useFieldArray, Controller } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import {
  createCompra,
  updateCompra,
  createProveedor,
  Compra,
  Proveedor,
  ProveedorFormData,
} from "../../services/comprasService";
import { Producto } from "../../services/productosService";
import { showSuccess, showError, showWarning, showConfirm, showInfo } from '../../utils/sweetAlert';
import { useAuth } from "../../hooks/useAuth";
import { ProveedorSearchSelect } from "../common/ProveedorSearchSelect";

// FUNCIÓN HELPER: Convertir fecha a formato YYYY-MM-DD (hora local del servidor/sistema)
const convertirFechaMexico = (fecha: Date | string): string => {
  const fechaObj = typeof fecha === 'string' ? new Date(fecha) : fecha;
  return fechaObj.toLocaleDateString("en-CA");
};

const schema = yup.object().shape({
  id_proveedor: yup.number().required("El proveedor es requerido"),
  productos: yup
    .array()
    .of(
      yup.object().shape({
        id_producto: yup.mixed().required("El ID del producto es requerido"),
        nombre: yup.string().required("El nombre del producto es requerido"),
        cantidad: yup
          .number()
          .required("La cantidad es requerida")
          .min(1, "La cantidad debe ser mayor a 0"),
        precio: yup
          .number()
          .required("El precio es requerido")
          .min(0, "El precio no puede ser negativo"),
      })
    )
    .min(1, "Debe agregar al menos un producto"),
  fechaEntregaEsperada: yup.string().nullable(),
  numeroFactura: yup.string().required("El número de factura es requerido"),
  id_sucursal: yup.number().nullable(),
  observaciones: yup.string().nullable(),
  estado: yup
    .string()
    .oneOf(
      ["pendiente", "pedido", "en_transito", "surtido", "cancelado"],
      "Estado inválido"
    )
    .nullable(),
  tipoCompra: yup
    .string()
    .oneOf(["credito", "pagada"], "Tipo de compra inválido")
    .required("El tipo de compra es requerido"),
  fechaSurtidoCancelacion: yup.string().nullable(),
});

interface CompraModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onError: (error: string) => void;
  selectedPurchase: Compra | null;
  proveedores: Proveedor[];
  productos: Producto[];
  sucursales: any[];
  onUpdateProveedores: (proveedores: Proveedor[]) => void;
}

export default function CompraModal({
  isOpen,
  onClose,
  onSuccess,
  onError,
  selectedPurchase,
  proveedores,
  productos,
  sucursales,
  onUpdateProveedores,
}: CompraModalProps) {
  const { isAdmin } = useAuth();
  const [selectedSucursal, setSelectedSucursal] = useState<number>(0);
  const [observations, setObservations] = useState<string>("");
  const [showProviderModal, setShowProviderModal] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [total, setTotal] = useState<number>(0);
  const [productoSearchTerm, setProductoSearchTerm] = useState("");

  // Tipo para items filtrados
  type ItemFiltrado = {
    id_producto: number | string;
    nombre: string;
    costo: number;
  };

  const [filteredProductos, setFilteredProductos] = useState<ItemFiltrado[]>([]);
  const [showProductoResults, setShowProductoResults] = useState(false);
  const [activeProductIndex, setActiveProductIndex] = useState(-1);

  // Estado para el proveedor seleccionado
  const [selectedProveedor, setSelectedProveedor] = useState<Proveedor | null>(null);

  const [providerForm, setProviderForm] = useState<ProveedorFormData>({
    nombre: "",
    email: "",
    telefono: "",
    direccion: "",
  });
  const [providerFormErrors, setProviderFormErrors] = useState<
    Partial<ProveedorFormData>
  >({});
  const [creatingProvider, setCreatingProvider] = useState<boolean>(false);

  const {
    register,
    handleSubmit,
    reset,
    control,
    watch,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<any>({
    resolver: yupResolver(schema),
    defaultValues: {
      id_proveedor: "",
      productos: [
        {
          id_producto: "",
          nombre: "",
          cantidad: 1,
          precio: 0,
        },
      ],
      fechaEntregaEsperada: "",
      numeroFactura: "",
      observaciones: "",
      estado: "pendiente",
      tipoCompra: "credito",
      fechaSurtidoCancelacion: "",
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "productos",
  });

  const products_watch = watch("productos");

  useEffect(() => {
    const itemsDisponibles: any[] = [...(productos || [])];

    if (itemsDisponibles.length > 0) {
      if (!productoSearchTerm.trim()) {
        setFilteredProductos(itemsDisponibles);
      } else {
        const termLower = productoSearchTerm.toLowerCase().trim();
        const filtered = itemsDisponibles.filter(
          (producto) =>
            producto.nombre.toLowerCase().includes(termLower) ||
            producto.id_producto.toString().includes(termLower)
        );
        setFilteredProductos(filtered);
      }
    } else {
      setFilteredProductos([]);
    }
  }, [productoSearchTerm, productos]);


  const formatPrecio = (precio: number | string | undefined) => {
    if (typeof precio === "number") {
      return precio.toFixed(2);
    }
    const num = Number(precio);
    return !isNaN(num) ? num.toFixed(2) : "0.00";
  };

  const getTargetIndex = () => {
    const existingProducts = watch("productos");
    const emptyRowIndex = existingProducts.findIndex(
      (p: any) => !p.id_producto || p.id_producto === 0 || p.id_producto === ""
    );

    if (emptyRowIndex >= 0) {
      return emptyRowIndex;
    }

    append({
      id_producto: "",
      nombre: "",
      cantidad: 1,
      precio: 0,
    });
    return existingProducts.length;
  };

  const handleSelectProductFromSearch = (producto: ItemFiltrado, productIndex: number) => {
    // Verificar si el producto ya existe en la lista
    const productosActuales = watch("productos") || [];

    const productoId = producto.id_producto;
    const productoExistenteIndex = productosActuales.findIndex(
      (p: any, idx: number) => idx !== productIndex && String(p.id_producto) === String(productoId)
    );

    if (productoExistenteIndex >= 0) {
      // El producto ya existe, incrementar cantidad
      const cantidadActual = Number(productosActuales[productoExistenteIndex].cantidad) || 0;
      const nuevaCantidad = cantidadActual + 1;

      setValue(`productos.${productoExistenteIndex}.cantidad`, nuevaCantidad);

      // Remover la fila vacía actual si no tiene producto
      if (productosActuales[productIndex].id_producto === "" || productosActuales[productIndex].id_producto === 0 || !productosActuales[productIndex].nombre) {
        remove(productIndex);
      }

      showInfo(
        'Producto ya agregado',
        `Se incrementó la cantidad de "${producto.nombre}" a ${nuevaCantidad}`
      );
    } else {
      // Producto nuevo, agregarlo normalmente
      setValue(`productos.${productIndex}.id_producto`, producto.id_producto);
      setValue(`productos.${productIndex}.nombre`, producto.nombre);
      setValue(`productos.${productIndex}.precio`, producto.costo);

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

    setTimeout(recalcularTotal, 0);
  };

  const handleProductSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const term = e.target.value;
    setProductoSearchTerm(term);

    if (term.trim()) {
      setShowProductoResults(true);
    } else {
      setShowProductoResults(false);
    }

    setActiveProductIndex(-1);
  };

  const recalcularTotal = () => {
    try {
      if (typeof getValues === "function") {
        const productos = getValues("productos") || [];

        if (Array.isArray(productos)) {
          const nuevoTotal = productos.reduce((sum, product) => {
            const cantidad = Number(product?.cantidad || 0);
            const precio = Number(product?.precio || 0);
            return sum + cantidad * precio;
          }, 0);

          setTotal(nuevoTotal);
        } else {
          console.error("productos no es un array:", productos);
        }
      } else {
        console.error("getValues no está definido o no es una función");
      }
    } catch (error) {
      console.error("Error al recalcular total:", error);
    }
  };

  useEffect(() => {
    if (isOpen && !selectedPurchase) {
      // Reset form for new purchase
      reset({
        id_proveedor: "",
        productos: [
          {
            id_producto: "",
            nombre: "",
            cantidad: 1,
            precio: 0,
          },
        ],
        fechaEntregaEsperada: "",
        numeroFactura: "",
        observaciones: "",
        estado: "pendiente",
        tipoCompra: "credito",
        fechaSurtidoCancelacion: "",
      });

      setTotal(0);

      if (sucursales.length > 0) {
        setSelectedSucursal(sucursales[0].id_sucursal);
      }

      setObservations("");
      // Limpiar proveedor seleccionado para nueva compra
      setSelectedProveedor(null);
    } else if (isOpen && selectedPurchase) {
      // Mapear detalles de compra
      const detallesProductos =
        selectedPurchase.detallesCompra?.map((detalle) => ({
          id_producto: detalle.id_producto,
          nombre: detalle.producto?.nombre || detalle.nombreItem || "",
          cantidad: detalle.cantidad,
          precio: detalle.precioUnitario,
        })) || [];

      reset({
        id_proveedor: selectedPurchase.id_proveedor,
        productos:
          detallesProductos.length > 0
            ? detallesProductos
            : [
                {
                  id_producto: "",
                  nombre: "",
                  cantidad: 1,
                  precio: 0,
                },
              ],
        fechaEntregaEsperada:
          selectedPurchase.fechaEntregaEsperada ? convertirFechaMexico(selectedPurchase.fechaEntregaEsperada) : "",
        numeroFactura: selectedPurchase.numeroFactura || "",
        observaciones: selectedPurchase.observaciones || "",
        estado: selectedPurchase.estado || "pendiente",
        tipoCompra: selectedPurchase.tipoCompra || "credito",
        fechaSurtidoCancelacion:
          selectedPurchase.fechaSurtidoCancelacion ? convertirFechaMexico(selectedPurchase.fechaSurtidoCancelacion) : "",
      });

      if (detallesProductos.length > 0) {
        const totalCalculado = detallesProductos.reduce((sum, prod) => {
          return (
            sum + (Number(prod.cantidad) || 0) * (Number(prod.precio) || 0)
          );
        }, 0);
        setTotal(totalCalculado);
      } else {
        setTotal(0);
      }

      if (selectedPurchase.id_sucursal) {
        setSelectedSucursal(selectedPurchase.id_sucursal);
      }

      if (selectedPurchase.observaciones) {
        setObservations(selectedPurchase.observaciones);
      }

      // Cargar proveedor seleccionado para edición
      if (selectedPurchase.id_proveedor) {
        const proveedor = proveedores.find(p => p.id_proveedor === selectedPurchase.id_proveedor);
        if (proveedor) {
          setSelectedProveedor(proveedor);
        }
      }
    }
  }, [isOpen, selectedPurchase, reset, sucursales, proveedores]);

  const onSubmit = async (data: any) => {
    console.log('=== onSubmit ejecutado ===');
    console.log('Data recibida:', data);
    try {
      setLoading(true);

      // Filtrar productos vacíos (sin id_producto o nombre)
      const productosValidos = data.productos.filter(
        (p: any) => p.id_producto && p.nombre
      );

      console.log('Productos válidos:', productosValidos);

      // Validar que haya al menos un producto válido con precio > 0
      const productsValid = productosValidos.length > 0 && productosValidos.every(
        (p: any) => p.cantidad > 0 && p.precio > 0
      );

      if (!productsValid) {
        onError(
          "Por favor completa todos los datos de los productos correctamente (cantidad y precio mayores a 0)"
        );
        setLoading(false);
        return;
      }

      // Usar los productos válidos en lugar de todos
      data.productos = productosValidos;

      const productos: any[] = data.productos.map((p: any) => ({
        id_producto: Number(p.id_producto),
        nombre: p.nombre,
        cantidad: p.cantidad,
        precio: p.precio,
      }));

      const purchaseData = {
        id_proveedor: data.id_proveedor,
        productos,
        numeroFactura: data.numeroFactura,
        fechaEntregaEsperada: data.fechaEntregaEsperada,
        id_sucursal: selectedSucursal,
        observaciones: data.observaciones,
        estado: data.estado,
        tipoCompra: data.tipoCompra,
        fechaSurtidoCancelacion: data.fechaSurtidoCancelacion,
      };

      let response;
      if (selectedPurchase) {
        response = await updateCompra(
          selectedPurchase.id_compra!,
          purchaseData
        );

      } else {
        response = await createCompra(purchaseData);

      }

      handleClose();

      await showSuccess(
        selectedPurchase
          ? "Compra actualizada correctamente"
          : "Compra registrada correctamente"
      );

      onSuccess();
    } catch (err: any) {
      console.error("Error:", err);
      onError(
        err.message ||
          "Error al guardar la compra. Por favor, verifica los datos e intenta nuevamente."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (Array.isArray(products_watch) && products_watch.length > 0) {
      try {
        const nuevoTotal = products_watch.reduce((sum, product) => {
          const cantidad = Number(product?.cantidad || 0);
          const precio = Number(product?.precio || 0);
          return sum + cantidad * precio;
        }, 0);

        setTotal(nuevoTotal);
      } catch (error) {
        console.error("Error al calcular total desde products_watch:", error);
      }
    }
  }, [products_watch]);

  const handleAddProduct = () => {
    append({
      id_producto: "",
      nombre: "",
      cantidad: 1,
      precio: 0,
    });
    setTimeout(recalcularTotal, 0);
  };

  const handleProductChange = (index: number, productId: number) => {
    const selectedProduct = productos.find(
      (p) => p.id_producto === Number(productId)
    );

    if (selectedProduct) {
      setValue(`productos.${index}.nombre`, selectedProduct.nombre);
      setValue(`productos.${index}.precio`, selectedProduct.costo);

      setTimeout(() => {
        try {
          recalcularTotal();
        } catch (error) {
          console.error("Error al recalcular total:", error);
        }
      }, 0);
    } else {
      setValue(`productos.${index}.nombre`, "");
      setValue(`productos.${index}.precio`, 0);
    }
  };

  const handleSucursalChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedSucursal(Number(e.target.value));
  };

  const handleObservationsChange = (
    e: React.ChangeEvent<HTMLTextAreaElement>
  ) => {
    setObservations(e.target.value);
    setValue("observaciones", e.target.value);
  };

  const validateProviderForm = () => {
    const errors: any = {};

    if (!providerForm.nombre.trim()) {
      errors.nombre = "El nombre es requerido";
    }

    if (!providerForm.email.trim()) {
      errors.email = "El email es requerido";
    } else if (!/\S+@\S+\.\S+/.test(providerForm.email)) {
      errors.email = "El email no es válido";
    }

    if (!providerForm.telefono.trim()) {
      errors.telefono = "El teléfono es requerido";
    }

    setProviderFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleCreateProvider = async () => {
    if (!validateProviderForm()) {
      return;
    }

    try {
      setCreatingProvider(true);

      const newProvider = await createProveedor(providerForm);

      onUpdateProveedores([...proveedores, newProvider]);

      // Seleccionar automáticamente el nuevo proveedor
      setValue("id_proveedor", newProvider.id_proveedor);
      setSelectedProveedor(newProvider);

      setShowProviderModal(false);
      setProviderForm({
        nombre: "",
        email: "",
        telefono: "",
        direccion: "",
      });
      setProviderFormErrors({});
    } catch (err: any) {
      console.error("Error al crear proveedor:", err);
      setProviderFormErrors({
        email:
          err.message ||
          "Error al crear el proveedor. El email podría estar duplicado.",
      });
    } finally {
      setCreatingProvider(false);
    }
  };

  const handleProviderFormChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setProviderForm({
      ...providerForm,
      [name]: value,
    });

    if (providerFormErrors[name as keyof typeof providerFormErrors]) {
      setProviderFormErrors({
        ...providerFormErrors,
        [name]: undefined,
      });
    }
  };

  useEffect(() => {
    const subscription = watch((value, { name, type }) => {


      if (name && name.startsWith("productos.")) {
        recalcularTotal();
      }

      if (name === "estado") {

      }
    });

    return () => subscription.unsubscribe();
  }, [watch]);

  const handleClose = () => {
    reset();
    setObservations("");
    setProductoSearchTerm("");
    setShowProductoResults(false);
    setActiveProductIndex(-1);
    setTotal(0);
    // Limpiar estado del proveedor
    setSelectedProveedor(null);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed z-40 inset-0 overflow-y-auto bg-black/50">
      <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 sm:p-0">
        <div className="inline-block align-middle bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all w-full max-w-xs sm:max-w-sm md:max-w-2xl lg:max-w-4xl xl:max-w-6xl max-h-[90vh] overflow-y-auto">
          <form onSubmit={handleSubmit(onSubmit, (errors) => {
            console.log('=== Errores de validación ===', errors);
            // Mostrar errores más específicos al usuario
            const errorMessages: string[] = [];
            if (errors.id_proveedor) errorMessages.push('Seleccione un proveedor');
            if (errors.productos) {
              if (typeof errors.productos === 'object' && !Array.isArray(errors.productos)) {
                errorMessages.push(String(errors.productos.message || 'Error en productos'));
              } else if (Array.isArray(errors.productos)) {
                errors.productos.forEach((prodError: any, idx: number) => {
                  if (prodError) {
                    Object.keys(prodError).forEach(key => {
                      errorMessages.push(`Producto ${idx + 1}: ${prodError[key]?.message || 'Error'}`);
                    });
                  }
                });
              }
            }
            if (errors.numeroFactura) errorMessages.push('El número de factura es requerido');
            if (errors.tipoCompra) errorMessages.push('Seleccione el tipo de compra');

            if (errorMessages.length > 0) {
              onError(errorMessages.join('. '));
            } else {
              onError('Por favor complete todos los campos requeridos');
            }
          })}>
            <div className="bg-white dark:bg-dark-elevated p-4 sm:p-6 md:p-8 space-y-4 sm:space-y-5">
              <h3 className="text-lg sm:text-xl md:text-2xl leading-6 font-medium text-gray-900 dark:text-dark-text">
                {selectedPurchase ? "Editar Compra" : "Nueva Orden de Compra"}
              </h3>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                  Proveedor
                </label>
                {/* Input oculto para el ID del proveedor (usado por react-hook-form) */}
                <input type="hidden" {...register("id_proveedor")} />

                <ProveedorSearchSelect
                  proveedores={proveedores}
                  value={selectedProveedor}
                  onChange={(proveedor: Proveedor | null) => {
                    setSelectedProveedor(proveedor);
                    setValue("id_proveedor", proveedor ? proveedor.id_proveedor : "");
                  }}
                  onCreateNew={() => setShowProviderModal(true)}
                  error={errors.id_proveedor ? String(errors.id_proveedor.message) : undefined}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                {isAdmin && (
                  <div>
                    <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                      Sucursal
                    </label>
                    <select
                      value={selectedSucursal}
                      onChange={handleSucursalChange}
                      className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                    >
                      {sucursales.map((sucursal) => (
                        <option
                          key={sucursal.id_sucursal}
                          value={sucursal.id_sucursal}
                        >
                          {sucursal.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {isAdmin && (
                  <div>
                    <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                      Estado
                    </label>
                    <select
                      {...register("estado")}
                      className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                    >
                      <option value="pedido">Pedido</option>
                      <option value="surtido">Surtido</option>
                      <option value="cancelado">Cancelado</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                    Tipo de Compra
                  </label>
                  <select
                    {...register("tipoCompra")}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  >
                    <option value="credito">Crédito</option>
                    <option value="pagada">Pagada</option>
                  </select>
                  {errors.tipoCompra && (
                    <p className="mt-1 text-sm text-red-600">
                      {String(errors.tipoCompra.message)}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                    Número de Factura *
                  </label>
                  <input
                    type="text"
                    {...register("numeroFactura")}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                    placeholder="Ingrese número de factura"
                  />
                  {errors.numeroFactura && (
                    <p className="mt-1 text-sm text-red-600">
                      {String(errors.numeroFactura.message)}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                    Fecha de Entrega Esperada
                  </label>
                  <input
                    type="date"
                    {...register("fechaEntregaEsperada")}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                    Fecha Surtido/Cancelación
                  </label>
                  <input
                    type="date"
                    {...register("fechaSurtidoCancelacion")}
                    className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                  Observaciones
                </label>
                <textarea
                  value={observations}
                  onChange={handleObservationsChange}
                  rows={3}
                  className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                  placeholder="Observaciones opcionales sobre la compra..."
                ></textarea>
              </div>

              <div>
                <div className="flex justify-between items-center gap-2 mb-3">
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle">
                    Productos
                  </label>
                  <button
                    type="button"
                    onClick={handleAddProduct}
                    className="inline-flex items-center px-2 py-1 border border-transparent text-xs font-medium rounded shadow-sm text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-4 w-4 mr-1"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 4v16m8-8H4"
                      />
                    </svg>
                    Agregar Producto
                  </button>
                </div>

                <div className="mb-3 relative">
                  <div className="relative rounded-md shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <svg
                        className="h-5 w-5 text-gray-400"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 20 20"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path
                          fillRule="evenodd"
                          d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z"
                          clipRule="evenodd"
                        />
                      </svg>
                    </div>
                    <input
                      type="text"
                      value={productoSearchTerm}
                      onChange={handleProductSearch}
                      onFocus={() => {
                        setShowProductoResults(true);
                        // Si no hay término de búsqueda, mostrar todos los productos
                        if (!productoSearchTerm.trim()) {
                          // Convertir productos al tipo ItemFiltrado
                          const productosComoItems: ItemFiltrado[] = productos.map(p => ({
                            id_producto: p.id_producto || 0,
                            nombre: p.nombre,
                            costo: p.costo
                          }));
                          setFilteredProductos(productosComoItems);
                        }
                      }}
                      onBlur={() => {
                        // Delay para permitir que se registre el click en un item de la lista
                        setTimeout(() => {
                          setShowProductoResults(false);
                        }, 200);
                      }}
                      className="focus:ring-primary-500 focus:border-primary-500 block w-full pl-10 pr-3 py-2 border border-gray-300 dark:border-dark-border rounded-md leading-5 bg-white dark:bg-dark-input placeholder-gray-500 dark:placeholder-dark-muted text-sm text-gray-900 dark:text-dark-text"
                      placeholder="Buscar producto por nombre o ID..."
                    />
                  </div>

                  {showProductoResults &&
                    filteredProductos.length > 0 && (
                      <div className="absolute z-10 mt-1 w-full bg-white dark:bg-dark-elevated shadow-lg max-h-60 rounded-md py-1 text-base ring-1 ring-black ring-opacity-5 overflow-auto focus:outline-none sm:text-sm">
                        {filteredProductos.map((producto, idx) => (
                          <div
                            key={producto.id_producto}
                            className={`cursor-pointer select-none relative py-2 pl-3 pr-9 ${
                              idx === activeProductIndex
                                ? "bg-primary-100 text-primary-900"
                                : "text-gray-900 dark:text-dark-text"
                            } hover:bg-primary-50 dark:hover:bg-dark-hover`}
                            onClick={() => {
                              const targetIndex = getTargetIndex();
                              handleSelectProductFromSearch(producto, targetIndex);
                            }}
                            onMouseEnter={() => setActiveProductIndex(idx)}
                          >
                            <div className="flex items-center">
                              <span className="font-medium block truncate">
                                {`${producto.id_producto} - ${producto.nombre}`}
                              </span>
                              <span className="text-gray-500 dark:text-dark-muted ml-2">
                                ${formatPrecio(producto.costo)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                </div>

                <div className="border border-gray-200 dark:border-dark-border rounded-md p-3 sm:p-4 overflow-x-auto">
                  <div className="grid grid-cols-12 gap-1 sm:gap-2 mb-3 text-xs sm:text-xs font-medium text-gray-700 dark:text-dark-subtle min-w-max sm:min-w-0">
                    <div className="col-span-5">Nombre del Producto</div>
                    <div className="col-span-2">Cantidad</div>
                    <div className="col-span-4">Precio</div>
                    <div className="col-span-1"></div>
                  </div>

                  <div className="space-y-2 sm:space-y-3">
                    {fields.map((field, index) => {
                      const cantidad = Number(watch(`productos.${index}.cantidad`) || 0);
                      const precioUnitario = Number(watch(`productos.${index}.precio`) || 0);
                      const precioTotal = cantidad * precioUnitario;

                      return (
                        <div
                          key={field.id}
                          className="grid grid-cols-12 gap-2 items-center"
                        >
                          <div className="col-span-5">
                            <input
                              type="text"
                              {...register(`productos.${index}.nombre`)}
                              className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-1 px-2 text-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 bg-gray-100 dark:bg-dark-hover text-gray-900 dark:text-dark-text"
                              readOnly
                              placeholder="Use el buscador arriba para agregar productos"
                            />
                          </div>

                          <div className="col-span-2">
                            <input
                              type="number"
                              min="1"
                              {...register(`productos.${index}.cantidad`)}
                              onChange={(e) => {
                                const newValue = Math.max(
                                  1,
                                  Number(e.target.value) || 1
                                );
                                setValue(`productos.${index}.cantidad`, newValue);
                                setTimeout(recalcularTotal, 0);
                              }}
                              className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-1 px-2 text-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                            />
                          </div>

                          <div className="col-span-4">
                            {esOtrosProveedores ? (
                              /* Campo editable para "Otros proveedores" */
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={precioUnitario || ''}
                                onChange={(e) => {
                                  const newValue = Math.max(0, Number(e.target.value) || 0);
                                  setValue(`productos.${index}.precio`, newValue);
                                  setTimeout(recalcularTotal, 0);
                                }}
                                className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-1 px-2 text-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                                placeholder="0.00"
                              />
                            ) : (
                              /* Campo de solo lectura para otros proveedores */
                              <input
                                type="text"
                                value={`$${precioTotal.toFixed(2)}`}
                                readOnly
                                className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-1 px-2 text-sm bg-gray-100 dark:bg-dark-hover text-gray-700 dark:text-dark-subtle cursor-not-allowed"
                              />
                            )}
                          </div>

                          <div className="col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                if (fields.length > 1) {
                                  remove(index);
                                  setTimeout(recalcularTotal, 0);
                                }
                              }}
                              disabled={fields.length === 1}
                              className={`inline-flex items-center justify-center h-6 w-6 rounded-full text-xs ${
                                fields.length === 1
                                  ? "text-gray-300 cursor-not-allowed"
                                  : "text-red-500 hover:bg-red-100 transition-colors"
                              }`}
                            >
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-4 w-4"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M6 18L18 6M6 6l12 12"
                                />
                              </svg>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {errors.productos && !Array.isArray(errors.productos) && (
                  <p className="mt-1 text-sm text-red-600">
                    {String(errors.productos.message)}
                  </p>
                )}
              </div>

              <div className="border-t border-gray-200 dark:border-dark-border pt-3 sm:pt-4">
                <div className="flex justify-end">
                  <div className="text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle">
                    Total:{" "}
                    <span className="text-sm sm:text-lg font-semibold">
                      ${total.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3 sm:px-6 flex flex-col-reverse sm:flex-row-reverse gap-2 sm:gap-3">
              <button
                type="submit"
                disabled={loading}
                className="w-full sm:w-auto inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-primary-600 text-xs sm:text-sm font-medium text-white hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50"
              >
                {loading
                  ? "Guardando..."
                  : selectedPurchase
                  ? "Guardar Cambios"
                  : "Crear Orden de Compra"}
              </button>
              <button
                type="button"
                onClick={handleClose}
                disabled={loading}
                className="w-full sm:w-auto inline-flex justify-center rounded-md border border-gray-300 dark:border-dark-border shadow-sm px-4 py-2 bg-white dark:bg-dark-input text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      </div>

      {showProviderModal && (
        <div className="fixed z-40 inset-0 overflow-y-auto bg-black/50">
          <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 sm:p-0">
            <div className="inline-block align-middle bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all w-full max-w-xs sm:max-w-sm md:max-w-md max-h-[90vh] overflow-y-auto">
              <div className="bg-white dark:bg-dark-elevated p-4 sm:p-6 space-y-4 sm:space-y-5">
                <h3 className="text-lg sm:text-xl md:text-2xl leading-6 font-medium text-gray-900 dark:text-dark-text">
                  Nuevo Proveedor
                </h3>

                <div className="space-y-3 sm:space-y-4">
                  <div>
                    <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                      Nombre *
                    </label>
                    <input
                      type="text"
                      name="nombre"
                      value={providerForm.nombre}
                      onChange={handleProviderFormChange}
                      className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                    />
                    {providerFormErrors.nombre && (
                      <p className="mt-1 text-sm text-red-600">
                        {String(providerFormErrors.nombre)}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                      Email *
                    </label>
                    <input
                      type="email"
                      name="email"
                      value={providerForm.email}
                      onChange={handleProviderFormChange}
                      className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                    />
                    {providerFormErrors.email && (
                      <p className="mt-1 text-sm text-red-600">
                        {String(providerFormErrors.email)}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                      Teléfono *
                    </label>
                    <input
                      type="tel"
                      name="telefono"
                      value={providerForm.telefono}
                      onChange={handleProviderFormChange}
                      className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                    />
                    {providerFormErrors.telefono && (
                      <p className="mt-1 text-sm text-red-600">
                        {String(providerFormErrors.telefono)}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle mb-1">
                      Dirección
                    </label>
                    <input
                      type="text"
                      name="direccion"
                      value={providerForm.direccion || ""}
                      onChange={handleProviderFormChange}
                      className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3 sm:px-6 flex flex-col-reverse sm:flex-row-reverse gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={handleCreateProvider}
                  disabled={creatingProvider}
                  className="w-full sm:w-auto inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-primary-600 text-xs sm:text-sm font-medium text-white hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                >
                  {creatingProvider ? (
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
                      Guardando...
                    </span>
                  ) : (
                    "Guardar Proveedor"
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowProviderModal(false);
                    setProviderForm({
                      nombre: "",
                      email: "",
                      telefono: "",
                      direccion: "",
                    });
                    setProviderFormErrors({});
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
    </div>
  );
}
