import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  server: {
    // The browser only ever talks to Vite; /api is passed on to FastAPI. Same
    // origin for the browser, so no CORS setup is needed.
    proxy: Object.fromEntries(
      ['/api', '/imprint', '/privacy'].map((path) => [path, 'http://127.0.0.1:8000']),
    ),
  },
  test: { environment: 'jsdom' },
})
