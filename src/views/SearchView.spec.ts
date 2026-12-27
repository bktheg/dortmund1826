import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory, RouterView } from 'vue-router'
import { setActivePinia, createPinia } from 'pinia'
import { h } from 'vue'
import axios from 'axios'
import mitt from 'mitt'
import SearchView from './SearchView.vue'

vi.mock('axios', () => ({
    default: { get: vi.fn() }
}))

const fixtures = import.meta.glob<unknown>('../../tests/fixtures/metadata-v2/**/*.json', { eager: true, import: 'default' })

function requestedFiles(): string[] {
    return vi.mocked(axios.get).mock.calls.map(c => String(c[0]).replace(/^.*?\/metadata\//, '').replace(/\?.*$/, '')).sort()
}

function filesOfAllKreise(...files: string[]): string[] {
    return ['index.json', ...files.flatMap(f => [`bochum/${f}`, `dortmund/${f}`])].sort()
}

async function mountAt(path: string) {
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [{ path: '/search/:type?/:term?/:filter?', name: 'search', component: SearchView }]
    })
    router.push(path)
    await router.isReady()
    const wrapper = mount({ render: () => h(RouterView) }, { global: { plugins: [router], provide: { emitter: mitt() } } })
    await flushPromises()
    return { router, wrapper }
}

describe('SearchView metadata requests', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
        vi.clearAllMocks()
        vi.mocked(axios.get).mockImplementation((url: string) => {
            const data = fixtures[`../../tests/fixtures/metadata-v2/${url.replace(/^.*?\/metadata\//, '').replace(/\?.*$/, '')}`]
            return data === undefined ? Promise.reject(new Error(`not served: ${url}`)) : Promise.resolve({ data })
        })
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it.each([
        { path: '/search', files: ['bezeichnungen.json'] },
        { path: '/search/lage', files: ['bezeichnungen.json'] },
        { path: '/search/owner', files: ['eigentuemer.json'] },
        { path: '/search/parzelle', files: ['allparzellen.json', 'eigentuemer.json'] },
        { path: '/search/haeuserbuch', files: [] },
    ])('loads only what $path needs', async ({ path, files }) => {
        await mountAt(path)

        expect(requestedFiles()).toEqual(filesOfAllKreise(...files))
    })

    it('loads the files of a type once it is chosen', async () => {
        const { router } = await mountAt('/search/lage')

        await router.push('/search/owner')
        await flushPromises()

        expect(requestedFiles()).toEqual(filesOfAllKreise('bezeichnungen.json', 'eigentuemer.json'))
    })

    it('retries a failed load when the user searches again', async () => {
        const serve = vi.mocked(axios.get).getMockImplementation()!
        vi.mocked(axios.get).mockImplementation((url: string) =>
            url.includes('allparzellen') ? Promise.reject(new Error('offline')) : serve(url))
        const { wrapper } = await mountAt('/search/parzelle')
        vi.mocked(axios.get).mockClear()
        vi.mocked(axios.get).mockImplementation(serve)

        await wrapper.find('input.text').trigger('keyup')
        await flushPromises()

        expect(requestedFiles()).toEqual(['bochum/allparzellen.json', 'dortmund/allparzellen.json'])
    })

    it('shows hits of both Kreise', async () => {
        vi.useFakeTimers()
        const { wrapper } = await mountAt('/search/owner/zu')
        await vi.advanceTimersByTimeAsync(500)

        expect(wrapper.text()).toContain('Kreis Bochum')
        expect(wrapper.text()).toContain('Kreis Dortmund')
    })
})
