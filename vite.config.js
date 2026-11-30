import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    proxy: {
      '/api/send-email': 'http://localhost:8001'
    }
  }
});
