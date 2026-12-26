import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Per AWS Amplify Gen 3 (`aws-amplify` skill):
// 1. Inline AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY at build/dev time.
// 2. Leave `server.port` unset so `aws amplifygen3 local run` can allocate a free port with --strictPort.
export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? '/',
  plugins: [react()],
  define: {
    'import.meta.env.AMPLIFY_BACKEND_URL': JSON.stringify(process.env.AMPLIFY_BACKEND_URL ?? ''),
    'import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY': JSON.stringify(
      process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? ''
    ),
  },
  build: {
    target: 'es2022',
  },
})
