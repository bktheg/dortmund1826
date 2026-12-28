// Styles of the vector-urkataster layer (1826 Urkataster). `urkatasterStyles.json` is a copy of
// genmap's public/styles.json (the former Mapbox style), reduced to the `Kataster*` layers.
import styles from './urkatasterStyles.json'
import type { VectorLayer } from '@/models/mapLayer'

export const URKATASTER_LAYER_ID = 'vector-urkataster'

/** Style layers of the Urkataster, topmost first (the order VectorLayer expects). */
export function getUrkatasterLayerDefinitions(): any[] {
    return (JSON.parse(JSON.stringify(styles.layers)) as any[]).reverse()
}

/**
 * Map style without any layer or source: everything is added by the vector layers. The glyphs of
 * the labels are served from `public/fonts` (mapbox-gl needs an absolute URL); the area patterns
 * are registered by the layer (no sprite).
 */
export function getEmptyMapStyle(): any {
    const glyphs = window.location.origin + '/fonts/{fontstack}/{range}.pbf'
    return { version: 8, glyphs, sources: {}, layers: [] }
}

/** Namespaced id of a style layer of the given layer by its original name (e.g. `Kataster-Gebaeude`). */
export function getUrkatasterDefId(layer: Pick<VectorLayer, 'id' | 'layerDefinitions'>, name: string): string | undefined {
    const prefix = `${layer.id}-${name}-`
    return layer.layerDefinitions.find(d => d.id.startsWith(prefix) && /^\d+$/.test(d.id.slice(prefix.length)))?.id
}


// Areas with an `ownerColor` get it as fill (no alpha, hence the opacity); all others keep their normal style.
const HAS_OWNER = ['to-boolean', ['get', 'ownerColor']]
const OWNER_FILL_OPACITY = 0.65 // the land-use colours of the normal style are mostly ~0.65
const originals = new WeakMap<object, { fill?: any, filter?: any }>()

/**
 * Owner mode ("Eigentümer"): areas with an `ownerColor` are filled with it instead of their
 * land-use style (and lose the land-use pattern); areas without keep the normal style. The layer
 * definitions are changed as well, so the mode survives the layer being removed and re-added,
 * and the ghost/emphasis switch.
 */
export function setUrkatasterOwnerMode(layer: Pick<VectorLayer, 'id' | 'layerDefinitions' | 'emphasized'>, map: any | null, on: boolean): void {
    const areaId = getUrkatasterDefId(layer, 'Kataster-Kulturarten')
    const area = layer.layerDefinitions.find(d => d.id === areaId)
    if (area) {
        if (!originals.has(area)) originals.set(area, { fill: area.paint['fill-color'] })
        const normalFill = originals.get(area)!.fill
        area.paint['fill-color'] = on ? ['case', HAS_OWNER, ['to-color', ['get', 'ownerColor']], normalFill] : normalFill
        if (on) area.paint['fill-opacity'] = ['case', HAS_OWNER, OWNER_FILL_OPACITY, 1]
        else delete area.paint['fill-opacity']
        // While ghosted the grey stays; the colour is restored from the definition on emphasis.
        if (layer.emphasized && map?.getLayer(area.id)) {
            map.setPaintProperty(area.id, 'fill-color', area.paint['fill-color'])
            map.setPaintProperty(area.id, 'fill-opacity', area.paint['fill-opacity'])
        }
    }
    const patternId = getUrkatasterDefId(layer, 'Kataster-Kulturarten-Pattern')
    const pattern = layer.layerDefinitions.find(d => d.id === patternId)
    if (pattern) {
        if (!originals.has(pattern)) originals.set(pattern, { filter: pattern.filter })
        const normalFilter = originals.get(pattern)!.filter
        pattern.filter = on ? ['all', normalFilter, ['!', HAS_OWNER]] : normalFilter
        if (map?.getLayer(pattern.id)) map.setFilter(pattern.id, pattern.filter)
    }
}
