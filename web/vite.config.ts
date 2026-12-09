/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false, // registered in src/pwa.ts, which also checks for new deploys
      workbox: { skipWaiting: true, clientsClaim: true, cleanupOutdatedCaches: true },
      manifest: {
        name: 'Ivrit Daily',
        short_name: 'Ivrit Daily',
        description: 'Learn Hebrew from today’s Israel, at your level.',
        theme_color: '#ff7a45',
        background_color: '#fff8f0',
        display: 'standalone',
        icons: [{ src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
