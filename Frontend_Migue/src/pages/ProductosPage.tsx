import React, { useState, useRef } from "react";
import ProductosList from "../components/productos/ProductosList";
import ProductoForm from "../components/productos/ProductoForm";
import InventarioForm from "../components/productos/InventarioForm";
import ImportExcelButton from "../components/productos/ImportExcelButton";
import { Producto } from "../services/productosService";
import { Sucursal } from "../services/sucursalesService";
import { useInventoryPDFGenerator } from "../utils/pdfGenerator.tsx";
import { useInventoryExporter } from "../utils/inventoryExporter.tsx";
import { useAuth } from "../hooks/useAuth";

const ProductosPage: React.FC = () => {
  const { isAdmin, user } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const [showInventarioForm, setShowInventarioForm] = useState(false);
  const [selectedProducto, setSelectedProducto] = useState<
    Producto | undefined
  >();
  const [sucursalParaEditar, setSucursalParaEditar] = useState<
    string | undefined
  >(undefined);
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [message, setMessage] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showSucursalModal, setShowSucursalModal] = useState(false);
  const [selectedSucursalForExport, setSelectedSucursalForExport] = useState<string>("all");

  // Referencias para acceder a los datos del componente ProductosList
  const productosListRef = useRef<any>(null);
  const { generatePDF, isGenerating } = useInventoryPDFGenerator();
  const { exportToExcel, exportToCSV, isExporting } = useInventoryExporter();

  // Función para determinar si el usuario es de matriz
  const isUserMatriz = () => {
    if (!user?.sucursal) return false;
    const sucursalUsuario = sucursales.find(
      (s) => s.id_sucursal === parseInt(user.sucursal)
    );
    if (!sucursalUsuario?.nombre) return false;
    const sucursalNombre = sucursalUsuario.nombre.toLowerCase().trim();
    return sucursalNombre === "matriz";
  };

  const handleEdit = (producto: Producto, sucursalFiltrada?: string) => {
    setSelectedProducto(producto);
    setSucursalParaEditar(sucursalFiltrada);
    setShowForm(true);
  };

  const handleInventario = (producto: Producto, sucursalesData: Sucursal[]) => {
    setSelectedProducto(producto);
    setSucursales(sucursalesData);
    setShowInventarioForm(true);
  };

  const handleSuccess = (text?: string) => {
    setShowForm(false);
    setShowInventarioForm(false);
    setSelectedProducto(undefined);
    setSucursalParaEditar(undefined);

    setRefreshKey((prevKey) => prevKey + 1);

    setMessage({
      type: "success",
      text: text || "Operación realizada exitosamente",
    });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleMessage = (newMessage: {
    type: "success" | "error" | "info";
    text: string;
  }) => {
    setMessage(newMessage);
    if (newMessage.type === "success") {
      setTimeout(() => setMessage(null), 3000);
    }
  };

  const handleCancel = () => {
    setShowForm(false);
    setShowInventarioForm(false);
    setSelectedProducto(undefined);
    setSucursalParaEditar(undefined);
  };

  // Función para obtener datos actuales
  const getCurrentData = () => {
    if (productosListRef.current) {
      return productosListRef.current.getCurrentData();
    }
    return null;
  };

  // Función para validar datos antes de exportar
  const validateDataForExport = () => {
    const data = getCurrentData();
    
    if (!data) {
      setMessage({
        type: "error",
        text: "No se pudieron obtener los datos de productos. Intente nuevamente."
      });
      setTimeout(() => setMessage(null), 3000);
      return null;
    }

    if (!data.productos || data.productos.length === 0) {
      setMessage({
        type: "info",
        text: "No hay productos para exportar. Agregue productos antes de generar el reporte."
      });
      setTimeout(() => setMessage(null), 5000);
      return null;
    }

    return {
      productos: data.productos,
      sucursales: data.sucursales,
      isAdmin: isAdmin || false,
      isUserMatriz: isUserMatriz(),
      userSucursal: user?.sucursal,
      filtros: data.filtros
    };
  };

  // Función para generar PDF (mantener funcionalidad existente)
  const handleGeneratePDF = async () => {
    const exportData = validateDataForExport();
    if (!exportData) return;

    try {
      await generatePDF(exportData);
      setMessage({
        type: "success",
        text: "PDF generado exitosamente"
      });
      setTimeout(() => setMessage(null), 3000);
    } catch (error) {
      console.error('Error generando PDF:', error);
      setMessage({
        type: "error",
        text: "Error al generar el PDF. Por favor, intente nuevamente."
      });
      setTimeout(() => setMessage(null), 3000);
    }
  };

  // Función para abrir modal de selección de sucursal
  const handleOpenExportModal = () => {
    setShowExportMenu(false);

    // Si es admin o matriz, mostrar modal para seleccionar sucursal
    if (isAdmin || isUserMatriz()) {
      // Obtener sucursales del ProductosList antes de abrir el modal
      const currentData = getCurrentData();
      if (currentData && currentData.sucursales) {
        setSucursales(currentData.sucursales);
      }
      setShowSucursalModal(true);
    } else {
      // Si no es admin, exportar directamente
      handleExportExcelDirect();
    }
  };

  // Función para exportar a Excel directamente (sin modal)
  const handleExportExcelDirect = async () => {
    const exportData = validateDataForExport();
    if (!exportData) return;

    const result = await exportToExcel(exportData);

    setMessage({
      type: result.success ? "success" : "error",
      text: result.message
    });
    setTimeout(() => setMessage(null), 3000);
  };

  // Función para exportar a Excel con sucursal seleccionada
  const handleExportExcel = async () => {
    const exportData = validateDataForExport();
    if (!exportData) return;

    setShowSucursalModal(false);

    // Filtrar productos y sus inventarios según la sucursal seleccionada
    let productosFiltrados = exportData.productos;

    if (selectedSucursalForExport !== "all") {
      // Primero, filtrar productos que tengan inventario en la sucursal seleccionada
      productosFiltrados = exportData.productos
        .filter((producto: any) => {
          return producto.inventarios?.some((inv: any) => {
            const sucursalNombre = exportData.sucursales.find(
              (s: Sucursal) => s.id_sucursal === inv.id_sucursal
            )?.nombre;
            return sucursalNombre?.toLowerCase().trim() === selectedSucursalForExport.toLowerCase().trim();
          });
        })
        .map((producto: any) => {
          // Luego, filtrar los inventarios de cada producto para mostrar SOLO el de la sucursal seleccionada
          return {
            ...producto,
            inventarios: producto.inventarios?.filter((inv: any) => {
              const sucursalNombre = exportData.sucursales.find(
                (s: Sucursal) => s.id_sucursal === inv.id_sucursal
              )?.nombre;
              return sucursalNombre?.toLowerCase().trim() === selectedSucursalForExport.toLowerCase().trim();
            })
          };
        });
    }

    const dataToExport = {
      ...exportData,
      productos: productosFiltrados,
      filtros: {
        ...exportData.filtros,
        sucursal: selectedSucursalForExport
      }
    };

    const result = await exportToExcel(dataToExport);

    setMessage({
      type: result.success ? "success" : "error",
      text: result.message
    });
    setTimeout(() => setMessage(null), 3000);

    // Resetear selección
    setSelectedSucursalForExport("all");
  };

  // Función para exportar a CSV
  const handleExportCSV = async () => {
    const exportData = validateDataForExport();
    if (!exportData) return;

    setShowExportMenu(false);
    const result = await exportToCSV(exportData);
    
    setMessage({
      type: result.success ? "success" : "error",
      text: result.message
    });
    setTimeout(() => setMessage(null), 3000);
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-dark-bg">
      <div className="container mx-auto px-2 sm:px-4 lg:px-6 xl:px-8 py-4 sm:py-6 lg:py-8">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-4 sm:mb-6">
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-dark-text">
            Productos
          </h1>
          
          {!showForm && !showInventarioForm && (
            <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
              {/* Botón Importar Excel */}
              <ImportExcelButton onSuccess={handleSuccess} />

              {/* Dropdown para exportar */}
              <div className="relative">
                <button
                  onClick={() => setShowExportMenu(!showExportMenu)}
                  disabled={isExporting || isGenerating}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3 sm:px-4 py-2 border border-gray-300 dark:border-dark-border rounded-md shadow-sm text-xs sm:text-sm font-medium text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                  title="Exportar"
                >
                  {isExporting ? (
                    <>
                      <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-gray-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Exportando...
                    </>
                  ) : (
                    <>
                      <svg className="w-5 h-5 sm:w-4 sm:h-4 sm:mr-2 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      <span className="hidden sm:inline">Exportar</span>
                      <svg className="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </>
                  )}
                </button>

                {/* Menú dropdown */}
                {showExportMenu && (
                  <div className="absolute right-0 mt-2 w-48 rounded-md shadow-lg dark:shadow-black/30 bg-white dark:bg-dark-elevated ring-1 ring-black ring-opacity-5 z-10">
                    <div className="py-1" role="menu">
                      <button
                        onClick={handleOpenExportModal}
                        className="w-full text-left px-4 py-2 text-sm text-gray-700 dark:text-dark-subtle hover:bg-gray-100 dark:hover:bg-dark-hover flex items-center"
                        role="menuitem"
                      >
                        <svg className="w-4 h-4 mr-3 text-green-600" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 011 1v2a1 1 0 01-1 1H4a1 1 0 01-1-1v-2zM3 5a2 2 0 012-2h1.586a1 1 0 01.707.293l2.414 2.414a1 1 0 00.707.293H15a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2V5z" clipRule="evenodd" />
                        </svg>
                        Exportar a Excel
                      </button>
                    </div>
                  </div>
                )}

                {/* Overlay para cerrar el menú */}
                {showExportMenu && (
                  <div
                    className="fixed inset-0 z-5"
                    onClick={() => setShowExportMenu(false)}
                  />
                )}
              </div>

              {/* Botón Nuevo Producto */}
              <button
                onClick={() => {
                  setShowForm(true);
                }}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3 sm:px-4 py-2 border border-transparent rounded-md shadow-sm text-xs sm:text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 transition-colors"
                title="Nuevo producto"
              >
                <svg className="w-5 h-5 sm:w-4 sm:h-4 sm:mr-2 flex-shrink-0 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
                <span className="hidden sm:inline">Nuevo Producto</span>
              </button>
            </div>
          )}
        </div>

        {message && (
          <div
            className={`mb-4 p-3 sm:p-4 rounded-md text-sm sm:text-base ${
              message.type === "success"
                ? "bg-green-50 dark:bg-green-900/20 text-green-800 dark:text-green-300 border border-green-200 dark:border-green-800"
                : message.type === "error"
                ? "bg-red-50 dark:bg-red-900/20 text-red-800 dark:text-red-300 border border-red-200 dark:border-red-800"
                : "bg-yellow-50 dark:bg-yellow-900/20 text-yellow-800 dark:text-yellow-300 border border-yellow-200 dark:border-yellow-800"
            }`}
          >
            {message.text}
          </div>
        )}

        {showForm ? (
          <div className="bg-white dark:bg-dark-elevated shadow-sm sm:shadow dark:shadow-black/30 rounded-lg p-4 sm:p-6">
            <h2 className="text-lg sm:text-xl font-semibold mb-4 dark:text-dark-text">
              {selectedProducto ? "Editar Producto" : "Nuevo Producto"}
            </h2>

            {sucursalParaEditar && (
              <div className="mb-4 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-700 rounded-md">
                <p className="text-sm text-blue-800 dark:text-blue-300">
                  <strong> Sucursal seleccionada:</strong> {sucursalParaEditar}
                  {selectedProducto &&
                    " - Editando inventario específico de esta sucursal"}
                </p>
              </div>
            )}

            <ProductoForm
              producto={selectedProducto}
              sucursalFiltrada={sucursalParaEditar}
              onSuccess={() =>
                handleSuccess(
                  selectedProducto
                    ? `El producto "${selectedProducto.nombre}" ha sido actualizado exitosamente`
                    : "El producto ha sido creado exitosamente"
                )
              }
              onCancel={handleCancel}
            />
          </div>
        ) : showInventarioForm && selectedProducto ? (
          <div className="bg-white dark:bg-dark-elevated shadow-sm sm:shadow dark:shadow-black/30 rounded-lg p-4 sm:p-6">
            <h2 className="text-lg sm:text-xl font-semibold mb-4 dark:text-dark-text">
              Gestionar Inventario
            </h2>
            <InventarioForm
              producto={selectedProducto}
              sucursales={sucursales}
              onSuccess={() =>
                handleSuccess(
                  `El inventario de "${selectedProducto.nombre}" ha sido actualizado exitosamente`
                )
              }
              onCancel={handleCancel}
            />
          </div>
        ) : (
          <div className="bg-white dark:bg-dark-elevated shadow-sm sm:shadow dark:shadow-black/30 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-200 dark:border-dark-border sm:hidden">
              <h3 className="text-sm font-medium text-gray-900 dark:text-dark-text">
                Lista de Productos
              </h3>
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-full">
                <ProductosList
                  key={refreshKey}
                  ref={productosListRef}
                  onEdit={handleEdit}
                  onInventario={handleInventario}
                  onMessage={handleMessage}
                  reloadTrigger={refreshKey}
                />
              </div>
            </div>
          </div>
        )}

        {/* Modal de selección de sucursal para exportar */}
        {showSucursalModal && (
          <div className="fixed inset-0 bg-gray-600 bg-opacity-50 dark:bg-opacity-70 overflow-y-auto h-full w-full z-50 flex items-center justify-center p-4">
            <div className="relative bg-white dark:bg-dark-elevated rounded-lg shadow-xl dark:shadow-black/30 max-w-md w-full mx-auto">
              {/* Header */}
              <div className="flex items-center justify-between p-5 border-b border-gray-200 dark:border-dark-border">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-dark-text">
                  Seleccionar Sucursal para Exportar
                </h3>
                <button
                  onClick={() => {
                    setShowSucursalModal(false);
                    setSelectedSucursalForExport("all");
                  }}
                  className="text-gray-400 dark:text-dark-muted hover:text-gray-500 dark:hover:text-dark-subtle transition-colors"
                >
                  <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Body */}
              <div className="p-6">
                <p className="text-sm text-gray-600 dark:text-dark-subtle mb-4">
                  Seleccione la sucursal de la cual desea exportar los productos. Si selecciona "Todas las sucursales", se exportarán todos los productos con su inventario en cada sucursal.
                </p>

                <label className="block text-sm font-medium text-gray-700 dark:text-dark-subtle mb-2">
                  Sucursal
                </label>
                <select
                  value={selectedSucursalForExport}
                  onChange={(e) => setSelectedSucursalForExport(e.target.value)}
                  className="block w-full border border-gray-300 dark:border-dark-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm bg-white dark:bg-dark-input dark:text-dark-text"
                >
                  <option value="all">Todas las sucursales</option>
                  {sucursales
                    .filter((s) => s.nombre && s.nombre.trim() !== "")
                    .map((sucursal) => (
                      <option key={sucursal.id_sucursal} value={sucursal.nombre}>
                        {sucursal.nombre}
                      </option>
                    ))}
                </select>

                {selectedSucursalForExport !== "all" && (
                  <div className="mt-3 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-700 rounded-md">
                    <p className="text-sm text-blue-800 dark:text-blue-300">
                      <svg className="inline w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                      </svg>
                      Solo se exportarán los productos que tengan inventario en <strong>{selectedSucursalForExport}</strong>
                    </p>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="flex justify-end gap-3 px-6 py-4 bg-gray-50 dark:bg-dark-surface border-t border-gray-200 dark:border-dark-border rounded-b-lg">
                <button
                  onClick={() => {
                    setShowSucursalModal(false);
                    setSelectedSucursalForExport("all");
                  }}
                  className="px-4 py-2 border border-gray-300 dark:border-dark-border rounded-md shadow-sm text-sm font-medium text-gray-700 dark:text-dark-subtle bg-white dark:bg-dark-elevated hover:bg-gray-50 dark:hover:bg-dark-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleExportExcel}
                  disabled={isExporting}
                  className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
                >
                  {isExporting ? (
                    <>
                      <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Exportando...
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      Exportar a Excel
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProductosPage;