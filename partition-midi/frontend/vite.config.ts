import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // En développement, l'API tourne à côté ; en production, c'est nginx qui relaie /api.
  server: { proxy: { '/api': process.env.API_URL ?? 'http://localhost:8000' } },
  build: { chunkSizeWarningLimit: 700 },
});
