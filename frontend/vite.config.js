
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),

    VitePWA({
      devOptions: { enabled: false },
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/*.png'],

      manifest: {
        name: 'EKAJY - Gestion de Chantier',
        short_name: 'EKAJY',
        description: 'Application de gestion et suivi de chantier',
        theme_color: '#1b2644',
        background_color: '#ffffff',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',

        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      },

      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],

        runtimeCaching: [
          {
            urlPattern: /^https?.*\/api\/.*/i,
            handler: 'NetworkFirst',

            options: {
              cacheName: 'api-cache',
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 86400
              },
              networkTimeoutSeconds: 10
            }
          }
        ]
      }
    })
  ],

  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,

    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
        secure: false
      }
    }
  },

  build: {
    chunkSizeWarningLimit: 600,

    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('pdfjs-dist')) return 'vendor-pdfjs'
          if (id.includes('pdf-lib')) return 'vendor-pdflib'
          if (id.includes('jspdf') || id.includes('html2canvas')) return 'vendor-jspdf'
          if (id.includes('lucide-react')) return 'vendor-lucide'
          if (id.includes('react-dom')) return 'vendor-react-dom'
          if (id.includes('react')) return 'vendor-react'
          if (id.includes('node_modules')) return 'vendor'
        }
      }
    }
  }
})
