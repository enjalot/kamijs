import { fileURLToPath, URL } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@kamijs/core': fileURLToPath(new URL('../../packages/core/src/index.ts', import.meta.url)),
      '@kamijs/ori': fileURLToPath(new URL('../../packages/ori/src/index.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
  },
});