import { defineStore } from 'pinia'
import { WmsLayer, VectorLayer, StaticLayer, ToggleLayer } from '@/models/mapLayer'
import { createOsmLayer } from '@/utils/osmBaseMap'
import type { Layer, ClickRoute, HoverDescriptor } from '@/models/mapLayer'
import { getDo1914LayerDefinitions } from '@/stores/do1914LayerStyles'
import { URKATASTER_LAYER_ID, getUrkatasterLayerDefinitions, setUrkatasterOwnerMode } from '@/stores/urkatasterLayerStyles'
import { getDo1610LayerDefinitions, getDo1610HatchImages } from '@/stores/do1610LayerStyles'
import { buildGebaeudefHighlightFilter } from '@/utils/hoverUtils'
import { addrPropertyToParam, encodeAddressParam } from '@/utils/buildingAddresses'

type SortableStaticLayer = StaticLayer & { getCeilingAnchor(map: any): string | undefined }

function buildUrkatasterHoverDescriptor(source: string): HoverDescriptor {
    return {
        hitLayerId: 'kataster-areas-hover',
        highlightLayerId: 'kataster-areas-hovered',
        source,
        sourceLayer: 'kataster_areas_1826v2',
        highlight: {
            mechanism: 'feature-state',
            layerType: 'line',
            paint: {
                'line-color': '#BB5555',
                'line-width': 4,
                'line-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 1, 0.0],
            },
        },
        selectFeature: (features) => features.find((f: any) => f.properties?.typ === 0) || features[0],
        buildClickRoute: (feature) => feature?.properties
            ? {
                name: 'parzelle',
                params: {
                    gemeinde: feature.properties['gemeinde'],
                    flur: feature.properties['flur'],
                    nr: feature.properties['flurstueck'],
                },
            }
            : null,
    }
}

export const useMapLayerStore = defineStore('mapLayer', {
    state: () => ({
        layers: [] as Layer[],
    }),
    actions: {
        // urkatasterVector (data-preview): the 1826 map is the vector layer `vector-urkataster` served
        // by the local server instead of the static layers of the Mapbox style.
        initLayers(serverUrl: string, osmBase: boolean = false, urkatasterVector: boolean = false): void {
            const result: Layer[] = []

            // Listed first so the layer list reads chronologically (oldest on top).
            result.push(new VectorLayer(
                'vector-do1610',
                'Dortmund 1610',
                serverUrl + '/tilesets/do1610,do1610_labels/tilejson.json',
                3, 18,
                '',
                getDo1610LayerDefinitions(),
                undefined,
                getDo1610HatchImages(),
            ))

            result.push(...(urkatasterVector ? this._createUrkatasterLayers(serverUrl) : this._createStaticUrkatasterLayers()))

            result.push(new WmsLayer(
                'uraufnahme',
                'Uraufnahme (1836-1850)',
                'https://www.wms.nrw.de/geobasis/wms_nw_uraufnahme?bbox={bbox-epsg-3857}&format=image/png&service=WMS&version=1.1.1&request=GetMap&srs=EPSG:3857&transparent=false&width=256&height=256&layers=WMS_NW_URAUFNAHME&styles=',
                12.5, 24,
                'Geobasis NRW',
            ))

            result.push(new WmsLayer(
                'neuaufnahme',
                'Neuaufnahme (1891-1912)',
                'https://www.wms.nrw.de/geobasis/wms_nw_neuaufnahme?bbox={bbox-epsg-3857}&format=image/png&service=WMS&version=1.1.1&request=GetMap&srs=EPSG:3857&transparent=false&width=256&height=256&layers=nw_neuaufnahme&styles=',
                12, 24,
                'Geobasis NRW',
            ))

            const buildClickRoute = (feature: any): ClickRoute => {
                const addr = feature.properties?.addr
                const param = addr
                    ? addrPropertyToParam(addr)
                    : encodeAddressParam([{
                        strasse: feature.properties?.street ?? '',
                        hnr: feature.properties?.hnr ?? '',
                    }])
                return {
                    name: 'layer-details',
                    params: {
                        layername: 'vector-do1914',
                        addr: param,
                    },
                }
            }
            const do1914 = new VectorLayer(
                'vector-do1914',
                'Dortmund Zentrum (1914)',
                serverUrl + '/tilesets/flaechenf,gebaeudef,strassenf,hausnummernf/tilejson.json',
                3, 19,
                '',
                getDo1914LayerDefinitions(),
            )
            do1914.hoverDescriptor = {
                hitLayerId: 'vector-do1914-gebaeudef-hover',
                highlightLayerId: 'vector-do1914-gebaeudef-hovered',
                source: 'vector-do1914',
                sourceLayer: 'gebaeudef',
                highlight: {
                    mechanism: 'filter',
                    layerType: 'line',
                    paint: {
                        'line-color': '#BB5555',
                        'line-width': 4,
                    },
                    buildFilter: (feature) => buildGebaeudefHighlightFilter(feature.properties?.gebaeude_id),
                },
                buildClickRoute,
            }
            // Areas without any building can carry an `addr` too; they are hit targets
            // only then, and rank below gebaeudef (main descriptor wins ties).
            do1914.extraHoverDescriptors = [{
                hitLayerId: 'vector-do1914-flaechenf-hover',
                highlightLayerId: 'vector-do1914-flaechenf-hovered',
                source: 'vector-do1914',
                sourceLayer: 'flaechenf',
                hitFilter: ['has', 'addr'],
                highlight: {
                    mechanism: 'filter',
                    layerType: 'line',
                    paint: {
                        'line-color': '#BB5555',
                        'line-width': 4,
                    },
                    buildFilter: (feature) => ['==', ['get', 'addr'], feature.properties?.addr ?? ''],
                },
                buildClickRoute,
            }]
            result.push(do1914)

            // Preview / data-preview: "Heute" is a separate OSM vector layer like do1610/do1914.
            result.push(osmBase ? createOsmLayer() : new StaticLayer(
                'heute',
                'Heute',
                0, 24,
                (id) => !id.startsWith('kataster-') && !id.startsWith('wms-') && !id.startsWith('vector-'),
            ))

            this.layers = result
        },

        // 1826 as part of the Mapbox style (normal and ?preview=1 mode)
        _createStaticUrkatasterLayers(): Layer[] {
            const layer1826 = new StaticLayer(
                '1826',
                '1826',
                0, 24,
                (id) => id.startsWith('kataster-') && !id.startsWith('kataster-areas-'),
                undefined,
                true,
            )
            layer1826.hoverDescriptor = buildUrkatasterHoverDescriptor('composite')
            return [
                layer1826,
                new StaticLayer(
                    '1826-grenzen',
                    'Grenzen',
                    0, 24,
                    (id) => id.startsWith('kataster-gemeindegrenzen')
                        || id.startsWith('kataster-buergermeistereien')
                        || id.startsWith('kataster-kreise'),
                    '1826',
                ),
            ]
        },

        // 1826 as separate vector layer (data-preview). "Grenzen" only toggles the visibility of
        // the border style layers, so it follows its parent when that is reordered.
        _createUrkatasterLayers(serverUrl: string): Layer[] {
            const layer = new VectorLayer(
                URKATASTER_LAYER_ID,
                '1826',
                serverUrl + '/tilejson.json',
                0, 24,
                '',
                getUrkatasterLayerDefinitions(),
            )
            layer.tileJsonDefinesSource = true
            layer.hoverDescriptor = buildUrkatasterHoverDescriptor(URKATASTER_LAYER_ID)
            const prefix = URKATASTER_LAYER_ID + '-kataster-'
            return [
                layer,
                new StaticLayer(
                    URKATASTER_LAYER_ID + '-grenzen',
                    'Grenzen',
                    0, 24,
                    (id) => id.startsWith(prefix + 'gemeindegrenzen')
                        || id.startsWith(prefix + 'buergermeistereien')
                        || id.startsWith(prefix + 'kreise'),
                    URKATASTER_LAYER_ID,
                ),
                // Areas coloured by owner; only meaningful from the zoom where the single parcels are drawn.
                new ToggleLayer(
                    URKATASTER_LAYER_ID + '-eigentuemer',
                    'Eigentümer',
                    15, 24,
                    URKATASTER_LAYER_ID,
                    (map, on) => setUrkatasterOwnerMode(layer, map, on),
                ),
            ]
        },

        // Child layers only toggle visibility of existing style layers; re-apply their state after
        // the parent was (re-)added to the map.
        _reapplyChildren(parentId: string, map: any): void {
            this.layers.forEach((child, index) => {
                if (child.parentId !== parentId) return
                if (child.visible) child.show(map, this._computeBelowLayerId(index, map))
                else child.hide(map)
            })
        },

        addAllToMap(map: any): void {
            for (const layer of this.layers) {
                layer.addToMap(map)
            }
        },

        toggleLayer(id: string, map: any): void {
            const index = this.layers.findIndex(l => l.id === id)
            if (index === -1) return
            const layer = this.layers[index]
            if (layer.visible) {
                layer.show(map, this._computeBelowLayerId(index, map))
            } else {
                layer.hide(map)
            }
            // Children that only toggle style layers (e.g. 1826-grenzen) must re-apply their state
            this._reapplyChildren(id, map)
            this._applyEmphasis(map)
        },

        // Turn a layer on (idempotent) — used when opening a page tied to a specific
        // layer so that layer is guaranteed visible in the list and on the map.
        enableLayer(id: string, map: any): void {
            const index = this.layers.findIndex(l => l.id === id)
            if (index === -1) return
            const layer = this.layers[index]
            if (layer.visible) return
            layer.visible = true
            layer.show(map, this._computeBelowLayerId(index, map))
            this._reapplyChildren(id, map)
            this._applyEmphasis(map)
        },

        // targetLayerId null = drop at the end of the list
        reorderLayer(layerId: string, targetLayerId: string | null, map: any): void {
            if (layerId === targetLayerId) return

            const fromStart = this.layers.findIndex(l => l.id === layerId)
            if (fromStart === -1 || this.layers[fromStart].parentId) return

            let fromEnd = fromStart + 1
            while (fromEnd < this.layers.length && this.layers[fromEnd].parentId === layerId) {
                fromEnd++
            }
            const group = this.layers.slice(fromStart, fromEnd)

            const remaining = [
                ...this.layers.slice(0, fromStart),
                ...this.layers.slice(fromEnd),
            ]

            const targetIdx = targetLayerId === null
                ? remaining.length
                : remaining.findIndex(l => l.id === targetLayerId)
            if (targetIdx === -1) return
            // Dropping before a child would split it from its parent group
            if (remaining[targetIdx]?.parentId) return

            this.layers = [
                ...remaining.slice(0, targetIdx),
                ...group,
                ...remaining.slice(targetIdx),
            ]

            this._repositionVisibleLayers(map)
            this._applyEmphasis(map)
        },

        // The topmost visible sortable historic layer keeps full colour; every visible
        // sortable layer stacked below it is desaturated to a grey ghost so the two
        // epochs read distinctly instead of clashing as same-coloured fills.
        _applyEmphasis(map: any): void {
            let topAssigned = false
            for (const layer of this.layers) {
                if (layer.parentId || !layer.sortable) continue
                if (!layer.visible) {
                    layer.setEmphasis(map, true)
                    continue
                }
                layer.setEmphasis(map, !topAssigned)
                topAssigned = true
            }
        },

        // undefined = top of the stack (nothing of the Mapbox style left to stay below)
        _findCeiling(map: any): string | undefined {
            const sl = this.layers.find(l => l instanceof StaticLayer && l.sortable) as SortableStaticLayer | undefined
            const fallback = this.layers.some(l => l.id === URKATASTER_LAYER_ID) ? undefined : 'Kataster-Kulturarten'
            return sl?.getCeilingAnchor(map) ?? fallback
        },

        _computeBelowLayerId(layerIndex: number, map: any): string | undefined {
            const ceiling = this._findCeiling(map)
            for (let j = layerIndex - 1; j >= 0; j--) {
                const above = this.layers[j]
                if (!above.visible || !above.sortable) continue
                const anchor = above.getAnchorId() ?? above.getFloorAnchor(map)
                return anchor ?? ceiling
            }
            return ceiling
        },

        _repositionVisibleLayers(map: any): void {
            let anchor: string | undefined = this._findCeiling(map)
            for (const layer of this.layers) {
                if (layer.parentId) continue
                if (!layer.visible || !layer.sortable) continue
                layer.reposition(map, anchor)
                anchor = layer.getAnchorId() ?? anchor
            }
        },

        updateDisabledStatus(map: any): void {
            const zoom = map?.getZoom?.() ?? 0
            for (const layer of this.layers) {
                layer.disabled = zoom < layer.minZoom || layer.isOutOfBounds(map)
                layer.canZoomToExtent = layer.getExtentCamera(map) != null
            }
        },

        zoomToLayer(id: string, map: any): void {
            const camera = this.layers.find(l => l.id === id)?.getExtentCamera(map)
            if (camera) map?.easeTo(camera)
        },
    },
})
