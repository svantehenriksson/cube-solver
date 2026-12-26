import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Relative asset paths so the build works under a subpath like /cube-solver/ on GitHub Pages.
  base: './',
  plugins: [react()],
})
