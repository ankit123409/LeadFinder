import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    proxy: {
      '/api/send-email': 'http://localhost:8001',
      '/api/find-businesses': {
        target: 'https://leadfinderbackendgenretor.vercel.app',
        changeOrigin: true
      }
    }
  }
});
