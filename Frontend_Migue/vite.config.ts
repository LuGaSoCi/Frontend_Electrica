import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    proxy: {
      // Proxy para Factura.com Sandbox
      '/api/factura-com': {
        target: 'https://sandbox.factura.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/factura-com/, '/api'),
      },
      // Proxy para Factura.com Producción (si es necesario)
      '/api/factura-com-prod': {
        target: 'https://api.factura.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/factura-com-prod/, '/api'),
      },
    },
  },
}); 