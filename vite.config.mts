import { fileURLToPath, URL } from 'node:url'

import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import { devData } from './vite/devData.ts'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [vue(), vueJsx(), devData(mode, fileURLToPath(new URL('./tests/fixtures/e2e', import.meta.url)))],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  define: {
    '__APP_VERSION__': JSON.stringify(process.env.npm_package_version),
    // Without a .env file the data URLs must stay relative; e2e must never use an external server
    'import.meta.env.VITE_SERVER_URL': JSON.stringify(mode === 'e2e' ? '' : loadEnv(mode, process.cwd()).VITE_SERVER_URL ?? '')
  },
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.spec.ts', 'vite/**/*.spec.ts']
  }
}))
