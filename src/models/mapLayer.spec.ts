import { describe, it, expect, beforeEach, vi } from 'vitest'
import { WmsLayer, VectorLayer, StaticLayer, ALWAYS_OFF } from './mapLayer'

function makeMockMap(existingLayers: string[] = [], existingStyleLayers: Record<string, any> = {}) {
    const layerIds = new Set(existingLayers)
    return {
        addSource: vi.fn(),
        addLayer: vi.fn((def: any) => { layerIds.add(def.id) }),
        moveLayer: vi.fn(),
        removeLayer: vi.fn(),
        getLayer: vi.fn((id: string) => layerIds.has(id) ? { id } : null),
        getSource: vi.fn(() => ({ minzoom: 12, maxzoom: 24 })),
        setLayoutProperty: vi.fn(),
        setPaintProperty: vi.fn(),
        style: { _layers: existingStyleLayers },
    }
}

describe('WmsLayer', () => {
    let layer: WmsLayer
    let map: ReturnType<typeof makeMockMap>

    beforeEach(() => {
        layer = new WmsLayer('uraufnahme', 'Uraufnahme', 'https://example.com/wms', 12.5, 24, 'Geobasis NRW')
        map = makeMockMap()
    })

    it('addToMap registers a raster source', () => {
        layer.addToMap(map)
        expect(map.addSource).toHaveBeenCalledOnce()
        expect(map.addSource).toHaveBeenCalledWith('wms-uraufnahme-source', expect.objectContaining({
            type: 'raster',
            tiles: ['https://example.com/wms'],
        }))
    })

    it('show adds the layer and moves it to the top without an anchor', () => {
        layer.show(map)
        expect(map.addLayer).toHaveBeenCalledOnce()
        expect(map.addLayer).toHaveBeenCalledWith(expect.objectContaining({ id: 'wms-uraufnahme-layer', type: 'raster' }))
        expect(map.moveLayer).toHaveBeenCalledWith('wms-uraufnahme-layer', undefined)
    })

    it('show respects a custom belowLayerId', () => {
        layer.show(map, 'some-anchor')
        expect(map.moveLayer).toHaveBeenCalledWith('wms-uraufnahme-layer', 'some-anchor')
    })

    it('show is idempotent — addLayer not called when layer already exists', () => {
        map = makeMockMap(['wms-uraufnahme-layer'])
        layer.show(map)
        expect(map.addLayer).not.toHaveBeenCalled()
        expect(map.moveLayer).not.toHaveBeenCalled()
    })

    it('hide removes the layer when it exists', () => {
        map = makeMockMap(['wms-uraufnahme-layer'])
        layer.hide(map)
        expect(map.removeLayer).toHaveBeenCalledWith('wms-uraufnahme-layer')
    })

    it('hide is a no-op when layer does not exist', () => {
        layer.hide(map)
        expect(map.removeLayer).not.toHaveBeenCalled()
    })

    it('getAnchorId returns the wms layer id', () => {
        expect(layer.getAnchorId()).toBe('wms-uraufnahme-layer')
    })

    it('reposition calls moveLayer when layer exists', () => {
        map = makeMockMap(['wms-uraufnahme-layer'])
        layer.reposition(map, 'some-anchor')
        expect(map.moveLayer).toHaveBeenCalledWith('wms-uraufnahme-layer', 'some-anchor')
    })

    it('reposition is a no-op when layer does not exist', () => {
        layer.reposition(map, 'some-anchor')
        expect(map.moveLayer).not.toHaveBeenCalled()
    })

    it('addToMap with null map is a no-op', () => {
        expect(() => layer.addToMap(null)).not.toThrow()
    })

    it('setEmphasis never touches paint — raster tiles must not ghost when stacked below another layer', () => {
        map = makeMockMap(['wms-uraufnahme-layer'])
        layer.setEmphasis(map, false)
        layer.setEmphasis(map, true)
        expect(map.setPaintProperty).not.toHaveBeenCalled()
    })
})

describe('VectorLayer', () => {
    const layerDefs = [
        { id: 'poly', 'source-layer': 'areas', type: 'fill', paint: {} },
        { id: 'line', 'source-layer': 'areas', type: 'line', paint: {} },
    ]
    let layer: VectorLayer
    let map: ReturnType<typeof makeMockMap>

    beforeEach(() => {
        layer = new VectorLayer('do1914', 'Dortmund 1914', 'https://example.com/tiles.json', 3, 19, '', JSON.parse(JSON.stringify(layerDefs)))
        map = makeMockMap()
    })

    it('addToMap registers a vector source', () => {
        layer.addToMap(map)
        expect(map.addSource).toHaveBeenCalledWith('do1914', expect.objectContaining({ type: 'vector' }))
    })

    describe('images', () => {
        const hatchDefs = [
            { id: 'hatch', 'source-layer': 'areas', type: 'fill', paint: { 'fill-color': '#d55555', 'fill-opacity': 1, 'fill-pattern': 'hatch-img' } },
        ]
        const image = { width: 1, height: 1 } as ImageData
        let hatchLayer: VectorLayer

        beforeEach(() => {
            hatchLayer = new VectorLayer('do1610', 'Dortmund 1610', 'https://example.com/tiles.json', 3, 19, '', JSON.parse(JSON.stringify(hatchDefs)), undefined, { 'hatch-img': () => image })
        })

        it('addToMap registers images that are not yet on the map', () => {
            const imgMap = { ...makeMockMap(), hasImage: vi.fn(() => false), addImage: vi.fn() }
            hatchLayer.addToMap(imgMap)
            expect(imgMap.addImage).toHaveBeenCalledWith('hatch-img', image)
        })

        it('addToMap does not re-register an existing image', () => {
            const imgMap = { ...makeMockMap(), hasImage: vi.fn(() => true), addImage: vi.fn() }
            hatchLayer.addToMap(imgMap)
            expect(imgMap.addImage).not.toHaveBeenCalled()
        })

        it('setEmphasis drops fill-pattern when ghosted and restores it when emphasized', () => {
            const id = hatchLayer.layerDefinitions[0].id
            const setPaint = vi.fn()
            const emphMap = { ...makeMockMap(), getLayer: vi.fn(() => ({})), setPaintProperty: setPaint }
            hatchLayer.setEmphasis(emphMap, false)
            expect(setPaint).toHaveBeenCalledWith(id, 'fill-pattern', undefined)
            hatchLayer.setEmphasis(emphMap, true)
            expect(setPaint).toHaveBeenCalledWith(id, 'fill-pattern', 'hatch-img')
        })
    })

    it('setEmphasis restores the declared text-opacity (or resets to default) instead of forcing 1', () => {
        const fade = ['interpolate', ['linear'], ['zoom'], 11, 0, 12, 0.4]
        const sym = new VectorLayer('sym', 'Sym', 'u', 0, 24, '', [
            { id: 'fading', type: 'symbol', 'source-layer': 's', paint: { 'text-opacity': fade } },
            { id: 'plain', type: 'symbol', 'source-layer': 's' },
        ])
        const setPaint = vi.fn()
        const m = { ...makeMockMap(), getLayer: vi.fn(() => ({})), setPaintProperty: setPaint }
        sym.setEmphasis(m, true)
        expect(setPaint).toHaveBeenCalledWith('sym-fading-0', 'text-opacity', fade)
        expect(setPaint).toHaveBeenCalledWith('sym-plain-1', 'text-opacity', undefined)
    })

    it('constructor prefixes sub-layer ids with the layer id', () => {
        expect(layer.layerDefinitions[0].id).toBe('do1914-poly-0')
        expect(layer.layerDefinitions[1].id).toBe('do1914-line-1')
    })

    it('constructor sets source to layer id on all definitions', () => {
        for (const def of layer.layerDefinitions) {
            expect(def.source).toBe('do1914')
        }
    })

    it('show adds and moves all sub-layers', () => {
        layer.show(map)
        expect(map.addLayer).toHaveBeenCalledTimes(2)
        expect(map.moveLayer).toHaveBeenCalledTimes(2)
        expect(map.moveLayer).toHaveBeenNthCalledWith(1, 'do1914-poly-0', undefined)
        expect(map.moveLayer).toHaveBeenNthCalledWith(2, 'do1914-line-1', 'do1914-poly-0')
    })

    it('show skips sub-layers that already exist', () => {
        map = makeMockMap(['do1914-poly-0'])
        layer.show(map)
        expect(map.addLayer).toHaveBeenCalledTimes(1)
        expect(map.addLayer).toHaveBeenCalledWith(expect.objectContaining({ id: 'do1914-line-1' }))
    })

    it('show places a newly-added sub-layer below its existing predecessor (partial re-show)', () => {
        map = makeMockMap(['do1914-poly-0'])
        layer.show(map)
        expect(map.moveLayer).toHaveBeenCalledWith('do1914-line-1', 'do1914-poly-0')
    })

    it('hide removes all sub-layers that exist', () => {
        map = makeMockMap(['do1914-poly-0', 'do1914-line-1'])
        layer.hide(map)
        expect(map.removeLayer).toHaveBeenCalledTimes(2)
        expect(map.removeLayer).toHaveBeenCalledWith('do1914-poly-0')
        expect(map.removeLayer).toHaveBeenCalledWith('do1914-line-1')
    })

    it('hide skips sub-layers that do not exist', () => {
        map = makeMockMap(['do1914-poly-0'])
        layer.hide(map)
        expect(map.removeLayer).toHaveBeenCalledTimes(1)
        expect(map.removeLayer).toHaveBeenCalledWith('do1914-poly-0')
        expect(map.removeLayer).not.toHaveBeenCalledWith('do1914-line-1')
    })

    it('getAnchorId returns the last sub-layer id', () => {
        expect(layer.getAnchorId()).toBe('do1914-line-1')
    })

    it('reposition calls moveLayer for each sub-layer in definition order', () => {
        map = makeMockMap(['do1914-poly-0', 'do1914-line-1'])
        layer.reposition(map, 'some-anchor')
        expect(map.moveLayer).toHaveBeenCalledTimes(2)
        expect(map.moveLayer).toHaveBeenNthCalledWith(1, 'do1914-poly-0', 'some-anchor')
        expect(map.moveLayer).toHaveBeenNthCalledWith(2, 'do1914-line-1', 'do1914-poly-0')
    })

    it('reposition skips sub-layers that do not exist', () => {
        map = makeMockMap(['do1914-poly-0'])
        layer.reposition(map, 'some-anchor')
        expect(map.moveLayer).toHaveBeenCalledTimes(1)
        expect(map.moveLayer).toHaveBeenCalledWith('do1914-poly-0', 'some-anchor')
    })

    it('reposition does not advance anchor past absent sub-layers', () => {
        // only sub-layer[1] exists — sub-layer[0] is absent and must not pollute the anchor
        map = makeMockMap(['do1914-line-1'])
        layer.reposition(map, 'some-anchor')
        expect(map.moveLayer).toHaveBeenCalledTimes(1)
        expect(map.moveLayer).toHaveBeenCalledWith('do1914-line-1', 'some-anchor')
    })
})

describe('StaticLayer — 1826 (kataster prefix)', () => {
    const mockStyleLayers = {
        'kataster-areas': {},
        'kataster-areas-fill': {},
        'kataster-gemeindegrenzen': {},
        'Kataster-Gebaeude': {},
        'roads': {},
    }

    let layer: StaticLayer
    let map: ReturnType<typeof makeMockMap>

    beforeEach(() => {
        layer = new StaticLayer('1826', '1826', 0, 24, (id) => id.startsWith('kataster-'))
        map = makeMockMap([], mockStyleLayers)
    })

    it('show calls setLayoutProperty visible for matching layers', () => {
        layer.show(map)
        expect(map.setLayoutProperty).toHaveBeenCalledWith('kataster-areas', 'visibility', 'visible')
        expect(map.setLayoutProperty).toHaveBeenCalledWith('kataster-areas-fill', 'visibility', 'visible')
        expect(map.setLayoutProperty).toHaveBeenCalledWith('kataster-gemeindegrenzen', 'visibility', 'visible')
    })

    it('condition is evaluated on the lowercased key — mixed-case kataster layers match', () => {
        layer.show(map)
        const calls: string[] = map.setLayoutProperty.mock.calls.map((c: any[]) => c[0])
        // 'Kataster-Gebaeude'.toLowerCase() = 'kataster-gebaeude' → starts with 'kataster-' → MATCHES
        expect(calls).toContain('Kataster-Gebaeude')
    })

    it('show does not affect non-matching layers', () => {
        layer.show(map)
        const calls: string[] = map.setLayoutProperty.mock.calls.map((c: any[]) => c[0])
        expect(calls).not.toContain('roads')
    })

    it('hide calls setLayoutProperty none for matching layers', () => {
        layer.hide(map)
        expect(map.setLayoutProperty).toHaveBeenCalledWith('kataster-areas', 'visibility', 'none')
        expect(map.setLayoutProperty).toHaveBeenCalledWith('kataster-areas-fill', 'visibility', 'none')
    })

    it('addToMap is a no-op', () => {
        expect(() => layer.addToMap(map)).not.toThrow()
        expect(map.addSource).not.toHaveBeenCalled()
        expect(map.addLayer).not.toHaveBeenCalled()
    })

    it('show with null map is a no-op', () => {
        expect(() => layer.show(null)).not.toThrow()
    })

    it('getAnchorId returns undefined', () => {
        expect(layer.getAnchorId()).toBeUndefined()
    })

    it('reposition is a no-op — does not call moveLayer', () => {
        layer.reposition(map, 'some-anchor')
        expect(map.moveLayer).not.toHaveBeenCalled()
    })
})

describe('StaticLayer — sortable reposition', () => {
    const mockStyleLayers = {
        'roads': {},
        'kataster-areas': {},
        'kataster-gemeindegrenzen': {},
        'Kataster-Kulturarten': {},
        'Kataster-Orte': {},
        'post-kataster-label': {},
    }

    let layer: StaticLayer
    let map: ReturnType<typeof makeMockMap>

    beforeEach(() => {
        layer = new StaticLayer('1826', '1826', 0, 24, (id) => id.startsWith('kataster-'), undefined, true)
        map = makeMockMap([], mockStyleLayers)
    })

    it('reposition does not call moveLayer — kataster layers are never moved', () => {
        layer.reposition(map, 'some-anchor')
        expect(map.moveLayer).not.toHaveBeenCalled()
    })

    it('reposition caches the floor anchor (first matching style layer)', () => {
        layer.reposition(map, 'some-anchor')
        expect(layer.getAnchorId()).toBe('kataster-areas')
    })

    it('reposition is a no-op and getAnchorId stays undefined when no style layers match', () => {
        const mapNoKataster = makeMockMap([], { 'roads': {} })
        layer.reposition(mapNoKataster, 'some-anchor')
        expect(mapNoKataster.moveLayer).not.toHaveBeenCalled()
        expect(layer.getAnchorId()).toBeUndefined()
    })

    it('sortable=false StaticLayer reposition is a no-op even when style layers match', () => {
        const nonSortable = new StaticLayer('heute', 'Heute', 0, 24, (id) => !id.startsWith('kataster-'))
        nonSortable.reposition(map, 'some-anchor')
        expect(map.moveLayer).not.toHaveBeenCalled()
    })

    it('getFloorAnchor returns the first (lowest) matching style layer', () => {
        expect(layer.getFloorAnchor(map)).toBe('kataster-areas')
    })

    it('getFloorAnchor returns undefined when no style layers match', () => {
        const mapNoKataster = makeMockMap([], { 'roads': {} })
        expect(layer.getFloorAnchor(mapNoKataster)).toBeUndefined()
    })

    it('getCeilingAnchor returns the layer immediately above the last matching style layer', () => {
        expect(layer.getCeilingAnchor(map)).toBe('post-kataster-label')
    })

    it('getCeilingAnchor returns undefined when the kataster block is at the top of the style', () => {
        const mapKatasterAtTop = makeMockMap([], {
            'roads': {},
            'kataster-areas': {},
            'Kataster-Orte': {},
        })
        expect(layer.getCeilingAnchor(mapKatasterAtTop)).toBeUndefined()
    })

    it('getCeilingAnchor ignores runtime vector/wms layers added after the kataster block', () => {
        const mapRuntime = makeMockMap([], {
            'kataster-areas': {},
            'Kataster-Orte': {},
            'vector-osm-labels-0': {},
            'wms-uraufnahme-layer': {},
        })
        expect(layer.getCeilingAnchor(mapRuntime)).toBeUndefined()
    })
})

describe('StaticLayer — alwaysOff guard', () => {
    it('show skips alwaysOff entries even when they match the condition', () => {
        // Heute condition matches anything non-kataster/non-wms, which includes ALWAYS_OFF entries
        const heuteLayer = new StaticLayer('heute', 'Heute', 0, 24,
            (id) => !id.startsWith('kataster-') && !id.startsWith('wms-'))
        const mockStyleLayers: Record<string, any> = {
            'roads': {},
            [ALWAYS_OFF[0]]: {},   // 'country-label' — matches Heute condition but is alwaysOff
        }
        const map = makeMockMap([], mockStyleLayers)
        heuteLayer.show(map)
        const calls: string[] = map.setLayoutProperty.mock.calls.map((c: any[]) => c[0])
        expect(calls).toContain('roads')
        expect(calls).not.toContain(ALWAYS_OFF[0])
    })

    it('hide skips alwaysOff entries even when they match the condition', () => {
        const heuteLayer = new StaticLayer('heute', 'Heute', 0, 24,
            (id) => !id.startsWith('kataster-') && !id.startsWith('wms-'))
        const mockStyleLayers: Record<string, any> = {
            'roads': {},
            [ALWAYS_OFF[0]]: {},
        }
        const map = makeMockMap([], mockStyleLayers)
        heuteLayer.hide(map)
        const calls: string[] = map.setLayoutProperty.mock.calls.map((c: any[]) => c[0])
        expect(calls).toContain('roads')
        expect(calls).not.toContain(ALWAYS_OFF[0])
    })
})

describe('VectorLayer.getExtentCamera', () => {
    const bounds = [7.4, 51.4, 7.6, 51.6]
    const makeLayer = () => new VectorLayer('v', 'V', 'u', 10, 18, '', [])
    const mapWith = (zoom: number | null, src: any = { bounds }) => ({
        getSource: () => src,
        cameraForBounds: vi.fn(() => zoom == null ? undefined : { center: { lng: 7.5, lat: 51.5 }, zoom }),
    })

    it('returns the framing camera when its zoom is within min/max', () => {
        const map = mapWith(12)
        expect(makeLayer().getExtentCamera(map)).toEqual({ center: [7.5, 51.5], zoom: 12 })
        expect(map.cameraForBounds).toHaveBeenCalledWith([[7.4, 51.4], [7.6, 51.6]], expect.anything())
    })

    it('is unavailable when the framing zoom is below minZoom or above maxZoom', () => {
        expect(makeLayer().getExtentCamera(mapWith(9))).toBeNull()
        expect(makeLayer().getExtentCamera(mapWith(19))).toBeNull()
    })

    it('is unavailable without bounds or camera', () => {
        expect(makeLayer().getExtentCamera(mapWith(12, {}))).toBeNull()
        expect(makeLayer().getExtentCamera(mapWith(null))).toBeNull()
        expect(makeLayer().getExtentCamera(null)).toBeNull()
    })

    it('WMS and static layers never offer zoom-to-extent', () => {
        expect(new WmsLayer('w', 'W', 'u', 0, 24, '').getExtentCamera(mapWith(12))).toBeNull()
    })
})
