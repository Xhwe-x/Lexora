import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const path = id.replace(/\\/g, '/')
          if (/\/node_modules\/(?:react|react-dom|scheduler)\//.test(path)) return 'vendor-react'
          if (/\/node_modules\/(?:lucide-react|@radix-ui|tailwind-merge|class-variance-authority|clsx)\//.test(path)) return 'vendor-ui'
        }
      }
    }
  },
  server: { port: 5173 },
  preview: { port: 4173 }
})
