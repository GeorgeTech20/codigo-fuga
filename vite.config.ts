import { defineConfig } from 'vite';

// Puerto fijo 5184.
export default defineConfig({
  base: './',
  server: { port: 5184, strictPort: true, host: '127.0.0.1' },
  preview: { port: 5184, strictPort: true, host: '127.0.0.1' },
  build: { target: 'es2022', assetsInlineLimit: 0 },
});
