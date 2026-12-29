import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development, /api calls go to the Java backend.
export default defineConfig({
  plugins: [react()],
  // Screen tests: the real app in a simulated browser, with a fake server. MUI is slow there, hence the longer limit.
  test: { environment: 'jsdom', testTimeout: 30_000 },
  server: { proxy: { '/api': process.env.API_URL || 'http://localhost:8080' } },
});
