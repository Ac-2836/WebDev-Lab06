import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // Own port: Lab 4 and Lab 5 servers often hold 5173/5174.
  server: { port: 5175, strictPort: true },
  preview: { port: 5175, strictPort: true },
  // Server tests read MONGODB_URI etc. from .env like the real server does.
  test: {
    environment: 'jsdom',
    env: loadEnv(mode, process.cwd(), ''),
    exclude: ['node_modules/**', 'tests/e2e/**', 's3t-pulse-capstone/**'],
  },
}));
