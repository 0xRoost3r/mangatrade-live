import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5188,
    strictPort: true,
    open: false,
    proxy: {
      '/ws/tiktok': {
        target: 'ws://127.0.0.1:5174',
        ws: true,
      },
    },
  },
});
