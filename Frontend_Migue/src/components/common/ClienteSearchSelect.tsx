import React, { useState, useEffect, useRef } from 'react';
import { MagnifyingGlassIcon, XMarkIcon, UserPlusIcon } from '@heroicons/react/24/outline';

interface Cliente {
  id_cliente: number;
  nombre: string;
  apellidos: string;
  email: string;
  rfc: string;
  telefono?: string;
  activo: boolean;
}

interface ClienteSearchSelectProps {
  clientes: Cliente[];
  value: string;
  onChange: (clienteFormatted: string) => void;
  onCreateNew: () => void;
  error?: string;
  disabled?: boolean;
  formatClientName: (cliente: Cliente) => string;
}

export const ClienteSearchSelect: React.FC<ClienteSearchSelectProps> = ({
  clientes,
  value,
  onChange,
  onCreateNew,
  error,
  disabled = false,
  formatClientName
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filteredClientes, setFilteredClientes] = useState<Cliente[]>(clientes);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Filtrar clientes basado en el término de búsqueda
  useEffect(() => {
    let filtered: Cliente[];

    if (!searchTerm.trim()) {
      filtered = [...clientes]; // Crear copia
    } else {
      const term = searchTerm.toLowerCase().trim();
      filtered = clientes.filter(cliente => {
        const nombreCompleto = `${cliente.nombre} ${cliente.apellidos}`.toLowerCase();
        const rfc = cliente.rfc?.toLowerCase() || '';
        const email = cliente.email?.toLowerCase() || '';
        const telefono = cliente.telefono || '';

        return (
          nombreCompleto.includes(term) ||
          rfc.includes(term) ||
          email.includes(term) ||
          telefono.includes(term)
        );
      });
    }

    // Ordenar para que "Público General (México)" aparezca primero
    const sorted = filtered.sort((a, b) => {
      const nombreA = `${a.nombre} ${a.apellidos}`.toLowerCase();
      const nombreB = `${b.nombre} ${b.apellidos}`.toLowerCase();

      const esPublicoA = nombreA.includes('público general') ||
                         nombreA.includes('publico general') ||
                         (a.nombre?.toLowerCase().includes('público') && a.apellidos?.toLowerCase().includes('general')) ||
                         (a.nombre?.toLowerCase().includes('publico') && a.apellidos?.toLowerCase().includes('general'));

      const esPublicoB = nombreB.includes('público general') ||
                         nombreB.includes('publico general') ||
                         (b.nombre?.toLowerCase().includes('público') && b.apellidos?.toLowerCase().includes('general')) ||
                         (b.nombre?.toLowerCase().includes('publico') && b.apellidos?.toLowerCase().includes('general'));

      if (esPublicoA && !esPublicoB) return -1;
      if (!esPublicoA && esPublicoB) return 1;

      return nombreA.localeCompare(nombreB);
    });

    setFilteredClientes(sorted);
    setHighlightedIndex(0);
  }, [searchTerm, clientes]);

  // Seleccionar automáticamente "Público General (México)" si no hay cliente seleccionado
  useEffect(() => {
    if (!value && clientes.length > 0) {
      const clientePublico = clientes.find(c => {
        const nombreCompleto = `${c.nombre} ${c.apellidos}`.toLowerCase();
        return nombreCompleto.includes('público general') ||
               (c.nombre?.toLowerCase() === 'público' && c.apellidos?.toLowerCase().includes('general'));
      });

      if (clientePublico) {
        onChange(formatClientName(clientePublico));
      }
    }
  }, [value, clientes, onChange, formatClientName]);

  // Cerrar dropdown cuando se hace clic fuera
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Manejar teclas de navegación
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'Enter' || e.key === 'ArrowDown') {
        e.preventDefault();
        setIsOpen(true);
        setHighlightedIndex(0);
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightedIndex(prev =>
          prev < filteredClientes.length - 1 ? prev + 1 : prev
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlightedIndex(prev => (prev > 0 ? prev - 1 : 0));
        break;
      case 'Enter':
        e.preventDefault();
        if (highlightedIndex >= 0 && filteredClientes[highlightedIndex]) {
          handleSelectCliente(filteredClientes[highlightedIndex]);
        }
        break;
      case 'Escape':
        e.preventDefault();
        setIsOpen(false);
        break;
    }
  };

  // Seleccionar un cliente
  const handleSelectCliente = (cliente: Cliente) => {
    onChange(formatClientName(cliente));
    setIsOpen(false);
    setSearchTerm('');
  };

  // Obtener el nombre del cliente seleccionado
  const getSelectedClienteName = () => {
    if (!value) return 'Seleccionar cliente...';
    return value;
  };

  // Limpiar selección
  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
    setSearchTerm('');
    setIsOpen(false);
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Input de búsqueda / Selector */}
      <div className="relative">
        <button
          type="button"
          onClick={() => !disabled && setIsOpen(!isOpen)}
          disabled={disabled}
          className={`
            w-full flex items-center justify-between
            border border-gray-300 dark:border-dark-border rounded-md shadow-sm
            py-2 px-3 bg-white dark:bg-dark-input
            focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500
            ${disabled ? 'bg-gray-100 dark:bg-dark-surface cursor-not-allowed' : 'hover:bg-gray-50 dark:hover:bg-dark-hover cursor-pointer'}
            ${error ? 'border-red-300 dark:border-red-500' : ''}
          `}
        >
          <span className={`truncate ${!value ? 'text-gray-400 dark:text-dark-muted' : 'text-gray-900 dark:text-dark-text'}`}>
            {getSelectedClienteName()}
          </span>
          <div className="flex items-center space-x-1">
            {value && !disabled && (
              <button
                type="button"
                onClick={handleClear}
                className="p-1 hover:bg-gray-200 dark:hover:bg-dark-hover rounded"
                title="Limpiar selección"
              >
                <XMarkIcon className="h-4 w-4 text-gray-400 dark:text-dark-muted" />
              </button>
            )}
            <MagnifyingGlassIcon className="h-5 w-5 text-gray-400 dark:text-dark-muted" />
          </div>
        </button>
      </div>

      {/* Dropdown con búsqueda */}
      {isOpen && !disabled && (
        <div className="absolute z-50 mt-1 w-full bg-white dark:bg-dark-elevated rounded-md shadow-lg border border-gray-200 dark:border-dark-border max-h-96 flex flex-col">
          {/* Barra de búsqueda */}
          <div className="p-2 border-b border-gray-200 dark:border-dark-border sticky top-0 bg-white dark:bg-dark-elevated">
            <div className="relative">
              <MagnifyingGlassIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400 dark:text-dark-muted" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Buscar por nombre, RFC, email o teléfono..."
                className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-dark-border rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 text-sm bg-white dark:bg-dark-input text-gray-900 dark:text-dark-text placeholder-gray-400 dark:placeholder-dark-muted"
                autoFocus
              />
            </div>
          </div>

          {/* Botón de crear nuevo cliente */}
          <div className="p-2 border-b border-gray-200 dark:border-dark-border bg-gray-50 dark:bg-dark-surface">
            <button
              type="button"
              onClick={() => {
                onCreateNew();
                setIsOpen(false);
                setSearchTerm('');
              }}
              className="w-full flex items-center justify-center space-x-2 px-3 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700 transition-colors text-sm font-medium"
            >
              <UserPlusIcon className="h-5 w-5" />
              <span>Crear nuevo cliente</span>
            </button>
          </div>

          {/* Lista de clientes */}
          <div className="overflow-y-auto flex-1">
            {filteredClientes.length === 0 ? (
              <div className="p-4 text-center text-gray-500 dark:text-dark-muted text-sm">
                {searchTerm ? (
                  <>
                    <p className="font-medium">No se encontraron clientes</p>
                    <p className="text-xs mt-1">
                      Intenta con otro término de búsqueda o crea un nuevo cliente
                    </p>
                  </>
                ) : (
                  <p>No hay clientes disponibles</p>
                )}
              </div>
            ) : (
              <ul className="py-1">
                {filteredClientes.map((cliente, index) => (
                  <li key={cliente.id_cliente}>
                    <button
                      type="button"
                      onClick={() => handleSelectCliente(cliente)}
                      className={`
                        w-full text-left px-4 py-3 hover:bg-primary-50 dark:hover:bg-dark-hover transition-colors
                        ${index === highlightedIndex ? 'bg-primary-50 dark:bg-dark-hover' : ''}
                        ${!cliente.activo ? 'opacity-60' : ''}
                        border-b border-gray-100 dark:border-dark-border last:border-b-0
                      `}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 dark:text-dark-text truncate">
                            {cliente.nombre} {cliente.apellidos}
                            {!cliente.activo && (
                              <span className="ml-2 text-xs text-red-600 dark:text-red-400">(Inactivo)</span>
                            )}
                          </p>
                          <p className="text-xs text-gray-500 dark:text-dark-muted truncate">
                            {cliente.email}
                          </p>
                          <div className="flex items-center space-x-3 mt-1">
                            {cliente.rfc && (
                              <span className="text-xs text-gray-600 dark:text-dark-subtle font-mono">
                                RFC: {cliente.rfc}
                              </span>
                            )}
                            {cliente.telefono && (
                              <span className="text-xs text-gray-600 dark:text-dark-subtle">
                                📞 {cliente.telefono}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Footer con info */}
          {filteredClientes.length > 0 && (
            <div className="p-2 border-t border-gray-200 dark:border-dark-border bg-gray-50 dark:bg-dark-surface text-xs text-gray-500 dark:text-dark-muted text-center">
              {searchTerm ? (
                <span>{filteredClientes.length} cliente(s) encontrado(s)</span>
              ) : (
                <span>
                  Total: {clientes.length} cliente(s) |
                  <span className="ml-1 text-gray-600 dark:text-dark-subtle">
                    Usa ↑↓ para navegar, Enter para seleccionar
                  </span>
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Mensaje de error */}
      {error && (
        <p className="mt-1 text-sm text-red-600">{error}</p>
      )}
    </div>
  );
};
