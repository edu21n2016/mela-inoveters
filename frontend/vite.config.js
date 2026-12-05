import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    // The app calls the server at /api; in development that is the FastAPI server.
    proxy: { '/api': 'http://localhost:8000' },
  },
});
