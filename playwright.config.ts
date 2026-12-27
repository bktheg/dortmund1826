import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
    testDir: './e2e',
    timeout: 60000,
    use: {
        baseURL: 'http://localhost:5174',
    },
    webServer: {
        // Own mode and port: e2e runs against tests/fixtures/e2e, never against a running dev server
        command: 'npm run dev -- --mode e2e --port 5174 --strictPort',
        url: 'http://localhost:5174',
        reuseExistingServer: false,
    },
    projects: [
        {
            name: 'chromium',
            use: { ...devices['Desktop Chrome'] },
        },
    ],
})
