import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // One .env for the API and the web app, at the capstone root.
  envDir: '../..',
  // Own ports: the Lab 6 homework app holds 5175.
  server: { port: 5176, strictPort: true },
  preview: { port: 5176, strictPort: true },
});
