import React, { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import { Producto, updateStock } from "../../services/productosService";
import { Sucursal } from "../../services/sucursalesService";
import { useAuth } from "../../hooks/useAuth";

interface InventarioFormProps {
  producto: Producto;
  sucursales: Sucursal[];
  onSuccess: () => void;
  onCancel: () => void;
}

interface FormData {
  stock: number;
  id_sucursal: number;
}

const schema = yup.object().shape({
  stock: yup
    .number()
    .required("El stock es requerido")
    .min(0, "El stock no puede ser negativo"),
  id_sucursal: yup.number().optional(),
});

const InventarioForm: React.FC<InventarioFormProps> = ({
  producto,
  sucursales,
  onSuccess,
  onCancel,
}) => {
  const { isAdmin, user } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isUserMatriz = () => {
    if (!user?.sucursal) return false;
    const sucursalUsuario = sucursales.find(
      (s) => s.id_sucursal === parseInt(user.sucursal)
    );
    if (!sucursalUsuario?.nombre) return false;
    const sucursalNombre = sucursalUsuario.nombre.toLowerCase().trim();
    return sucursalNombre === "matriz";
  };


  const getStockActual = () => {
    if (isAdmin || isUserMatriz()) {
      return producto.stock_total || 0;
    }

    if (user?.sucursal) {
      const userSucursalId = parseInt(user.sucursal);
      const inventarioSucursal = producto.inventarios?.find(
        (inv) => inv.id_sucursal === userSucursalId
      );
      return (
        parseFloat(
          String(inventarioSucursal?.stock || inventarioSucursal?.cantidad || 0)
        ) || 0
      );
    }

    return 0;
  };

  const getDefaultSucursal = (): number => {
    if (!isAdmin && !isUserMatriz() && user?.sucursal) {
      return parseInt(user.sucursal);
    }

    if (producto.inventarios && producto.inventarios.length > 0) {
      return producto.inventarios[producto.inventarios.length - 1].id_sucursal;
    }
    return sucursales.length > 0 ? sucursales[0].id_sucursal : 1;
  };

  const {
    register,
    handleSubmit,
    formState: { errors },
    setValue,
    watch,
  } = useForm<FormData>({
    resolver: yupResolver(schema) as any,
    defaultValues: {
      stock: getStockActual(),
      id_sucursal: getDefaultSucursal(),
    },
  });

  useEffect(() => {
    const defaultSucursal = getDefaultSucursal();
    setValue("id_sucursal", defaultSucursal);
    setValue("stock", getStockActual());
  }, [producto, sucursales, setValue]);

  // Actualizar el stock cuando cambie la sucursal seleccionada
  useEffect(() => {
    const subscription = watch((value, { name }) => {
      if (name === "id_sucursal") {
        const sucursalId = value.id_sucursal;
        if (sucursalId) {
          const inventarioSucursal = producto.inventarios?.find(
            (inv) => inv.id_sucursal === sucursalId
          );
          const stockSucursal = inventarioSucursal
            ? parseFloat(
                String(inventarioSucursal.stock || inventarioSucursal.cantidad || 0)
              ) || 0
            : 0;
          setValue("stock", stockSucursal);
        }
      }
    });
    return () => subscription.unsubscribe();
  }, [watch, setValue, producto]);

  const onSubmit = async (data: FormData) => {
    try {
      setLoading(true);
      setError(null);

      if (!producto.id_producto) {
        throw new Error("ID de producto no válido");
      }

      await updateStock(producto.id_producto, data.stock, data.id_sucursal);
      onSuccess();
    } catch (err: any) {
      const errorMessage = err.message || "Error al actualizar el stock";
      setError(errorMessage);
      console.error("Error updating stock:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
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
              <p className="text-xs sm:text-sm text-red-700 dark:text-red-400">{error}</p>
            </div>
          </div>
        </div>
      )}
      <div>
        <h3 className="text-lg sm:text-xl font-medium text-gray-900 dark:text-dark-text mb-4">
          Actualizar Inventario: {producto.nombre}
        </h3>
        <p className="text-xs sm:text-sm text-gray-500 dark:text-dark-muted mb-4">
          Stock actual: {getStockActual()} | Stock mínimo:{" "}
          {producto.stock_minimo}
          {!isAdmin && !isUserMatriz() && (
            <span className="text-blue-600 ml-2">(Solo tu sucursal)</span>
          )}
        </p>
      </div>
      <div>
        <label className="block text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle">Stock</label>
        <input
          type="number"
          {...register("stock")}
          className="mt-1 block w-full rounded-md border-gray-300 dark:border-dark-border shadow-sm focus:border-primary-500 focus:ring-primary-500 text-xs sm:text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text"
        />
        {errors.stock && (
          <p className="mt-1 text-xs sm:text-sm text-red-500">
            {errors.stock.message as string}
          </p>
        )}
      </div>
      <input type="hidden" {...register("id_sucursal")} value={1} />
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
          {loading ? "Guardando..." : "Actualizar Stock"}
        </button>
      </div>
    </form>
  );
};

export default InventarioForm;
