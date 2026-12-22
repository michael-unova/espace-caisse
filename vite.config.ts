import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['icone.svg', 'icone-180.png'],
    workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], maximumFileSizeToCacheInBytes: 4_000_000 },
    manifest: {
      name: 'Espace Caisse', short_name: 'Espace Caisse', description: 'Gestion des inscriptions et des caisses', lang: 'fr',
      display: 'standalone', start_url: '/', background_color: '#ffffff', theme_color: '#dfe9f4',
      icons: [{ src: '/icone-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }],
    },
  })],
  define: { __VERSION__: JSON.stringify('1.0.0'), __DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)) },
  build: { chunkSizeWarningLimit: 900 },
  test: { include: ['tests/*.test.ts'] },
});
