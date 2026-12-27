import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import axios from 'axios'
import { useFlurStore } from '@/stores/flurStore'
import { useAllParzellenStore } from '@/stores/allParzellenStore'
import { useEigentuemerStore } from '@/stores/eigentuemerStore'
import { useBezeichnungStore } from '@/stores/bezeichnungStore'
import { useParzelleStore } from '@/stores/parzelleStore'
import { useMutterrolleStore } from '@/stores/mutterrolleStore'
import { useHaeuserbuchStore } from '@/stores/haeuserbuchStore'

vi.mock('axios', () => ({
    default: { get: vi.fn() }
}))

const fixtures = import.meta.glob<unknown>('../../tests/fixtures/metadata-v2/**/*.json', { eager: true, import: 'default' })

function requestedPaths(): string[] {
    return vi.mocked(axios.get).mock.calls.map(c => String(c[0]).replace(/^.*?\/(?=metadata\/)/, '').replace(/\?.*$/, ''))
}

function serveFixtures(failing: string[] = []) {
    vi.mocked(axios.get).mockImplementation((url: string) => {
        const path = url.replace(/^.*?\/metadata\//, '').replace(/\?.*$/, '')
        const data = fixtures[`../../tests/fixtures/metadata-v2/${path}`]
        if (data === undefined || failing.includes(path)) {
            return Promise.reject(new Error(`not served: ${url}`))
        }
        return Promise.resolve({ data })
    })
}

beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    serveFixtures()
})

describe('metadata index', () => {
    it('is requested with the app version below the server URL', async () => {
        await useFlurStore().fetchFlure()

        expect(axios.get).toHaveBeenCalledWith(`${import.meta.env.VITE_SERVER_URL}/metadata/index.json?v=${__APP_VERSION__}`)
    })

    it('lists Kreise, Bürgermeistereien, Gemeinden and Fluren by name and Flur number', async () => {
        const store = useFlurStore()
        await store.fetchFlure()

        expect(store.kreise.map(k => k.id)).toEqual(['bochum', 'dortmund'])
        expect(store.buergermeistereien.map(b => b.id)).toEqual(['witten', 'dortmund', 'hoerde'])
        expect(store.gemeinden.map(g => g.id)).toEqual(['somborn', 'dortmund', 'hoerde'])
        expect(store.flure.map(f => `${f.gemeindeId}-${f.nr}`)).toEqual(['somborn-1', 'somborn-2', 'dortmund-1', 'hoerde-1'])
    })

    it('sorts by German collation and not by id', async () => {
        const gemeinde = (i: string, n: string) => ({ i, n, b: 'b', qv: '', qb: '', qm: '', qg: '', bb: [], a: [] })
        vi.mocked(axios.get).mockResolvedValueOnce({ data: {
            k: [{ i: 'k', n: 'K', a: [] }],
            b: [{ i: 'b', n: 'B', k: 'k', a: [] }],
            g: [gemeinde('hoerde', 'Hörde'), gemeinde('holzen', 'Holzen'), gemeinde('huckarde', 'Huckarde')],
            f: [{ g: 'hoerde', n: 2, name: 'b' }, { g: 'hoerde', n: 1, name: 'a' }],
            s: [{ k: 'k', p: 'metadata/k/', h: '' }],
        } })

        const store = useFlurStore()
        await store.fetchFlure()

        expect(store.gemeinden.map(g => g.name)).toEqual(['Holzen', 'Hörde', 'Huckarde'])
        expect(store.flure.map(f => f.nr)).toEqual([1, 2])
    })

    it('is shared by concurrent callers, who all wait for the data', async () => {
        const store = useFlurStore()
        const first = store.fetchFlure()
        await store.fetchFlure()

        expect(store.gemeinden).toHaveLength(3)
        await first
        expect(requestedPaths()).toEqual(['metadata/index.json'])
    })

    it('can be loaded again after a failure without duplicates', async () => {
        const store = useFlurStore()
        vi.mocked(axios.get).mockRejectedValueOnce(new Error('network'))
        await store.fetchFlure()
        expect(store.error).toBeTruthy()
        expect(store.loading).toBe(false)

        await store.fetchFlure()

        expect(store.error).toBeNull()
        expect(store.kreise).toHaveLength(2)
        expect(store.buergermeistereien).toHaveLength(3)
    })
})

describe('global files', () => {
    const cases = [
        { file: 'eigentuemer.json', store: useEigentuemerStore, fetch: () => useEigentuemerStore().fetchEigentuemer(), ids: () => useEigentuemerStore().eigentuemer.map(e => e.gemeindeId) },
        { file: 'bezeichnungen.json', store: useBezeichnungStore, fetch: () => useBezeichnungStore().fetchBezeichnungen(), ids: () => useBezeichnungStore().bezeichnungen.map(b => b.g) },
        { file: 'allparzellen.json', store: useAllParzellenStore, fetch: () => useAllParzellenStore().fetchAllParzellen(), ids: () => useAllParzellenStore().parzellen.map(p => p.gemeindeId) },
    ]

    describe.each(cases)('$file', ({ file, store, fetch, ids }) => {
        it('merges the files of all Kreise and is loaded once', async () => {
            const first = fetch()
            expect(store().loading).toBe(true)
            await Promise.all([first, fetch()])
            await fetch()

            expect([...new Set(ids())].sort()).toEqual(['dortmund', 'hoerde', 'somborn'])
            expect(requestedPaths()).toEqual(['metadata/index.json', `metadata/bochum/${file}`, `metadata/dortmund/${file}`])
        })

        it('stays empty with an error when one Kreis fails', async () => {
            serveFixtures([`dortmund/${file}`])

            await fetch()

            expect(ids()).toEqual([])
            expect(store().error).toBeTruthy()
            expect(store().loading).toBe(false)
        })

        it('requests no file when the index fails', async () => {
            serveFixtures(['index.json'])

            await fetch()

            expect(requestedPaths()).toEqual(['metadata/index.json'])
            expect(store().error).toBeTruthy()
            expect(store().loading).toBe(false)
        })
    })

    it('maps parcels with their Flur and position', async () => {
        await useAllParzellenStore().fetchAllParzellen()

        expect(useAllParzellenStore().parzellen[0]).toMatchObject({ gemeindeId: 'somborn', flur: 1, parzelle: '1', artikel: '21', location: [7.3275, 51.4895] })
    })
})

describe('files per Gemeinde', () => {
    it('loads the Parzellen of a Flur from the folder of its Kreis, waiting for the index', async () => {
        const store = useParzelleStore()
        const request = store.fetchParzellen('somborn', 1)
        expect(store.loading.has('somborn-1')).toBe(true)
        await request

        expect(requestedPaths()).toEqual(['metadata/index.json', 'metadata/bochum/parzellen_somborn_1.json'])
        expect(store.parzellen.get('somborn')?.get(1)?.[0].eigentuemer).toBe('Marre, Johan Röttg. zu Sonborn')
    })

    it('loads Mutterrollen and Häuserbuch with one shared index request', async () => {
        await Promise.all([
            useMutterrolleStore().fetchMutterrollen('hoerde'),
            useHaeuserbuchStore().fetchHaeuserbuch('dortmund'),
        ])

        expect(requestedPaths().sort()).toEqual([
            'metadata/dortmund/haeuserbuch_dortmund.json',
            'metadata/dortmund/mutterrollen_hoerde.json',
            'metadata/index.json',
        ])
        expect(useMutterrolleStore().getMutterrolle('hoerde', '302')?.rows[0].flurstueck).toBe('1')
        expect(useHaeuserbuchStore().getHaeuserbuch('dortmund')?.buildings[0].id).toBe('Adolfstraße_1_229b XI')
    })

    const cases = [
        { name: 'parzelle', store: useParzelleStore, fetch: (g: string) => useParzelleStore().fetchParzellen(g, 1) },
        { name: 'mutterrolle', store: useMutterrolleStore, fetch: (g: string) => useMutterrolleStore().fetchMutterrollen(g) },
        { name: 'haeuserbuch', store: useHaeuserbuchStore, fetch: (g: string) => useHaeuserbuchStore().fetchHaeuserbuch(g) },
    ]

    describe.each(cases)('$name', ({ store, fetch }) => {
        it.each([
            { scenario: 'an unknown Gemeinde', gemeinde: 'xyz', failing: [] },
            { scenario: 'a failed index', gemeinde: 'somborn', failing: ['index.json'] },
        ])('requests no file for $scenario', async ({ gemeinde, failing }) => {
            serveFixtures(failing)

            await fetch(gemeinde)

            expect(requestedPaths()).toEqual(['metadata/index.json'])
            expect(store().error).toBeTruthy()
            expect(store().loading.size).toBe(0)
        })
    })
})
