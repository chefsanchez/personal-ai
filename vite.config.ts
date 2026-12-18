import { cloudflare } from '@cloudflare/vite-plugin';
import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    preact(),
    // Workers AI läuft auch lokal immer remote (braucht `wrangler login`).
    // PA_OFFLINE=1 startet ohne Cloudflare-Konto; dann antwortet nur der eigene Server.
    cloudflare({ remoteBindings: process.env.PA_OFFLINE !== '1' }),
    VitePWA({
      // Updates erst übernehmen, wenn kein Stream läuft (die App fragt nach).
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/icon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'Personal AI',
        short_name: 'Personal AI',
        description: 'Eigene KI für Freunde und Familie – lernt dazu und programmiert mit.',
        lang: 'de',
        start_url: '/heute',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#FAFAF8',
        theme_color: '#FAFAF8',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Neuer Chat', short_name: 'Chat', url: '/chat/neu' },
          { name: 'Code', short_name: 'Code', url: '/code' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/v1\//],
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: {
    target: 'es2022',
    sourcemap: false,
    reportCompressedSize: false,
  },
});
