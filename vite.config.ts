import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  server: { port: 5173, host: true },
  plugins: [
    VitePWA({
      // The manifest is public/manifest.webmanifest.
      manifest: false,
      injectRegister: 'script-defer',
      workbox: {
        globPatterns: ['**/*.{html,js,css,svg,png,woff2,webmanifest}'],
        // A new version takes over in the background without reloading the open page, so it never
        // interrupts a solve. The next load uses it.
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
  ],
  test: { environment: 'node' },
});
