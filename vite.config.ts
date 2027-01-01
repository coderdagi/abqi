/// <reference types="vitest/config" />
import path from 'path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import { playwright } from '@vitest/browser-playwright'
import fs from 'fs'

const pkg = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, './package.json'), 'utf-8')
) as { version: string }
// On Vercel the commit SHA identifies the deploy; locally 'dev' so the
// update prompt never fires against a dev server.
const BUILD_ID = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || 'dev'

/**
 * Emit /version.json so open tabs/PWAs can detect a new deploy and
 * the Android app's update button can find the latest APK.
 * `version`/`build` are the web release; `appVersion`/`versionCode`/
 * `apkUrl` are the Android release (keep in sync with the Expo app's
 * app.json + src/config.js on every APK release). The APK itself is
 * hosted in the public Supabase Storage bucket `app-releases`
 * (GitHub release upload is not available to automation, and a 60 MB
 * binary does not belong in this repo / Vercel static output);
 * /abqi-expo.apk on this site redirects to it (vercel.json).
 */
const ANDROID_RELEASE = {
  appVersion: '1.4.0',
  versionCode: 5,
  apkUrl: 'https://abqi.org.et/abqi-expo.apk',
  notes: 'Abqi Android 1.4.0 — enhanced colorful UI, messaging and login.',
}

function versionJsonPlugin(): Plugin {
  return {
    name: 'abqi-version-json',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({
          name: 'abqi',
          version: pkg.version,
          build: BUILD_ID,
          ...ANDROID_RELEASE,
        }),
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  define: {
    __ABQI_VERSION__: JSON.stringify(pkg.version),
    __ABQI_BUILD__: JSON.stringify(BUILD_ID),
  },
  build: {
    // Modern evergreen browsers (incl. Telegram WebView / Expo
    // WebView): smaller output, no legacy polyfill payload.
    target: 'es2020',
    modulePreload: { polyfill: false },
    reportCompressedSize: false,
    chunkSizeWarningLimit: 1400,
  },
  plugins: [
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
    }),
    react(),
    tailwindcss(),
    versionJsonPlugin(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    // Allow the sandbox preview host(s) — e.g. 5173-<id>.e2b.app
    allowedHosts: true,
    // Abqi REST API (server/ — `pnpm server`), see server/.env.example
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
  test: {
    silent: 'passed-only',
    unstubEnvs: true,
    browser: {
      enabled: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
    coverage: {
      // include: ['src/**/*.{js,jsx,ts,tsx}'], // Uncomment to expand the report to all src/**/* so untested modules appear as 0% coverage.
      exclude: [
        'src/components/ui/**',
        'src/assets/**',
        'src/tanstack-table.d.ts',
        'src/routeTree.gen.ts',
        'src/test-utils/**',
        'src/routes/**',
      ],
    },
  },
})
