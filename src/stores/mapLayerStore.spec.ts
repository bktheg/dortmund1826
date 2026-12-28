import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useMapLayerStore, URKATASTER_TILEJSON_PATH } from './mapLayerStore'
import { WmsLayer, VectorLayer, StaticLayer } from '@/models/mapLayer'
import { decodeAddressParam } from '@/utils/buildingAddresses'
import { URKATASTER_LAYER_ID } from '@/stores/urkatasterLayerStyles'

const GRENZEN = URKATASTER_LAYER_ID + '-grenzen'
const EIGENTUEMER = URKATASTER_LAYER_ID + '-eigentuemer'

function makeMockMap() {
    return {
        addSource: vi.fn(),
        addLayer: vi.fn(),
        moveLayer: vi.fn(),
        removeLayer: vi.fn(),
        getLayer: vi.fn(() => null),
        getSource: vi.fn(() => ({ minzoom: 12, maxzoom: 24 })),
        setLayoutProperty: vi.fn(),
        style: { _layers: {} },
    }
}

describe('mapLayerStore', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
    })

    describe('initLayers', () => {
        it('populates layers in display order', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            const ids = store.layers.map(l => l.id)
            expect(ids).toEqual(['vector-do1610', URKATASTER_LAYER_ID, GRENZEN, EIGENTUEMER, 'uraufnahme', 'neuaufnahme', 'vector-do1914', 'vector-osm'])
        })

        it('includes a non-interactive vector-do1610 layer', () => {
            const store = useMapLayerStore()
            store.initLayers('http://localhost:8080')
            const layer = store.layers.find(l => l.id === 'vector-do1610')!
            expect(layer.name).toBe('Dortmund 1610')
            expect(layer.hoverDescriptor).toBeUndefined()
        })

        it('includes vector-do1914 when serverUrl is non-empty', () => {
            const store = useMapLayerStore()
            store.initLayers('http://localhost:8080')
            const ids = store.layers.map(l => l.id)
            expect(ids).toContain('vector-do1914')
            expect(ids.indexOf('vector-do1914')).toBeLessThan(ids.indexOf('vector-osm'))
        })

        it('serves vector-do1610 labels from the dedicated do1610_labels point layer', () => {
            const store = useMapLayerStore()
            store.initLayers('http://localhost:8080')
            const layer = store.layers.find(l => l.id === 'vector-do1610') as VectorLayer
            expect(layer.url).toBe('http://localhost:8080/tilesets/do1610,do1610_labels/tilejson.json')
            const symbols = layer.layerDefinitions.filter(d => d.type === 'symbol')
            expect(symbols.length).toBeGreaterThan(0)
            expect(symbols.every(d => d['source-layer'] === 'do1610_labels')).toBe(true)
            expect(layer.layerDefinitions.filter(d => d.type !== 'symbol').every(d => d['source-layer'] === 'do1610')).toBe(true)
        })

        it('lists vector-do1610 first so the list is ordered chronologically', () => {
            const store = useMapLayerStore()
            store.initLayers('http://localhost:8080')
            expect(store.layers[0].id).toBe('vector-do1610')
        })

        it('includes vector-do1914 when serverUrl is empty', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            expect(store.layers.map(l => l.id)).toContain('vector-do1914')
        })

        it('uraufnahme is a WmsLayer', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            expect(store.layers.find(l => l.id === 'uraufnahme')).toBeInstanceOf(WmsLayer)
        })

        it('vector-do1914 is a VectorLayer', () => {
            const store = useMapLayerStore()
            store.initLayers('http://localhost:8080')
            expect(store.layers.find(l => l.id === 'vector-do1914')).toBeInstanceOf(VectorLayer)
        })

        it('WMS layers start with visible=false', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            expect(store.layers.find(l => l.id === 'uraufnahme')?.visible).toBe(false)
        })
    })

    describe('vector-urkataster', () => {
        function init() {
            const store = useMapLayerStore()
            store.initLayers('http://localhost:9000')
            return store
        }

        it('is a sortable VectorLayer on the data-preview tilejson, on by default', () => {
            const layer = init().layers.find(l => l.id === URKATASTER_LAYER_ID) as VectorLayer
            expect(layer).toBeInstanceOf(VectorLayer)
            expect(layer.name).toBe('1826')
            expect(layer.sortable).toBe(true)
            expect(layer.visible).toBe(true)
            expect(layer.url).toBe('http://localhost:9000/tilejson.json')
            expect(layer.tileJsonDefinesSource).toBe(true)
        })

        it('uses the deployed tileset without a server url', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            const layer = store.layers.find(l => l.id === URKATASTER_LAYER_ID) as VectorLayer
            expect(layer.url).toBe(URKATASTER_TILEJSON_PATH)
            expect(URKATASTER_TILEJSON_PATH).toBe('/tilesets/kataster1826/tilejson.json')
        })

        it('hover targets its own source', () => {
            const d = init().layers.find(l => l.id === URKATASTER_LAYER_ID)!.hoverDescriptor!
            expect(d.source).toBe(URKATASTER_LAYER_ID)
            expect(d.sourceLayer).toBe('kataster_areas_1826v2')
            expect(d.buildClickRoute({ properties: { gemeinde: 'g', flur: 2, flurstueck: '7' } }))
                .toEqual({ name: 'parzelle', params: { gemeinde: 'g', flur: 2, nr: '7' } })
        })

        it('grenzen matches only the border style layers of the vector layer', () => {
            const grenzen = init().layers.find(l => l.id === GRENZEN) as StaticLayer
            expect(grenzen.parentId).toBe(URKATASTER_LAYER_ID)
            const p = URKATASTER_LAYER_ID + '-kataster-'
            expect(grenzen.condition(p + 'gemeindegrenzen-5')).toBe(true)
            expect(grenzen.condition(p + 'buergermeistereien-label -2')).toBe(true)
            expect(grenzen.condition(p + 'kreise-1')).toBe(true)
            expect(grenzen.condition(p + 'gebaeude-3')).toBe(false)
        })

        it('showVisibleLayers adds 1826 and Heute top-down and applies the child checkboxes', () => {
            const store = init()
            const grenzen = store.layers.find(l => l.id === GRENZEN)!
            grenzen.visible = false
            const hideSpy = vi.spyOn(grenzen, 'hide')
            const layer = store.layers.find(l => l.id === URKATASTER_LAYER_ID)!
            const heute = store.layers.find(l => l.id === 'vector-osm')!
            const show1826 = vi.spyOn(layer, 'show')
            const showHeute = vi.spyOn(heute, 'show')
            const map = makeMockMap()
            store.showVisibleLayers(map)
            expect(show1826).toHaveBeenCalledWith(map, undefined)
            expect(showHeute).toHaveBeenCalledWith(map, layer.getAnchorId())
            expect(hideSpy).toHaveBeenCalledOnce()
        })

        it('showVisibleLayers leaves out a layer unchecked before the map was loaded', () => {
            const store = init()
            const layer = store.layers.find(l => l.id === URKATASTER_LAYER_ID)!
            layer.visible = false
            const show = vi.spyOn(layer, 'show')
            store.showVisibleLayers(makeMockMap())
            expect(show).not.toHaveBeenCalled()
        })

        it('enabling the layer re-applies the grenzen state', () => {
            const store = init()
            const grenzen = store.layers.find(l => l.id === GRENZEN)!
            grenzen.visible = false
            store.layers.find(l => l.id === URKATASTER_LAYER_ID)!.visible = false
            const hideSpy = vi.spyOn(grenzen, 'hide')
            store.enableLayer(URKATASTER_LAYER_ID, makeMockMap())
            expect(hideSpy).toHaveBeenCalledOnce()
        })

        it('eigentuemer is off by default, disabled below zoom 15 and swaps the area fill to ownerColor', () => {
            const store = init()
            const vec = store.layers.find(l => l.id === URKATASTER_LAYER_ID) as VectorLayer
            const owner = store.layers.find(l => l.id === EIGENTUEMER)!
            expect(owner.parentId).toBe(URKATASTER_LAYER_ID)
            expect(owner.visible).toBe(false)
            expect(owner.minZoom).toBe(15)
            const area = vec.layerDefinitions.find(d => /^vector-urkataster-Kataster-Kulturarten-\d+$/.test(d.id))!
            const pattern = vec.layerDefinitions.find(d => /^vector-urkataster-Kataster-Kulturarten-Pattern-\d+$/.test(d.id))!
            const original = area.paint['fill-color']
            const map = { getLayer: () => ({}), setPaintProperty: vi.fn(), setFilter: vi.fn() }
            owner.show(map)
            expect(JSON.stringify(area.paint['fill-color'])).toContain('ownerColor')
            expect(map.setPaintProperty).toHaveBeenCalledWith(area.id, 'fill-color', area.paint['fill-color'])
            expect(JSON.stringify(pattern.filter)).toContain('ownerColor')
            expect(map.setFilter).toHaveBeenCalledWith(pattern.id, pattern.filter)
            owner.hide(map)
            expect(area.paint['fill-color']).toBe(original)
            expect(JSON.stringify(pattern.filter)).not.toContain('ownerColor')
        })

        it('layers are shown below the visible 1826 layer', () => {
            const store = init()
            const layer = store.layers.find(l => l.id === 'uraufnahme')!
            layer.visible = true
            const showSpy = vi.spyOn(layer, 'show')
            store.toggleLayer('uraufnahme', makeMockMap())
            expect(showSpy).toHaveBeenCalledWith(expect.anything(), store.layers.find(l => l.id === URKATASTER_LAYER_ID)!.getAnchorId())
        })
    })

    describe('vector-do1914 buildClickRoute', () => {
        function buildRoute(properties: Record<string, unknown>) {
            const store = useMapLayerStore()
            store.initLayers('http://localhost:8080')
            const layer = store.layers.find(l => l.id === 'vector-do1914')
            return layer!.hoverDescriptor!.buildClickRoute!({ properties })
        }

        it('encodes all addresses from the feature addr property into the route param', () => {
            // base64 of [{"s":"Rheinischestraße","h":"60 2/2"},{"s":"Südwall","h":"7"}]
            const addr = Buffer.from(
                JSON.stringify([{ s: 'Rheinischestraße', h: '60 2/2' }, { s: 'Südwall', h: '7' }]),
            ).toString('base64')

            const route = buildRoute({ addr })

            expect(route?.name).toBe('layer-details')
            expect(route?.params?.layername).toBe('vector-do1914')
            expect(decodeAddressParam(route?.params?.addr as string)).toEqual([
                { strasse: 'Rheinischestraße', hnr: '60 2/2' },
                { strasse: 'Südwall', hnr: '7' },
            ])
        })

        it('falls back to legacy street/hnr when the feature has no addr property', () => {
            const route = buildRoute({ street: 'Südwall', hnr: '7' })

            expect(decodeAddressParam(route?.params?.addr as string)).toEqual([
                { strasse: 'Südwall', hnr: '7' },
            ])
        })
    })

    describe('vector-do1914 flaechenf hover descriptor', () => {
        function extra() {
            const store = useMapLayerStore()
            store.initLayers('http://localhost:8080')
            const layer = store.layers.find(l => l.id === 'vector-do1914')!
            return { layer, descriptor: layer.extraHoverDescriptors![0] }
        }

        it('targets flaechenf features that carry addr', () => {
            const { descriptor } = extra()
            expect(descriptor.sourceLayer).toBe('flaechenf')
            expect(descriptor.hitFilter).toEqual(['has', 'addr'])
        })

        it('builds the same click route as gebaeudef', () => {
            const { layer, descriptor } = extra()
            const addr = Buffer.from(JSON.stringify([{ s: 'Südwall', h: '7' }])).toString('base64')
            const feature = { properties: { addr } }
            expect(descriptor.buildClickRoute(feature)).toEqual(layer.hoverDescriptor!.buildClickRoute(feature))
        })

        it('highlights flaechenf features with the same addr', () => {
            const { descriptor } = extra()
            const filter = (descriptor.highlight as any).buildFilter({ properties: { addr: 'abc' } })
            expect(filter).toEqual(['==', ['get', 'addr'], 'abc'])
        })
    })

    describe('addAllToMap', () => {
        it('calls addToMap on every layer', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            const map = { ...makeMockMap(), hasImage: vi.fn(() => true), addImage: vi.fn() }
            store.addAllToMap(map)
            // StaticLayer.addToMap is a no-op; WMS and vector layers call addSource
            expect(map.addSource).toHaveBeenCalledTimes(6) // do1610 + urkataster + uraufnahme + neuaufnahme + do1914 + osm
        })
    })

    describe('toggleLayer', () => {
        it('calls show when layer.visible is true', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            const map = makeMockMap()
            const layer = store.layers.find(l => l.id === 'uraufnahme')!
            layer.visible = true
            const showSpy = vi.spyOn(layer, 'show')
            store.toggleLayer('uraufnahme', map)
            expect(showSpy).toHaveBeenCalledOnce()
        })

        it('calls hide when layer.visible is false', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            const map = makeMockMap()
            const layer = store.layers.find(l => l.id === 'uraufnahme')!
            layer.visible = false
            const hideSpy = vi.spyOn(layer, 'hide')
            store.toggleLayer('uraufnahme', map)
            expect(hideSpy).toHaveBeenCalledOnce()
        })

        it('toggling 1826 off also re-applies the grenzen state', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            const map = makeMockMap()
            const grenzen = store.layers.find(l => l.id === GRENZEN)!
            grenzen.visible = true
            const grenzenShowSpy = vi.spyOn(grenzen, 'show')
            const layer1826 = store.layers.find(l => l.id === URKATASTER_LAYER_ID)!
            layer1826.visible = false
            store.toggleLayer(URKATASTER_LAYER_ID, map)
            // grenzen.visible=true → grenzen.show() must be called
            expect(grenzenShowSpy).toHaveBeenCalledOnce()
        })

        it('toggling 1826 on re-applies grenzen as hidden when grenzen.visible=false', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            const map = makeMockMap()
            const grenzen = store.layers.find(l => l.id === GRENZEN)!
            grenzen.visible = false
            const grenzenHideSpy = vi.spyOn(grenzen, 'hide')
            const layer1826 = store.layers.find(l => l.id === URKATASTER_LAYER_ID)!
            layer1826.visible = true
            store.toggleLayer(URKATASTER_LAYER_ID, map)
            expect(grenzenHideSpy).toHaveBeenCalledOnce()
        })

        it('toggleLayer for unknown id is a no-op', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            const map = makeMockMap()
            expect(() => store.toggleLayer('nonexistent', map)).not.toThrow()
        })

        it('show is called without anchor when no visible layer is above', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            const map = makeMockMap()
            const layer = store.layers.find(l => l.id === 'uraufnahme')!
            layer.visible = true
            store.layers.find(l => l.id === URKATASTER_LAYER_ID)!.visible = false
            const showSpy = vi.spyOn(layer, 'show')
            store.toggleLayer('uraufnahme', map)
            expect(showSpy).toHaveBeenCalledWith(map, undefined)
        })

        it('show is called with the anchor of the visible WmsLayer above it', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            const map = makeMockMap()
            // Move neuaufnahme before uraufnahme so it is above uraufnahme in the array
            store.reorderLayer('neuaufnahme', 'uraufnahme', map)
            // Make neuaufnahme visible so it qualifies as the anchor
            store.layers.find(l => l.id === 'neuaufnahme')!.visible = true
            const uraufnahme = store.layers.find(l => l.id === 'uraufnahme')!
            uraufnahme.visible = true
            const showSpy = vi.spyOn(uraufnahme, 'show')
            store.toggleLayer('uraufnahme', map)
            expect(showSpy).toHaveBeenCalledWith(map, 'wms-neuaufnahme-layer')
        })
    })

    describe('enableLayer', () => {
        it('turns a hidden layer on and shows it', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            const map = makeMockMap()
            const layer = store.layers.find(l => l.id === 'vector-do1914')!
            layer.visible = false
            const showSpy = vi.spyOn(layer, 'show')
            store.enableLayer('vector-do1914', map)
            expect(layer.visible).toBe(true)
            expect(showSpy).toHaveBeenCalledOnce()
        })

        it('is a no-op when the layer is already visible', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            const map = makeMockMap()
            const layer = store.layers.find(l => l.id === 'vector-do1914')!
            layer.visible = true
            const showSpy = vi.spyOn(layer, 'show')
            store.enableLayer('vector-do1914', map)
            expect(showSpy).not.toHaveBeenCalled()
        })

        it('is a no-op for an unknown id', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            const map = makeMockMap()
            expect(() => store.enableLayer('nonexistent', map)).not.toThrow()
        })
    })

    describe('reorderLayer', () => {
        it('moves a layer to the end of the list when target is null', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            store.reorderLayer('vector-do1610', null, makeMockMap())
            expect(store.layers.map(l => l.id)).toEqual([URKATASTER_LAYER_ID, GRENZEN, EIGENTUEMER, 'uraufnahme', 'neuaufnahme', 'vector-do1914', 'vector-osm', 'vector-do1610'])
        })

        it('moves a WmsLayer before its target', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            const map = makeMockMap()
            store.reorderLayer('neuaufnahme', 'uraufnahme', map)
            expect(store.layers.map(l => l.id)).toEqual(['vector-do1610', URKATASTER_LAYER_ID, GRENZEN, EIGENTUEMER, 'neuaufnahme', 'uraufnahme', 'vector-do1914', 'vector-osm'])
        })

        it('moves a top-level layer to the front when target is the first entry', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            const map = makeMockMap()
            store.reorderLayer('uraufnahme', 'vector-do1610', map)
            const ids = store.layers.map(l => l.id)
            expect(ids[0]).toBe('uraufnahme')
        })

        it('moves the 1826 group with its children atomically', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            const map = makeMockMap()
            store.reorderLayer(URKATASTER_LAYER_ID, 'neuaufnahme', map)
            expect(store.layers.map(l => l.id)).toEqual(['vector-do1610', 'uraufnahme', URKATASTER_LAYER_ID, GRENZEN, EIGENTUEMER, 'neuaufnahme', 'vector-do1914', 'vector-osm'])
        })

        it('is a no-op when the target is a child layer', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            const map = makeMockMap()
            store.reorderLayer('uraufnahme', GRENZEN, map)
            expect(store.layers.map(l => l.id)).toEqual(['vector-do1610', URKATASTER_LAYER_ID, GRENZEN, EIGENTUEMER, 'uraufnahme', 'neuaufnahme', 'vector-do1914', 'vector-osm'])
        })

        it('is a no-op when fromId equals targetId', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            const map = makeMockMap()
            const before = store.layers.map(l => l.id)
            store.reorderLayer('uraufnahme', 'uraufnahme', map)
            expect(store.layers.map(l => l.id)).toEqual(before)
        })

        it('calls reposition on each visible WmsLayer in top-down order after reorder', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            const map = makeMockMap()
            const neu = store.layers.find(l => l.id === 'neuaufnahme')!
            const ura = store.layers.find(l => l.id === 'uraufnahme')!
            neu.visible = true
            ura.visible = true
            const neuReposition = vi.spyOn(neu, 'reposition')
            const uraReposition = vi.spyOn(ura, 'reposition')
            // drag neuaufnahme before uraufnahme → neuaufnahme now sits above uraufnahme
            store.reorderLayer('neuaufnahme', 'uraufnahme', map)
            expect(neuReposition).toHaveBeenCalledWith(map, store.layers.find(l => l.id === URKATASTER_LAYER_ID)!.getAnchorId())
            expect(uraReposition).toHaveBeenCalledWith(map, 'wms-neuaufnahme-layer')
        })
    })

    describe('grey-ghost emphasis', () => {
        it('keeps the topmost visible sortable layer emphasized and ghosts the ones below', () => {
            const store = useMapLayerStore()
            store.initLayers('http://localhost:8080')
            const map = makeMockMap()
            const top = store.layers.find(l => l.id === URKATASTER_LAYER_ID)!
            top.visible = true
            const below = store.layers.find(l => l.id === 'vector-do1914')!
            below.visible = true
            const topSpy = vi.spyOn(top, 'setEmphasis')
            const belowSpy = vi.spyOn(below, 'setEmphasis')
            store.toggleLayer('vector-do1914', map)
            expect(topSpy).toHaveBeenCalledWith(map, true)
            expect(belowSpy).toHaveBeenCalledWith(map, false)
        })

        it('restores emphasis (full colour) on a layer that becomes topmost after the one above is hidden', () => {
            const store = useMapLayerStore()
            store.initLayers('http://localhost:8080')
            const map = makeMockMap()
            const below = store.layers.find(l => l.id === 'vector-do1914')!
            store.enableLayer(URKATASTER_LAYER_ID, map)
            below.visible = true
            store.toggleLayer('vector-do1914', map) // below is ghosted under 1826
            const belowSpy = vi.spyOn(below, 'setEmphasis')
            const layer1826 = store.layers.find(l => l.id === URKATASTER_LAYER_ID)!
            layer1826.visible = false
            store.toggleLayer(URKATASTER_LAYER_ID, map) // 1826 hidden → vector-do1914 is now topmost
            expect(belowSpy).toHaveBeenLastCalledWith(map, true)
        })

        it('recomputes emphasis after a reorder', () => {
            const store = useMapLayerStore()
            store.initLayers('http://localhost:8080')
            const map = makeMockMap()
            const vector = store.layers.find(l => l.id === 'vector-do1914')!
            store.enableLayer(URKATASTER_LAYER_ID, map)
            vector.visible = true
            const vectorSpy = vi.spyOn(vector, 'setEmphasis')
            // Move vector-do1914 above 1826 → it becomes topmost and must be emphasized
            store.reorderLayer('vector-do1914', URKATASTER_LAYER_ID, map)
            expect(vectorSpy).toHaveBeenLastCalledWith(map, true)
        })
    })

    describe('updateDisabledStatus', () => {
        // Builds a mock mapbox map at a given zoom. `sourceBounds` is the tilejson
        // `[west, south, east, north]` reported by getSource().bounds (undefined = tilejson
        // not yet loaded); `viewBounds` is the current viewport in the same order.
        function makeZoomMap(
            zoom: number,
            sourceBounds?: [number, number, number, number],
            viewBounds: [number, number, number, number] = [7.45, 51.45, 7.55, 51.55],
        ) {
            const [vw, vs, ve, vn] = viewBounds
            return {
                getZoom: () => zoom,
                getSource: () => ({ bounds: sourceBounds }),
                getBounds: () => ({
                    getWest: () => vw,
                    getSouth: () => vs,
                    getEast: () => ve,
                    getNorth: () => vn,
                }),
            }
        }

        it('sets disabled=true for layers whose minZoom exceeds current zoom', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            store.updateDisabledStatus(makeZoomMap(10))
            // uraufnahme minZoom=12.5, neuaufnahme minZoom=12 → both disabled at zoom 10
            expect(store.layers.find(l => l.id === 'uraufnahme')?.disabled).toBe(true)
            expect(store.layers.find(l => l.id === 'neuaufnahme')?.disabled).toBe(true)
        })

        it('sets disabled=false for layers whose minZoom is at or below current zoom', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            store.updateDisabledStatus(makeZoomMap(13))
            expect(store.layers.find(l => l.id === 'uraufnahme')?.disabled).toBe(false)
            expect(store.layers.find(l => l.id === 'neuaufnahme')?.disabled).toBe(false)
        })

        it('layers with minZoom=0 are never disabled', () => {
            const store = useMapLayerStore()
            store.initLayers('')
            store.updateDisabledStatus(makeZoomMap(0))
            expect(store.layers.find(l => l.id === URKATASTER_LAYER_ID)?.disabled).toBe(false)
            expect(store.layers.find(l => l.id === GRENZEN)?.disabled).toBe(false)
        })

        it('keeps a vector layer enabled while the viewport intersects its bbox', () => {
            const store = useMapLayerStore()
            store.initLayers('http://localhost:8080')
            store.updateDisabledStatus(makeZoomMap(15, [7.4, 51.4, 7.6, 51.6], [7.45, 51.45, 7.55, 51.55]))
            expect(store.layers.find(l => l.id === 'vector-do1914')?.disabled).toBe(false)
        })

        it('disables a vector layer when the viewport is panned entirely outside its bbox', () => {
            const store = useMapLayerStore()
            store.initLayers('http://localhost:8080')
            store.updateDisabledStatus(makeZoomMap(15, [7.4, 51.4, 7.6, 51.6], [8.0, 52.0, 8.2, 52.2]))
            expect(store.layers.find(l => l.id === 'vector-do1914')?.disabled).toBe(true)
        })

        it('does not disable a vector layer on bounds grounds before its tilejson has loaded', () => {
            const store = useMapLayerStore()
            store.initLayers('http://localhost:8080')
            // sourceBounds undefined = tilejson not yet loaded; viewport is far away but bounds unknown
            store.updateDisabledStatus(makeZoomMap(15, undefined, [8.0, 52.0, 8.2, 52.2]))
            expect(store.layers.find(l => l.id === 'vector-do1914')?.disabled).toBe(false)
        })

        it('keeps a vector layer enabled when panned into an adjacent world copy of its bbox', () => {
            const store = useMapLayerStore()
            store.initLayers('http://localhost:8080')
            // renderWorldCopies: viewport centred on the region one world east → unwrapped
            // longitudes ~367.4..367.6 while the bbox stays at ~7.5°E.
            store.updateDisabledStatus(makeZoomMap(15, [7.4, 51.4, 7.6, 51.6], [367.45, 51.45, 367.55, 51.55]))
            expect(store.layers.find(l => l.id === 'vector-do1914')?.disabled).toBe(false)
        })

        it('disables a vector layer panned to a longitude between world copies of its bbox', () => {
            const store = useMapLayerStore()
            store.initLayers('http://localhost:8080')
            // Far from the region in every world copy (~180°E away) → out of bounds.
            store.updateDisabledStatus(makeZoomMap(15, [7.4, 51.4, 7.6, 51.6], [187.4, 51.45, 187.6, 51.55]))
            expect(store.layers.find(l => l.id === 'vector-do1914')?.disabled).toBe(true)
        })
    })
})
