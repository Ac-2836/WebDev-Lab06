import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';

// API tests read MONGODB_URI etc. from .env like the real server does.
const env = loadEnv('test', process.cwd(), '');

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [react()],
        test: {
          name: 'web',
          root: 'apps/web',
          environment: 'jsdom',
          // Testing Library unmounts after each test only with global afterEach.
          globals: true,
          include: ['src/**/*.test.{ts,tsx}'],
        },
      },
      {
        test: {
          name: 'api',
          root: 'apps/api',
          environment: 'node',
          env,
          include: ['src/**/*.test.ts'],
          // One MongoDB database: files must not drop each other's data.
          fileParallelism: false,
        },
      },
      {
        test: {
          name: 'mcp-audit',
          root: 'packages/mcp-audit',
          environment: 'node',
          include: ['src/**/*.test.ts'],
          testTimeout: 60_000,
        },
      },
    ],
  },
});
