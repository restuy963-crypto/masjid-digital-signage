import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Dua keluaran:
//  - `vite build`               -> dist/        (web + PWA offline, untuk Vercel/hosting HTTPS)
//  - `vite build --mode webos`  -> dist-webos/  (dibungkus jadi .ipk aplikasi webOS; tanpa service worker)
// Target Chromium 87 = LG webOS 22 (TV pengguna: 24TQ520S). Path relatif ('./') agar jalan
// dari sub-folder maupun dari file lokal paket webOS.
export default defineConfig(({ mode }) => {
  const webos = mode === 'webos';
  return {
    base: './',
    plugins: [
      react(),
      !webos && VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg', 'pwa-192.png', 'pwa-512.png'],
        manifest: {
          id: './',
          name: 'Digital Signage Jam Masjid',
          short_name: 'Jam Masjid',
          description: 'Jadwal sholat, hitung mundur iqamah, adzan, dan pengumuman masjid.',
          lang: 'id',
          theme_color: '#071a2c',
          background_color: '#071a2c',
          display: 'fullscreen',
          display_override: ['fullscreen', 'standalone'],
          orientation: 'landscape',
          start_url: './',
          scope: './',
          icons: [
            { src: 'pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml' }
          ]
        },
        workbox: {
          navigateFallback: 'index.html',
          cleanupOutdatedCaches: true,
          // MP3 TIDAK di-precache: elemen audio meminta potongan (Range), jadi MP3 disimpan lewat
          // rute runtime dengan dukungan Range dan diisi sekali oleh warmAudioCache() di aplikasi.
          globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,webmanifest}'],
          runtimeCaching: [
            {
              urlPattern: ({ url }) => /\/audio\/[^/]+\.(mp3|ogg|m4a)$/i.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'masjid-audio-v2',
                rangeRequests: true,
                expiration: { maxEntries: 8, maxAgeSeconds: 60 * 60 * 24 * 365 }
              }
            }
          ]
        },
        devOptions: { enabled: false }
      })
    ].filter(Boolean),
    build: {
      target: 'chrome87',
      cssTarget: 'chrome87',
      outDir: webos ? 'dist-webos' : 'dist',
      // Paket webOS dibuka dari file lokal (file://), tempat <script type="module"> terkena
      // aturan CORS. Karena itu build webOS memakai skrip klasik (IIFE), lihat scripts/prepare-webos.mjs.
      modulePreload: !webos,
      rollupOptions: webos ? { output: { format: 'iife', inlineDynamicImports: true } } : {}
    },
    server: { host: '0.0.0.0' }
  };
});
