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
 * Map style without any layer or source: everything is added by the vector layers. Sprite and
 * glyphs are still needed for the area patterns and the fonts.
 */
export function getEmptyMapStyle(): any {
    return { version: 8, sprite: styles.sprite, glyphs: styles.glyphs, sources: {}, layers: [] }
}

/** Namespaced id of a style layer of the given layer by its original name (e.g. `Kataster-Gebaeude`). */
export function getUrkatasterDefId(layer: Pick<VectorLayer, 'id' | 'layerDefinitions'>, name: string): string | undefined {
    const prefix = `${layer.id}-${name}-`
    return layer.layerDefinitions.find(d => d.id.startsWith(prefix) && /^\d+$/.test(d.id.slice(prefix.length)))?.id
}

// Fill colour of the areas in owner mode: `ownerColor` of the feature, transparent when missing.
const OWNER_FILL_COLOR = ['to-color', ['get', 'ownerColor'], 'rgba(0, 0, 0, 0)']
// Owner colours come without alpha; the land-use colours of the normal style are mostly ~0.65.
const OWNER_FILL_OPACITY = 0.65
const originalAreaFill = new WeakMap<object, any>()

/**
 * Owner mode ("Eigentümer"): the areas are filled with the `ownerColor` property instead of their
 * land-use style, the land-use pattern is hidden. The layer definitions are changed as well, so
 * the mode survives the layer being removed and re-added, and the ghost/emphasis switch.
 */
export function setUrkatasterOwnerMode(layer: Pick<VectorLayer, 'id' | 'layerDefinitions' | 'emphasized'>, map: any | null, on: boolean): void {
    const areaId = getUrkatasterDefId(layer, 'Kataster-Kulturarten')
    const area = layer.layerDefinitions.find(d => d.id === areaId)
    if (area) {
        if (!originalAreaFill.has(area)) originalAreaFill.set(area, area.paint['fill-color'])
        area.paint['fill-color'] = on ? OWNER_FILL_COLOR : originalAreaFill.get(area)
        // While ghosted the grey stays; the colour is restored from the definition on emphasis.
        if (on) area.paint['fill-opacity'] = OWNER_FILL_OPACITY
        else delete area.paint['fill-opacity']
        if (layer.emphasized && map?.getLayer(area.id)) {
            map.setPaintProperty(area.id, 'fill-color', area.paint['fill-color'])
            map.setPaintProperty(area.id, 'fill-opacity', area.paint['fill-opacity'])
        }
    }
    const patternId = getUrkatasterDefId(layer, 'Kataster-Kulturarten-Pattern')
    const pattern = layer.layerDefinitions.find(d => d.id === patternId)
    if (pattern) {
        const visibility = on ? 'none' : 'visible'
        pattern.layout = { ...pattern.layout, visibility }
        if (map?.getLayer(pattern.id)) map.setLayoutProperty(pattern.id, 'visibility', visibility)
    }
}
