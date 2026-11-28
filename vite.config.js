import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/titan-dinner/',
  build: {
    target: 'es2019',
    assetsInlineLimit: 8192,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        neon: resolve(__dirname, 'neon/index.html'),
      },
    },
  },
  server: { host: true, port: 5173 },
  preview: { port: 4173 },
});
