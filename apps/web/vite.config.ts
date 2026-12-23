import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    // The DSH sidebar may load the dev page through Redline's proxy origin.
    // Keep the HMR socket on the Vite origin so live updates still arrive.
    hmr: { host: '127.0.0.1', port: 5173, protocol: 'ws', clientPort: 5173 },
    proxy: { '/api': 'http://127.0.0.1:' + (process.env.PORT || '8765') },
  },
})
