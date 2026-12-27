import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { stagingGate } from './staging/gate.js';

// Set by the deploy workflow when it builds the staging branch for /staging/.
const staging = process.env.STAGING === '1';

export default defineConfig({
  // Relative URLs so the build works at a domain root or in a sub-folder.
  base: './',
  plugins: [
    staging && stagingGate(),
    VitePWA({
      registerType: 'autoUpdate',
      // Registered by hand in src/main.js: the plugin's own autoUpdate client
      // reloads the page on update, which would cut off live audio.
      injectRegister: false,
      // Icons are already covered by globPatterns.
      includeManifestIcons: false,
      manifest: {
        id: './',
        name: staging ? 'Live Listening Staging' : 'Live Listening',
        short_name: staging ? 'LL Staging' : 'LiveListen',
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
        // /staging/ sits inside production's scope: leave its pages to its own worker.
        navigateFallbackDenylist: staging ? [] : [/\/staging(\/|\?|$)/],
        // Off: production's cleanup would also delete the staging cache, whose name
        // contains the production scope.
        cleanupOutdatedCaches: false,
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
  ],
});
