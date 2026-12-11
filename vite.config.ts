import { defineConfig } from 'vite';
import { pwa } from './build/pwa-plugin';

// Relative base, so the same build works at "/", /sea-battle/ (GitHub Pages) and /play/sea-battle/.
export default defineConfig({
  base: process.env.BASE_PATH || './',
  plugins: [pwa('sea-battle')],
  server: { host: '127.0.0.1', port: 5661, strictPort: true },
  preview: { host: '127.0.0.1', port: 5662, strictPort: true },
});
