/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string
  readonly VITE_ENV?: string
  readonly VITE_FACTURA_ENV?: string
  readonly VITE_FACTURA_API_KEY?: string
  readonly VITE_FACTURA_API_SECRET?: string
  readonly VITE_FACTURA_API_KEY_PROD?: string
  readonly VITE_FACTURA_API_SECRET_PROD?: string
  readonly VITE_FACTURA_API_URL_SANDBOX?: string
  readonly VITE_FACTURA_API_URL_PRODUCTION?: string
  readonly VITE_FACTURA_PLUGIN?: string
  readonly VITE_FACTURA_SERIE?: string
  readonly VITE_FACTURA_MONEDA?: string
  readonly VITE_FACTURA_METODO_PAGO?: string
  readonly VITE_FACTURA_FORMA_PAGO?: string
  readonly DEV?: boolean
  readonly MODE?: string
  readonly PROD?: boolean
  readonly SSR?: boolean
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

