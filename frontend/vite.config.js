import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:8000',
      '/crops': 'http://127.0.0.1:8000',
      '/markets': 'http://127.0.0.1:8000',
      '/decision': 'http://127.0.0.1:8000',
    },
  },
});
