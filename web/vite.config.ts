import { copyFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const base = process.env.VITE_BASE || '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    {
      name: 'github-pages-404-fallback',
      apply: 'build',
      closeBundle() {
        const index = path.resolve(rootDir, 'dist/index.html');
        const dest = path.resolve(rootDir, 'dist/404.html');
        if (existsSync(index)) {
          copyFileSync(index, dest);
        }
      },
    },
  ],
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3849',
        changeOrigin: true,
      },
    },
  },
  preview: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3849',
        changeOrigin: true,
      },
    },
  },
});
