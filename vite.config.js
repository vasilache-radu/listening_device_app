import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Relative URLs so the build works at a domain root or in a sub-folder.
  base: './',
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      // Registered by hand in src/main.js: the plugin's own autoUpdate client
      // reloads the page on update, which would cut off live audio.
      injectRegister: false,
      // Icons are already covered by globPatterns.
      includeManifestIcons: false,
      manifest: {
        id: './',
        name: 'Live Listening',
        short_name: 'LiveListen',
        description: 'Hear an external microphone live in your headphones. Works offline.',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#0d0f12',
        theme_color: '#0d0f12',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,wasm}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
  ],
});
