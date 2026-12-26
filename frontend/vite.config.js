import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            return 'react-vendor';
          }
          if (id.includes('/components/') || id.includes('\\components\\')) {
            return 'components';
          }
        },
      },
    },
  },
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:8000',
      '/crops': 'http://127.0.0.1:8000',
      '/markets': 'http://127.0.0.1:8000',
      '/decision': 'http://127.0.0.1:8000',
    },
  },
});
