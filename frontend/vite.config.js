import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import basicSsl from '@vitejs/plugin-basic-ssl';

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    // HTTPS only for phone testing (`npm run dev:phone`): over Wi-Fi, PIN encryption, camera and
    // microphone only work on https://. The certificate is self-signed, so the phone warns once:
    // tap Advanced → Proceed. On the laptop (`npm run dev`) localhost is trusted, so no HTTPS needed.
    mode === 'phone' && basicSsl(),
    // Installable, offline web app (NFR-8). Installed name and icon = "Calculator" (FR-1.9).
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Calculator',
        short_name: 'Calculator',
        description: 'Calculator',
        start_url: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#ffffff',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache the whole app at install time, so it opens offline from the very first install.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api/, /^\/staff/], // never serve private API calls from cache
        // The partner portal (staff.html) is for EWLA and police only: never kept on her phone.
        globIgnores: ['staff.html', '**/staff-*.js', '**/staff-*.css'],
        // Map pictures for the Route tab: keep the ones she has seen, so the map also shows offline.
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/tile\.openstreetmap\.org\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'map-tiles',
              // Short: cached map tiles show where she has been. 1 day is enough for a walk offline.
              expiration: { maxEntries: 200, maxAgeSeconds: 24 * 3600 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  build: {
    // Two pages: the survivor app (index.html) and the partner portal for EWLA and police (staff.html).
    rollupOptions: { input: { main: 'index.html', staff: 'staff.html' } },
  },
  server: {
    // During development, /api calls go to the FastAPI backend.
    proxy: { '/api': 'http://localhost:8000' },
  },
  preview: {
    proxy: { '/api': 'http://localhost:8000' },
  },
}));
