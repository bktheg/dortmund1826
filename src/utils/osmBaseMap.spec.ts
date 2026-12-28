import { describe, it, expect, afterEach, vi } from 'vitest'
import { createOsmLayer, OSM_LAYER_ID, DEFAULT_OSM_TILEJSON_URL } from './osmBaseMap'

describe('createOsmLayer', () => {
    afterEach(() => vi.unstubAllEnvs())

    it('is a separate sortable vector layer named Heute with the default TileJSON url', () => {
        const layer = createOsmLayer()
        expect(layer.id).toBe(OSM_LAYER_ID)
        expect(layer.name).toBe('Heute')
        expect(layer.sortable).toBe(true)
        expect(layer.url).toBe(DEFAULT_OSM_TILEJSON_URL)
    })

    it('honours the env override of the TileJSON url', () => {
        vi.stubEnv('VITE_OSM_VECTOR_TILEJSON_URL', 'https://example.test/tj.json')
        expect(createOsmLayer().url).toBe('https://example.test/tj.json')
    })

    it('adds the source by TileJSON url only and namespaces every style layer', () => {
        const map = { addSource: vi.fn(), hasImage: vi.fn() }
        const layer = createOsmLayer()
        layer.addToMap(map)
        expect(map.addSource).toHaveBeenCalledWith(OSM_LAYER_ID, { type: 'vector', url: DEFAULT_OSM_TILEJSON_URL })
        layer.layerDefinitions.forEach(d => {
            expect(d.id.startsWith(OSM_LAYER_ID + '-')).toBe(true)
            expect(d.source).toBe(OSM_LAYER_ID)
        })
    })
})
