import React, { useEffect, useState, useCallback } from "react";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import {
  getUnidadesMedida,
  getCategorias,
  createProducto,
  updateProducto,
  Producto,
  UnidadMedida,
  Categoria,
  ProductoCreate,
  createUnidadMedida,
  createCategoria,
} from "../../services/productosService";
import {
  getSucursales,
  Sucursal,
  createSucursal,
} from "../../services/sucursalesService";
import { getClavesSat, ClaveSat } from "../../services/clavesSatService";
import { useAuth } from "../../hooks/useAuth";

interface ProductoFormProps {
  producto?: Producto;
  onSuccess: () => void;
  onCancel: () => void;
  sucursalFiltrada?: string;
}

type FormData = Omit<ProductoCreate, "id_producto"> & {
  stock_inicial: number;
  id_sucursal?: number;
};

interface UnidadFormData {
  unidad: string;
}

interface CategoriaFormData {
  nombre_categoria: string;
}

type SucursalFormData = Omit<Sucursal, "id_sucursal">;

// Schema modificado para permitir stock 0 en modo edición
const createSchema = (isEditing: boolean = false) =>
  yup.object().shape({
    nombre: yup.string().required("El nombre es requerido"),
    descripcion: yup.string().required("La descripción es requerida"),
    cve_prod_sat: yup.string().required("La Cve.Prod.SAT es requerida"),
    precio_venta: yup
      .number()
      .required("El precio de venta es requerido")
      .min(0, "El precio debe ser mayor a 0"),
    costo: yup
      .number()
      .required("El costo es requerido")
      .min(0, "El costo debe ser mayor a 0"),
    id_unidad: yup.number().required("La unidad es requerida"),
    id_categoria: yup.number().required("La categoría es requerida"),
    activo: yup.boolean().default(true),
    stock_minimo: yup
      .number()
      .required("El stock mínimo es requerido")
      .min(0, "El stock mínimo no puede ser negativo"),
    stock_inicial: isEditing
      ? yup
          .number()
          .min(0, "El stock no puede ser negativo")
          .required("El stock es requerido")
      : yup
          .number()
          .min(1, "El stock inicial debe ser mayor a 0")
          .required("El stock inicial es requerido")
          .test(
            "positive-stock",
            "El stock inicial debe ser mayor a 0 para registrar el producto",
            (value) => value > 0
          ),
    id_sucursal: yup.number().optional(),
  });

// Esquemas para los modales
const unidadSchema = yup.object().shape({
  unidad: yup.string().required("El nombre de la unidad es requerido"),
});

const categoriaSchema = yup.object().shape({
  nombre_categoria: yup
    .string()
    .required("El nombre de la categoría es requerido"),
});

const sucursalSchema = yup.object().shape({
  nombre: yup.string().required("El nombre de la sucursal es requerido"),
  direccion: yup.string().required("La dirección es requerida"),
  telefono: yup.string().required("El teléfono es requerido"),
  encargado: yup.string().required("El encargado es requerido"),
  activo: yup.boolean().default(true),
});

const ProductoForm: React.FC<ProductoFormProps> = ({
  producto,
  onSuccess,
  onCancel,
  sucursalFiltrada,
}) => {
  const { isAdmin, user } = useAuth();
  const [unidades, setUnidades] = useState<UnidadMedida[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [clavesSat, setClavesSat] = useState<ClaveSat[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalLoading, setModalLoading] = useState(false);
  const [isUnidadModalOpen, setIsUnidadModalOpen] = useState(false);
  const [isCategoriaModalOpen, setIsCategoriaModalOpen] = useState(false);
  const [isSucursalModalOpen, setIsSucursalModalOpen] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [esOtraClave, setEsOtraClave] = useState(false);

  // ✅ SOLUCIÓN: Memoizar los valores por defecto para evitar re-renders
  const defaultValues = React.useMemo(
    () => ({
      nombre: "",
      descripcion: "",
      cve_prod_sat: "",
      precio_venta: 0,
      costo: 0,
      id_unidad: undefined,
      id_categoria: undefined,
      activo: true,
      stock_minimo: 0,
      stock_inicial: 1,
      id_sucursal: undefined,
    }),
    []
  );

  // Form principal
  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
    watch,
    setValue,
    trigger,
  } = useForm<FormData>({
    resolver: yupResolver(createSchema(!!producto)) as any,
    defaultValues,
    // ✅ CLAVE: Agregar mode para evitar validaciones excesivas
    mode: "onBlur",
  });

  // Forms para modales con tipos correctos
  const {
    register: registerUnidad,
    handleSubmit: handleSubmitUnidad,
    formState: { errors: errorsUnidad },
    reset: resetUnidad,
  } = useForm<UnidadFormData>({
    resolver: yupResolver(unidadSchema) as any,
  });

  const {
    register: registerCategoria,
    handleSubmit: handleSubmitCategoria,
    formState: { errors: errorsCategoria },
    reset: resetCategoria,
  } = useForm<CategoriaFormData>({
    resolver: yupResolver(categoriaSchema) as any,
  });

  const {
    register: registerSucursal,
    handleSubmit: handleSubmitSucursal,
    formState: { errors: errorsSucursal },
    reset: resetSucursal,
  } = useForm<SucursalFormData>({
    resolver: yupResolver(sucursalSchema) as any,
    defaultValues: {
      activo: true,
    },
  });

  const stockInicial = watch("stock_inicial") || 0;

  /*   console.log('🔧 ProductoForm renderizado con props:', {
    producto: producto?.nombre || 'NUEVO',
    sucursalFiltrada,
    tieneProducto: !!producto,
    loading: loading,
    error: error,
    unidadesLength: unidades.length,
    categoriasLength: categorias.length,
    sucursalesLength: sucursales.length
  }); */

  /*   console.log('📊 Valores actuales del formulario:', {
    nombre: watch('nombre'),
    descripcion: watch('descripcion'),
    precio_venta: watch('precio_venta'),
    costo: watch('costo'),
    stock_inicial: watch('stock_inicial'),
    id_sucursal: watch('id_sucursal')
  }); */

  // ✅ OPTIMIZACIÓN: Memoizar la función helper
  const isUserMatriz = useCallback(() => {
    if (!user?.sucursal) return false;
    const sucursalUsuario = sucursales.find(
      (s) => s.id_sucursal === parseInt(user.sucursal)
    );
    if (!sucursalUsuario?.nombre) return false;
    const sucursalNombre = sucursalUsuario.nombre.toLowerCase().trim();
    return sucursalNombre === "matriz";
  }, [user?.sucursal, sucursales]);

  // ✅ OPTIMIZACIÓN: Memoizar fetchData
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [unidadesData, categoriasData, sucursalesData, clavesSatData] = await Promise.all([
        getUnidadesMedida(),
        getCategorias(),
        getSucursales(),
        getClavesSat(),
      ]);

      setUnidades(unidadesData);
      setCategorias(categoriasData);
      setSucursales(sucursalesData);
      setClavesSat(clavesSatData);
    } catch (err) {
      console.error("Error al obtener datos:", err);
      setError(
        "No se pudo conectar con el servidor. Por favor, verifica que el servidor backend esté corriendo."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  // ✅ SOLUCIÓN PRINCIPAL: Usar un useEffect más estable para cargar datos del producto
  useEffect(() => {
    if (
      producto &&
      sucursales.length > 0 &&
      unidades.length > 0 &&
      categorias.length > 0
    ) {
      /*       console.log('Cargando datos del producto para edición:', producto);
       */
      // ✅ USAR reset() EN LUGAR DE setValue() INDIVIDUALES
      const formData: Partial<FormData> = {
        nombre: producto.nombre || "",
        descripcion: producto.descripcion || "",
        cve_prod_sat: producto.cve_prod_sat || "",
        precio_venta: producto.precio_venta || 0,
        costo: producto.costo || 0,
        id_unidad: producto.id_unidad || undefined,
        id_categoria: producto.id_categoria || undefined,
        activo: producto.activo !== undefined ? producto.activo : true,
        stock_minimo: producto.stock_minimo || 0,
        stock_inicial: 1, // Default temporal
        id_sucursal: undefined, // Default temporal
      };

      // Lógica para establecer sucursal e inventario inicial en edición
      let sucursalParaEditar: number | undefined;
      let stockInicialParaEditar = 1;

      if (sucursalFiltrada && sucursalFiltrada !== "all") {
        const sucursalEncontrada = sucursales.find(
          (s) =>
            s.nombre.toLowerCase().trim() ===
            sucursalFiltrada.toLowerCase().trim()
        );

        if (sucursalEncontrada && producto.inventarios) {
          const inventarioFiltrado = producto.inventarios.find(
            (inv) => inv.id_sucursal === sucursalEncontrada.id_sucursal
          );

          if (inventarioFiltrado) {
            sucursalParaEditar = sucursalEncontrada.id_sucursal;
            const stockReal = parseFloat(
              String(
                inventarioFiltrado.stock || inventarioFiltrado.cantidad || 0
              )
            );
            stockInicialParaEditar = stockReal >= 0 ? stockReal : 1;
          } else {
            sucursalParaEditar = sucursalEncontrada.id_sucursal;
            stockInicialParaEditar = 1;
          }
        }
      }

      if (
        !sucursalParaEditar &&
        producto.inventarios &&
        producto.inventarios.length > 0
      ) {
        if (!isAdmin && !isUserMatriz() && user?.sucursal) {
          const userSucursalId = parseInt(user.sucursal);
          const inventarioUsuario = producto.inventarios.find(
            (inv) => inv.id_sucursal === userSucursalId
          );

          if (inventarioUsuario) {
            sucursalParaEditar = userSucursalId;
            const stockReal = parseFloat(
              String(inventarioUsuario.stock || inventarioUsuario.cantidad || 0)
            );
            stockInicialParaEditar = stockReal >= 0 ? stockReal : 1;
          }
        } else {
          const primerInventario = producto.inventarios[0];
          sucursalParaEditar = primerInventario.id_sucursal;
          const stockReal = parseFloat(
            String(primerInventario.stock || primerInventario.cantidad || 0)
          );
          stockInicialParaEditar = stockReal >= 0 ? stockReal : 1;
        }
      }

      // Establecer los valores finales
      formData.id_sucursal = sucursalParaEditar;
      formData.stock_inicial = stockInicialParaEditar;

      // ✅ USAR reset() UNA SOLA VEZ EN LUGAR DE setValue() MÚLTIPLES
      reset(formData as FormData);

      /*       console.log('✅ Datos cargados en el formulario:', formData);
       */
    }
  }, [
    producto,
    sucursales,
    unidades,
    categorias,
    reset,
    sucursalFiltrada,
    isAdmin,
    isUserMatriz,
    user,
  ]);

  // ✅ OPTIMIZACIÓN: useEffect para establecer sucursal automáticamente (solo productos NUEVOS)
  useEffect(() => {
    if (producto || sucursales.length === 0) return;

    if (sucursalFiltrada && sucursalFiltrada !== "all") {
      const sucursalEncontrada = sucursales.find(
        (s) =>
          s.nombre.toLowerCase().trim() ===
          sucursalFiltrada.toLowerCase().trim()
      );

      if (sucursalEncontrada) {
        setValue("id_sucursal", sucursalEncontrada.id_sucursal);
        /*         console.log('Sucursal establecida desde filtro (producto nuevo):', sucursalEncontrada.nombre);
         */ return;
      }
    }

    if (!isAdmin && !isUserMatriz() && user?.sucursal) {
      const userSucursalId = parseInt(user.sucursal);
      const sucursalExiste = sucursales.find(
        (s) => s.id_sucursal === userSucursalId
      );

      if (sucursalExiste) {
        setValue("id_sucursal", userSucursalId);
        /*         console.log('Sucursal establecida desde perfil de usuario (producto nuevo):', userSucursalId);
         */
      }
    }
  }, [
    sucursales,
    user,
    isAdmin,
    producto,
    setValue,
    sucursalFiltrada,
    isUserMatriz,
  ]);

  // ✅ OPTIMIZACIÓN: Validar cuando cambia el stock inicial
  useEffect(() => {
    if (stockInicial > 0) {
      trigger("id_sucursal");
    }
  }, [stockInicial, trigger]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const onSubmit = async (data: FormData) => {
    try {
      if (!producto && data.stock_inicial <= 0) {
        setError(
          "El stock inicial debe ser mayor a 0 para registrar el producto"
        );
        return;
      }

      if (!data.id_sucursal) {
        data.id_sucursal = 1;
      }

      setLoading(true);
      setError(null);

      if (producto?.id_producto) {
        await updateProducto(producto.id_producto, data);
      } else {
        await createProducto(data);
      }

      reset();
      onSuccess();
    } catch (err: any) {
      const errorMessage =
        err.response?.data?.message || "Error al guardar el producto";
      setError(errorMessage);
      console.error("Error saving producto:", err);
    } finally {
      setLoading(false);
    }
  };

  // Handlers para crear nuevos elementos
  const onSubmitUnidad = async (data: UnidadFormData) => {
    try {
      setModalLoading(true);
      setModalError(null);

      const nuevaUnidad = await createUnidadMedida(data);

      setUnidades([...unidades, nuevaUnidad]);
      setValue("id_unidad", nuevaUnidad.id_unidad);

      setIsUnidadModalOpen(false);
      resetUnidad();
    } catch (err: any) {
      console.error("Error completo al crear unidad:", err);
      const errorMessage =
        err.response?.data?.message || "Error al crear la unidad de medida";
      setModalError(errorMessage);
    } finally {
      setModalLoading(false);
    }
  };

  const onSubmitCategoria = async (data: CategoriaFormData) => {
    try {
      setModalLoading(true);
      setModalError(null);

      const nuevaCategoria = await createCategoria(data);

      setCategorias([...categorias, nuevaCategoria]);
      setValue("id_categoria", nuevaCategoria.id_categoria);

      setIsCategoriaModalOpen(false);
      resetCategoria();
    } catch (err: any) {
      const errorMessage =
        err.response?.data?.message || "Error al crear la categoría";
      setModalError(errorMessage);
    } finally {
      setModalLoading(false);
    }
  };

  const onSubmitSucursal = async (data: SucursalFormData) => {
    try {
      setModalLoading(true);
      setModalError(null);

      const nuevaSucursal = await createSucursal(data);

      setSucursales([...sucursales, nuevaSucursal]);
      setValue("id_sucursal", nuevaSucursal.id_sucursal);

      setIsSucursalModalOpen(false);
      resetSucursal();
    } catch (err: any) {
      console.error("Error completo al crear sucursal:", err);
      const errorMessage =
        err.response?.data?.message || "Error al crear la sucursal";
      setModalError(errorMessage);
    } finally {
      setModalLoading(false);
    }
  };


  if (loading && !error) {
    return (
      <div className="flex justify-center items-center h-48">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500"></div>
      </div>
    );
  }

  return (
    <div>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3 sm:space-y-4">
        {error && (
          <div className="bg-red-50 dark:bg-red-900/20 border-l-4 border-red-400 dark:border-red-700 p-4 sm:p-6 mb-4">
            <div className="flex">
              <div className="flex-shrink-0">
                <svg
                  className="h-5 w-5 text-red-400 dark:text-red-500"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    fillRule="evenodd"
                    d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                    clipRule="evenodd"
                  />
                </svg>
              </div>
              <div className="ml-3">
                <p className="text-sm text-red-700 dark:text-red-400">{error}</p>
              </div>
            </div>
          </div>
        )}

        {sucursalFiltrada && sucursalFiltrada !== "all" && (
          <div className="bg-blue-50 dark:bg-blue-900/20 border-l-4 border-blue-400 dark:border-blue-700 p-4 sm:p-6 mb-4">
            <div className="flex">
              <div className="flex-shrink-0">
                <svg
                  className="h-5 w-5 text-blue-400"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    fillRule="evenodd"
                    d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
                    clipRule="evenodd"
                  />
                </svg>
              </div>
              <div className="ml-3">
                <p className="text-sm text-blue-700 dark:text-blue-300">
                  {producto
                    ? `Editando inventario de la sucursal: ${sucursalFiltrada}`
                    : `Creando producto para la sucursal: ${sucursalFiltrada}`}
                </p>
              </div>
            </div>
          </div>
        )}

        {producto && (
          <div className="bg-amber-50 border-l-4 border-amber-400 p-4 sm:p-6 mb-4">
            <div className="flex">
              <div className="flex-shrink-0">
                <svg
                  className="h-5 w-5 text-amber-400"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    fillRule="evenodd"
                    d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                    clipRule="evenodd"
                  />
                </svg>
              </div>
              <div className="ml-3">
                <p className="text-sm text-amber-700">
                  <strong>Modo edición:</strong> Los valores mostrados
                  corresponden al inventario actual del producto "
                  {producto.nombre}".
                  {sucursalFiltrada
                    ? ` Editando específicamente la sucursal ${sucursalFiltrada}.`
                    : ""}
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          <div>
            <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle">
              Nombre
            </label>
            <input
              type="text"
              {...register("nombre")}
              className="mt-1 block w-full rounded-md border-gray-300 dark:border-dark-border shadow-sm focus:border-primary-500 focus:ring-primary-500 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
            />
            {errors.nombre && (
              <p className="mt-1 text-sm text-red-500">
                {errors.nombre.message}
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle">
              Precio de Venta
            </label>
            <input
              type="number"
              step="0.01"
              {...register("precio_venta")}
              className="mt-1 block w-full rounded-md border-gray-300 dark:border-dark-border shadow-sm focus:border-primary-500 focus:ring-primary-500 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
            />
            {errors.precio_venta && (
              <p className="mt-1 text-sm text-red-500">
                {errors.precio_venta.message}
              </p>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle">
            Descripción
          </label>
          <textarea
            {...register("descripcion")}
            className="mt-1 block w-full rounded-md border-gray-300 dark:border-dark-border shadow-sm focus:border-primary-500 focus:ring-primary-500 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
          />
          {errors.descripcion && (
            <p className="mt-1 text-sm text-red-500">
              {errors.descripcion.message}
            </p>
          )}
        </div>

        {/* Selector de Clave SAT - solo visible cuando NO es "Otro" */}
        {!esOtraClave && (
          <div>
            <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle">
              Cve.Prod.SAT <span className="text-red-500">*</span>
            </label>
            <select
              value={watch("cve_prod_sat") || ""}
              onChange={(e) => {
                const valor = e.target.value;
                if (valor === "OTRO") {
                  setEsOtraClave(true);
                  setValue("cve_prod_sat", "", { shouldValidate: false });
                } else {
                  setValue("cve_prod_sat", valor, { shouldValidate: true });
                }
              }}
              className="mt-1 block w-full rounded-md border-gray-300 dark:border-dark-border shadow-sm focus:border-primary-500 focus:ring-primary-500 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
            >
              <option value="">Seleccione una clave SAT</option>
              {clavesSat.map((clave) => (
                <option key={clave.id_clave_sat} value={clave.clave}>
                  {clave.clave} - {clave.descripcion}
                </option>
              ))}
              <option value="OTRO">Otro (ingresar manualmente)</option>
            </select>
            {errors.cve_prod_sat && (
              <p className="mt-1 text-sm text-red-500">
                {errors.cve_prod_sat.message}
              </p>
            )}
            <p className="mt-1 text-xs text-gray-500 dark:text-dark-muted">
              Seleccione la clave del producto del catálogo del SAT
            </p>
          </div>
        )}

        {/* Campo de entrada manual cuando se selecciona "Otro" */}
        {esOtraClave && (
          <div>
            <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle">
              Ingrese Clave SAT <span className="text-red-500">*</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                {...register("cve_prod_sat")}
                placeholder="Solo números (ej: 26111707)"
                pattern="[0-9]*"
                className="mt-1 block w-full rounded-md border-gray-300 dark:border-dark-border shadow-sm focus:border-primary-500 focus:ring-primary-500 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                onInput={(e) => {
                  // Filtrar solo números
                  const input = e.target as HTMLInputElement;
                  input.value = input.value.replace(/[^0-9]/g, '');
                }}
              />
              <button
                type="button"
                onClick={() => {
                  setEsOtraClave(false);
                  setValue("cve_prod_sat", "", { shouldValidate: false });
                }}
                className="mt-1 px-3 py-2 text-sm text-gray-600 dark:text-dark-subtle hover:text-gray-800 dark:hover:text-dark-text border border-gray-300 dark:border-dark-border rounded-md hover:bg-gray-50 dark:hover:bg-dark-hover"
                title="Volver al selector"
              >
                Cancelar
              </button>
            </div>
            {errors.cve_prod_sat && (
              <p className="mt-1 text-sm text-red-500">
                {errors.cve_prod_sat.message}
              </p>
            )}
            <p className="mt-1 text-xs text-gray-500 dark:text-dark-muted">
              Solo se permiten números. Click en "Cancelar" para volver al selector.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          <div>
            <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle">
              Costo
            </label>
            <input
              type="number"
              step="0.01"
              {...register("costo")}
              className="mt-1 block w-full rounded-md border-gray-300 dark:border-dark-border shadow-sm focus:border-primary-500 focus:ring-primary-500 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
            />
            {errors.costo && (
              <p className="mt-1 text-sm text-red-500">
                {errors.costo.message}
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle">
              Inventario Mínimo
            </label>
            <input
              type="number"
              {...register("stock_minimo")}
              className="mt-1 block w-full rounded-md border-gray-300 dark:border-dark-border shadow-sm focus:border-primary-500 focus:ring-primary-500 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
            />
            {errors.stock_minimo && (
              <p className="mt-1 text-sm text-red-500">
                {errors.stock_minimo.message}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          <div>
            <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle">
              {producto ? "Stock Actual" : "Inventario Inicial"}{" "}
              <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              min={producto ? "0" : "1"}
              {...register("stock_inicial")}
              className={`mt-1 block w-full rounded-md shadow-sm focus:border-primary-500 focus:ring-primary-500 bg-white dark:bg-dark-input dark:text-dark-text ${
                errors.stock_inicial ? "border-red-300 dark:border-red-700" : "border-gray-300 dark:border-dark-border"
              }`}
            />
            {errors.stock_inicial && (
              <p className="mt-1 text-sm text-red-500">
                {errors.stock_inicial.message}
              </p>
            )}
            <p className="mt-1 text-xs text-gray-500 dark:text-dark-muted">
              {producto
                ? "Stock actual en la sucursal seleccionada. Puede ser 0 o mayor."
                : "El inventario inicial debe ser mayor a 0 para registrar el producto."}
            </p>
          </div>
          <input type="hidden" {...register("id_sucursal")} value={1} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          <div>
            <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle">
              Unidad de Medida
            </label>
            <div className="flex flex-col sm:flex-row gap-2 sm:gap-2">
              <select
                {...register("id_unidad")}
                className="mt-1 block w-full rounded-md border-gray-300 dark:border-dark-border shadow-sm focus:border-primary-500 focus:ring-primary-500 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
              >
                <option value="">Seleccione una unidad</option>
                {unidades.map((unidad) => (
                  <option key={unidad.id_unidad} value={unidad.id_unidad}>
                    {unidad.unidad}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setIsUnidadModalOpen(true)}
                className="mt-1 inline-flex items-center px-2.5 py-1.5 border border-transparent text-xs font-medium rounded text-primary-700 bg-primary-100 hover:bg-primary-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
              >
                <svg
                  className="h-4 w-4 mr-1"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                  />
                </svg>
                Nueva
              </button>
            </div>
            {errors.id_unidad && (
              <p className="mt-1 text-sm text-red-500">
                {errors.id_unidad.message}
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle">
              Categoría
            </label>
            <div className="flex flex-col sm:flex-row gap-2 sm:gap-2">
              <select
                {...register("id_categoria")}
                className="mt-1 block w-full rounded-md border-gray-300 dark:border-dark-border shadow-sm focus:border-primary-500 focus:ring-primary-500 bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
              >
                <option value="">Seleccione una categoría</option>
                {categorias
                  .map((categoria) => (
                    <option
                      key={categoria.id_categoria}
                      value={categoria.id_categoria}
                    >
                      {categoria.nombre}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                onClick={() => setIsCategoriaModalOpen(true)}
                className="mt-1 inline-flex items-center px-2.5 py-1.5 border border-transparent text-xs font-medium rounded text-primary-700 bg-primary-100 hover:bg-primary-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
              >
                <svg
                  className="h-4 w-4 mr-1"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                  />
                </svg>
                Nueva
              </button>
            </div>
            {errors.id_categoria && (
              <p className="mt-1 text-sm text-red-500">
                {errors.id_categoria.message}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center">
          <input
            type="checkbox"
            {...register("activo")}
            className="h-4 w-4 rounded border-gray-300 dark:border-dark-border text-primary-600 focus:ring-primary-500"
          />
          <label className="ml-2 block text-sm text-gray-900 dark:text-dark-text">Activo</label>
        </div>

        <div className="flex flex-col sm:flex-row justify-end gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="w-full sm:w-auto px-4 py-2 border border-gray-300 dark:border-dark-border rounded-md shadow-sm text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-input hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={loading}
            className="w-full sm:w-auto px-4 py-2 border border-transparent rounded-md shadow-sm text-xs sm:text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50"
          >
            {loading ? "Guardando..." : producto ? "Actualizar" : "Crear"}
          </button>
        </div>
      </form>

      {/* Modal para crear Unidad de Medida  */}
      {isUnidadModalOpen && (
        <div className="fixed z-40 inset-0 overflow-y-auto">
          <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div
              className="fixed inset-0 transition-opacity"
              aria-hidden="true"
            >
              <div className="absolute inset-0 bg-gray-500 dark:bg-black opacity-75 dark:opacity-60"></div>
            </div>
            <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
              <div className="bg-white dark:bg-dark-elevated p-4 sm:p-6">
                <div className="sm:flex sm:items-start">
                  <div className="mt-3 text-center sm:mt-0 sm:ml-4 sm:text-left w-full">
                    <h3 className="text-lg sm:text-xl leading-6 font-medium text-gray-900 dark:text-dark-text">
                      Nueva Unidad de Medida
                    </h3>

                    {modalError && (
                      <div className="mt-2 bg-red-50 dark:bg-red-900/20 border-l-4 border-red-400 dark:border-red-700 p-4">
                        <p className="text-xs sm:text-sm text-red-700 dark:text-red-400">{modalError}</p>
                      </div>
                    )}

                    <div className="mt-2">
                      <form
                        id="unidadForm"
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleSubmitUnidad(onSubmitUnidad)(e);
                        }}
                      >
                        <div className="space-y-3 sm:space-y-4">
                          <div>
                            <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle">
                              Nombre
                            </label>
                            <input
                              type="text"
                              {...registerUnidad("unidad")}
                              className="mt-1 block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-xs sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                            />
                            {errorsUnidad.unidad && (
                              <p className="mt-1 text-xs sm:text-sm text-red-500">
                                {errorsUnidad.unidad.message as string}
                              </p>
                            )}
                          </div>
                        </div>
                      </form>
                    </div>
                  </div>
                </div>
              </div>
              <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3 sm:px-6 flex flex-col-reverse sm:flex-row gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={() => setIsUnidadModalOpen(false)}
                  className="w-full sm:w-auto inline-flex justify-center rounded-md border border-gray-300 dark:border-dark-border shadow-sm px-4 py-2 bg-white dark:bg-dark-input text-base sm:text-sm font-medium text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  form="unidadForm"
                  disabled={modalLoading}
                  className="w-full sm:w-auto inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-primary-600 text-base sm:text-sm font-medium text-white hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50"
                >
                  {modalLoading ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal para crear Categoría */}
      {isCategoriaModalOpen && (
        <div className="fixed z-40 inset-0 overflow-y-auto">
          <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div
              className="fixed inset-0 transition-opacity"
              aria-hidden="true"
            >
              <div className="absolute inset-0 bg-gray-500 dark:bg-black opacity-75 dark:opacity-60"></div>
            </div>
            <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
              <div className="bg-white dark:bg-dark-elevated p-4 sm:p-6">
                <div className="sm:flex sm:items-start">
                  <div className="mt-3 text-center sm:mt-0 sm:ml-4 sm:text-left w-full">
                    <h3 className="text-lg sm:text-xl leading-6 font-medium text-gray-900 dark:text-dark-text">
                      Nueva Categoría
                    </h3>

                    {modalError && (
                      <div className="mt-2 bg-red-50 dark:bg-red-900/20 border-l-4 border-red-400 dark:border-red-700 p-4">
                        <p className="text-xs sm:text-sm text-red-700 dark:text-red-400">{modalError}</p>
                      </div>
                    )}

                    <div className="mt-2">
                      <form
                        id="categoriaForm"
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleSubmitCategoria(onSubmitCategoria)(e);
                        }}
                      >
                        <div className="space-y-3 sm:space-y-4">
                          <div>
                            <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle">
                              Nombre
                            </label>
                            <input
                              type="text"
                              {...registerCategoria("nombre_categoria")}
                              className="mt-1 block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-xs sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                            />
                            {errorsCategoria.nombre_categoria && (
                              <p className="mt-1 text-xs sm:text-sm text-red-500">
                                {
                                  errorsCategoria.nombre_categoria
                                    .message as string
                                }
                              </p>
                            )}
                          </div>
                        </div>
                      </form>
                    </div>
                  </div>
                </div>
              </div>
              <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3 sm:px-6 flex flex-col-reverse sm:flex-row gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={() => setIsCategoriaModalOpen(false)}
                  className="w-full sm:w-auto inline-flex justify-center rounded-md border border-gray-300 dark:border-dark-border shadow-sm px-4 py-2 bg-white dark:bg-dark-input text-base sm:text-sm font-medium text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  form="categoriaForm"
                  disabled={modalLoading}
                  className="w-full sm:w-auto inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-primary-600 text-base sm:text-sm font-medium text-white hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50"
                >
                  {modalLoading ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal para crear Sucursal - oculto (una sola sucursal) */}
      {false && isSucursalModalOpen && (
        <div className="fixed z-40 inset-0 overflow-y-auto">
          <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div
              className="fixed inset-0 transition-opacity"
              aria-hidden="true"
            >
              <div className="absolute inset-0 bg-gray-500 dark:bg-black opacity-75 dark:opacity-60"></div>
            </div>
            <div className="inline-block align-bottom bg-white dark:bg-dark-elevated rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
              <div className="bg-white dark:bg-dark-elevated p-4 sm:p-6">
                <div className="sm:flex sm:items-start">
                  <div className="mt-3 text-center sm:mt-0 sm:ml-4 sm:text-left w-full">
                    <h3 className="text-lg sm:text-xl leading-6 font-medium text-gray-900 dark:text-dark-text">
                      Nueva Sucursal
                    </h3>

                    {modalError && (
                      <div className="mt-2 bg-red-50 dark:bg-red-900/20 border-l-4 border-red-400 dark:border-red-700 p-4">
                        <p className="text-xs sm:text-sm text-red-700 dark:text-red-400">{modalError}</p>
                      </div>
                    )}

                    <div className="mt-2">
                      <form
                        id="sucursalForm"
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleSubmitSucursal(onSubmitSucursal)(e);
                        }}
                      >
                        <div className="space-y-3 sm:space-y-4">
                          <div>
                            <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle">
                              Nombre
                            </label>
                            <input
                              type="text"
                              {...registerSucursal("nombre")}
                              className="mt-1 block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-xs sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                            />
                            {errorsSucursal.nombre && (
                              <p className="mt-1 text-xs sm:text-sm text-red-500">
                                {errorsSucursal.nombre.message as string}
                              </p>
                            )}
                          </div>
                          <div>
                            <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle">
                              Dirección
                            </label>
                            <input
                              type="text"
                              {...registerSucursal("direccion")}
                              className="mt-1 block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-xs sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                            />
                            {errorsSucursal.direccion && (
                              <p className="mt-1 text-xs sm:text-sm text-red-500">
                                {errorsSucursal.direccion.message as string}
                              </p>
                            )}
                          </div>
                          <div>
                            <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle">
                              Teléfono
                            </label>
                            <input
                              type="text"
                              {...registerSucursal("telefono")}
                              className="mt-1 block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-xs sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                            />
                            {errorsSucursal.telefono && (
                              <p className="mt-1 text-xs sm:text-sm text-red-500">
                                {errorsSucursal.telefono.message as string}
                              </p>
                            )}
                          </div>
                          <div>
                            <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle">
                              Encargado
                            </label>
                            <input
                              type="text"
                              {...registerSucursal("encargado")}
                              className="mt-1 block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 text-xs sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
                            />
                            {errorsSucursal.encargado && (
                              <p className="mt-1 text-xs sm:text-sm text-red-500">
                                {errorsSucursal.encargado.message as string}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center">
                            <input
                              type="checkbox"
                              {...registerSucursal("activo")}
                              className="h-4 w-4 rounded border-gray-300 dark:border-dark-border text-primary-600 focus:ring-primary-500"
                            />
                            <label className="ml-2 block text-sm text-gray-900 dark:text-dark-text">
                              Activo
                            </label>
                          </div>
                        </div>
                      </form>
                    </div>
                  </div>
                </div>
              </div>
              <div className="bg-gray-50 dark:bg-dark-surface px-4 py-3 sm:px-6 flex flex-col-reverse sm:flex-row gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={() => setIsSucursalModalOpen(false)}
                  className="w-full sm:w-auto inline-flex justify-center rounded-md border border-gray-300 dark:border-dark-border shadow-sm px-4 py-2 bg-white dark:bg-dark-input text-base sm:text-sm font-medium text-gray-700 dark:text-dark-subtle hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  form="sucursalForm"
                  disabled={modalLoading}
                  className="w-full sm:w-auto inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-primary-600 text-base sm:text-sm font-medium text-white hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50"
                >
                  {modalLoading ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProductoForm;
