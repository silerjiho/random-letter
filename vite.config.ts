import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { devBackend } from './dev/backend.ts'

export default defineConfig({
  // GitHub project pages live under /<repo>/; the deploy workflow sets this
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), devBackend()],
})
