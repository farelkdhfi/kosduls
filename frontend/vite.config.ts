import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Saat development, /api diteruskan ke backend Go. Di produksi, tugas ini
    // dikerjakan worker/index.ts. Browser selalu melihat satu domain.
    proxy: { '/api': 'http://localhost:8080' },
  },
  test: { environment: 'jsdom', setupFiles: './src/test-setup.ts' },
})
