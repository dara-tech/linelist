import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: process.env.VITE_BACKEND_URL || 'http://192.168.1.46:5000',
        changeOrigin: true,
        secure: false,
      },
      '/vcct-api': {
        target: process.env.VITE_BACKEND_URL || 'http://192.168.1.46:5000',
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
