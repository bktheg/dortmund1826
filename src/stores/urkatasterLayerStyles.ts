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
