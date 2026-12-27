import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { setActivePinia, createPinia } from 'pinia'
import axios from 'axios'
import mitt from 'mitt'
import AdminStartView from './AdminStartView.vue'

vi.mock('axios', () => ({
    default: { get: vi.fn() }
}))

function ring(minLng: number, minLat: number, maxLng: number, maxLat: number) {
    return [[minLng, minLat], [minLng, maxLat], [maxLng, maxLat], [maxLng, minLat], [minLng, minLat]]
}

const adminExport = {
    k: [{ i: 'dortmund', n: 'Dortmund', a: [] }],
    b: [
        { i: 'aplerbeck', n: 'Aplerbeck', k: 'dortmund', a: [] },
        { i: 'hoerde', n: 'Hörde', k: 'dortmund', a: [] },
    ],
    g: [
        { i: 'aplerbeck', n: 'Aplerbeck', b: 'aplerbeck', qv: '', qb: '', qm: '', qg: '', bb: ring(7.54, 51.47, 7.58, 51.51), a: [] },
        { i: 'asseln', n: 'Asseln', b: 'aplerbeck', qv: '', qb: '', qm: '', qg: '', bb: ring(7.56, 51.51, 7.60, 51.55), a: [] },
        { i: 'hoerde', n: 'Hörde', b: 'hoerde', qv: '', qb: '', qm: '', qg: '', bb: ring(7.48, 51.47, 7.51, 51.50), a: [] },
    ],
    f: [],
    s: [{ k: 'dortmund', p: 'metadata/dortmund/', h: '' }],
}

function makeEmitter() {
    const emitter = mitt<any>()
    vi.spyOn(emitter, 'emit')
    return emitter as typeof emitter & { emit: ReturnType<typeof vi.fn> }
}

async function mountAt(path: string) {
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/', name: 'home', component: { template: '<div/>' } },
            { path: '/prev', name: 'prev', component: { template: '<div/>' } },
            { path: '/:typ([a-z])/:id', name: 'admin-start', component: AdminStartView },
        ]
    })
    await router.push('/prev')
    router.push(path)
    await router.isReady()
    const replace = vi.spyOn(router, 'replace')
    const push = vi.spyOn(router, 'push')
    const emitter = makeEmitter()
    mount(AdminStartView, { global: { plugins: [router], provide: { emitter } } })
    await flushPromises()
    return { router, emitter, replace, push }
}

function highlightCalls(emitter: ReturnType<typeof makeEmitter>) {
    return emitter.emit.mock.calls.filter(c => c[0] === 'map-highlight-location')
}

describe('AdminStartView', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
        vi.clearAllMocks()
        vi.mocked(axios.get).mockImplementation((url: string) => {
            if (url.includes('/metadata/index.json')) return Promise.resolve({ data: adminExport })
            return Promise.reject(new Error(`unexpected request: ${url}`))
        })
    })

    it('fits the map to a Gemeinde and keeps the start URL', async () => {
        const { router, emitter } = await mountAt('/g/hoerde')

        expect(router.currentRoute.value.name).toBe('admin-start')
        expect(highlightCalls(emitter)).toEqual([['map-highlight-location', { location: [[7.48, 51.47], [7.51, 51.50]] }]])
    })

    it('fits the map to the union of a Bürgermeisterei', async () => {
        const { emitter } = await mountAt('/b/aplerbeck')

        expect(highlightCalls(emitter)).toEqual([['map-highlight-location', { location: [[7.54, 51.47], [7.60, 51.55]] }]])
    })

    it('fits the map to the union of a Kreis', async () => {
        const { emitter } = await mountAt('/k/dortmund')

        expect(highlightCalls(emitter)).toEqual([['map-highlight-location', { location: [[7.48, 51.47], [7.60, 51.55]] }]])
    })

    it('replaces the start URL with home once the user moves the map, so back does not return to it', async () => {
        const { router, emitter, replace, push } = await mountAt('/g/hoerde')
        expect(replace).not.toHaveBeenCalled()

        emitter.emit('map-user-move')
        await flushPromises()

        expect(replace).toHaveBeenCalledWith({ name: 'home' })
        expect(push).not.toHaveBeenCalled()
        expect(router.currentRoute.value.name).toBe('home')
    })

    it('does not redirect on programmatic map moves, only on a user move', async () => {
        const { router, emitter } = await mountAt('/g/hoerde')

        await flushPromises()
        expect(router.currentRoute.value.name).toBe('admin-start')

        emitter.emit('map-user-move')
        await flushPromises()
        expect(router.currentRoute.value.name).toBe('home')
    })

    it('does not move the map for an unknown id', async () => {
        const { router, emitter } = await mountAt('/g/xyz')

        expect(router.currentRoute.value.name).toBe('home')
        expect(highlightCalls(emitter)).toHaveLength(0)
    })

    it('does not move the map for an unknown type', async () => {
        const { router, emitter } = await mountAt('/x/dortmund')

        expect(router.currentRoute.value.name).toBe('home')
        expect(highlightCalls(emitter)).toHaveLength(0)
    })

    it('does not move the map when the metadata index fails to load', async () => {
        vi.mocked(axios.get).mockRejectedValue(new Error('network'))

        const { router, emitter } = await mountAt('/g/hoerde')

        expect(router.currentRoute.value.name).toBe('home')
        expect(highlightCalls(emitter)).toHaveLength(0)
    })

    it('does not return to the start URL on back navigation', async () => {
        const { router, emitter } = await mountAt('/g/hoerde')
        emitter.emit('map-user-move')
        await flushPromises()

        router.back()
        await flushPromises()

        expect(router.currentRoute.value.name).toBe('prev')
    })

    it('fits the map to a two-point bbox', async () => {
        const gemeinde = { ...adminExport.g[2], bb: [[7.48, 51.47], [7.51, 51.50]] }
        vi.mocked(axios.get).mockResolvedValue({ data: { ...adminExport, g: [gemeinde] } })

        const { emitter } = await mountAt('/g/hoerde')

        expect(highlightCalls(emitter)).toEqual([['map-highlight-location', { location: [[7.48, 51.47], [7.51, 51.50]] }]])
    })

    it('accepts an upper-case type letter', async () => {
        const { emitter } = await mountAt('/G/hoerde')

        expect(highlightCalls(emitter)).toEqual([['map-highlight-location', { location: [[7.48, 51.47], [7.51, 51.50]] }]])
    })

    it('does not redirect or move the map when the user navigated away while loading', async () => {
        let release: (value: unknown) => void = () => {}
        vi.mocked(axios.get).mockImplementation(() => new Promise(resolve => { release = resolve }))

        const { router, emitter } = await mountAt('/g/hoerde')
        await router.push('/prev')
        release({ data: adminExport })
        await flushPromises()

        expect(router.currentRoute.value.name).toBe('prev')
        expect(highlightCalls(emitter)).toHaveLength(0)
    })
})
