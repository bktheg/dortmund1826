import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
    page.on('console', msg => {
        if (msg.text().toLowerCase().includes('mapbox')) return
        if (msg.type() === 'error' && msg.text().toLowerCase().includes('token')) return
    })
    page.on('pageerror', err => {
        if (err.message.toLowerCase().includes('mapbox') || err.message.toLowerCase().includes('access token')) return
        throw err
    })
})

test('map container and layer nav are present', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('#map')).toBeAttached()
    await expect(page.locator('nav#layer')).toBeVisible()
})

test('layer checkboxes are checked by default', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('#layervectorurkataster')).toBeChecked()
    await expect(page.locator('#layervectorurkatastergrenzen')).toBeChecked()
    await expect(page.locator('#layervectorosm')).toBeChecked()
})

test('dynamic layer names are rendered in layer nav', async ({ page }) => {
    await page.goto('/')
    // Dynamic layers are added in mounted() before mapboxgl.Map(); v-for renders them
    await expect(page.locator('nav#layer')).toContainText('1826', { timeout: 10000 })
    await expect(page.locator('nav#layer')).toContainText('Uraufnahme')
    await expect(page.locator('nav#layer')).toContainText('Neuaufnahme')
    await expect(page.locator('nav#layer')).toContainText('Heute')
})

test('clicking the 1826 checkbox toggles it off', async ({ page }) => {
    await page.goto('/')
    const checkbox = page.locator('#layervectorurkataster')
    await expect(checkbox).toBeChecked()
    await checkbox.click()
    await expect(checkbox).not.toBeChecked()
})

test('clicking the Heute checkbox toggles it off', async ({ page }) => {
    await page.goto('/')
    const checkbox = page.locator('#layervectorosm')
    await expect(checkbox).toBeChecked()
    await checkbox.click()
    await expect(checkbox).not.toBeChecked()
})

test('loads the map layers without the Mapbox style and the OSM server', async ({ page }) => {
    const requests: string[] = []
    page.on('request', request => requests.push(request.url()))
    const urkataster = page.waitForResponse(r => r.url().endsWith('/tilesets/kataster1826/tilejson.json'))

    await page.goto('/')
    expect((await urkataster).ok()).toBe(true)
    await expect(page.locator('#layervectorurkataster')).toBeChecked()
    await expect(page.locator('#layervectorosm')).toBeChecked()

    await page.waitForLoadState('networkidle')

    const forbidden = /\/styles\/v1\/|api\.mapbox\.com\/fonts|mapbox\.mapbox-streets|vector\.openstreetmap\.org|dortmund1826\.de/
    expect(requests.filter(url => forbidden.test(url))).toEqual([])
})

// The fixtures have no tiles, so the map itself never asks for glyphs here
test('serves the fonts of the map labels from the own server', async ({ page }) => {
    for (const font of ['Regular', 'Bold', 'Semibold']) {
        const response = await page.request.get(`/fonts/Open%20Sans%20${font}/0-255.pbf`)
        expect(response.ok()).toBe(true)
        // the server answers unknown paths with index.html, so a 200 alone is not enough
        expect(response.headers()['content-type']).not.toContain('text/html')
    }
})

test('nav shows Schließen link on non-home routes', async ({ page }) => {
    await page.goto('/quellen')
    await expect(page.locator('nav#menu')).toContainText('Schließen')
    await expect(page.locator('nav#menu a', { hasText: 'Suche' })).not.toBeAttached()
})
