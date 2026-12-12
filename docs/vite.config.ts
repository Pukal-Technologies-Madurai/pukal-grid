import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  plugins: [react()],
  // The linked library has its own dev React. Always use the app's copy.
  resolve: { dedupe: ['react', 'react-dom'] },
  optimizeDeps: { exclude: ['@tablio/react'] },
  server: { fs: { allow: [fileURLToPath(new URL('..', import.meta.url))] } },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    include: ['src/**/*.test.{ts,tsx}'],
    server: { deps: { inline: ['@tablio/react'] } },
  },
});
