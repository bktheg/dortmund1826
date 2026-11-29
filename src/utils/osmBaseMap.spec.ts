import { describe, it, expect, afterEach, vi } from 'vitest'
import { applyOsmBaseMap, OSM_SOURCE_ID, DEFAULT_OSM_TILEJSON_URL } from './osmBaseMap'

function fakeMap(ids: string[]) {
    const layers: Record<string, any> = {}
    ids.forEach(id => layers[id] = { id })
    const order = [...ids]
    return {
        style: { _layers: layers },
        sources: {} as Record<string, any>,
        order,
        removeLayer(id: string) { delete layers[id]; order.splice(order.indexOf(id), 1) },
        addSource(id: string, spec: any) { this.sources[id] = spec },
        addLayer(layer: any, before?: string) {
            layers[layer.id] = layer
            order.splice(before ? order.indexOf(before) : order.length, 0, layer.id)
        },
    }
}

describe('applyOsmBaseMap', () => {
    afterEach(() => vi.unstubAllEnvs())

    it('removes non-kataster layers, keeps kataster ones (case-insensitive)', () => {
        const map = fakeMap(['road', 'water', 'kataster-a', 'Kataster-b', 'label'])
        applyOsmBaseMap(map)
        const left = Object.keys(map.style._layers).filter(id => !id.startsWith('osm-'))
        expect(left.sort()).toEqual(['Kataster-b', 'kataster-a'])
    })

    it('adds the source with the default TileJSON url and an env override', () => {
        const map = fakeMap(['kataster-a'])
        applyOsmBaseMap(map)
        expect(map.sources[OSM_SOURCE_ID]).toEqual({ type: 'vector', url: DEFAULT_OSM_TILEJSON_URL })

        vi.stubEnv('VITE_OSM_VECTOR_TILEJSON_URL', 'https://example.test/tj.json')
        const map2 = fakeMap(['kataster-a'])
        applyOsmBaseMap(map2)
        expect(map2.sources[OSM_SOURCE_ID].url).toBe('https://example.test/tj.json')
    })

    it('inserts all osm-* layers before the first kataster layer', () => {
        const map = fakeMap(['road', 'kataster-a', 'Kataster-b'])
        applyOsmBaseMap(map)
        const firstKataster = map.order.indexOf('kataster-a')
        const osm = map.order.filter(id => id.startsWith('osm-'))
        expect(osm.length).toBeGreaterThan(5)
        osm.forEach(id => expect(map.order.indexOf(id)).toBeLessThan(firstKataster))
        expect(map.order.slice(firstKataster)).toEqual(['kataster-a', 'Kataster-b'])
    })
})
