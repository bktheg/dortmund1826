import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import axios from 'axios'
import { useEigentuemerStore } from './eigentuemerStore'

vi.mock('axios', () => ({
    default: { get: vi.fn() }
}))

const index = { k: [], b: [], g: [], f: [], s: [{ k: 'k1', p: 'metadata/k1/' }] }

describe('eigentuemerStore', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
        vi.clearAllMocks()
    })

    it('orders by Gemeinde id, then by name with nameless entries first', async () => {
        const owners = {
            b: [{ id: '1', n: 'Zander' }, { id: '2', n: 'Özdemir' }, { id: '3', n: 'Meier' }, { id: '4' }],
            a: [{ id: '5', n: 'Abel' }],
        }
        vi.mocked(axios.get).mockImplementation((url: string) =>
            Promise.resolve({ data: url.includes('index.json') ? index : owners }))

        const store = useEigentuemerStore()
        await store.fetchEigentuemer()

        expect(store.eigentuemer.map(e => e.id)).toEqual(['5', '4', '3', '2', '1'])
    })
})
