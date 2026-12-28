import { describe, it, expect } from 'vitest'
import styles from './urkatasterStyles.json'
import { VectorLayer } from '@/models/mapLayer'
import { URKATASTER_LAYER_ID, getUrkatasterLayerDefinitions, getEmptyMapStyle, getUrkatasterDefId } from './urkatasterLayerStyles'

describe('urkatasterStyles.json', () => {
    it('only contains Kataster layers of the known tilesets', () => {
        const tilesets = ['kataster_areas_1826v2', 'kataster_areas_merged_1826', 'kataster_buildings_1826',
            'kataster_strassen_1826', 'kataster_bezeichnungen_1826v3', 'kataster_orte_1826v1', 'kataster_admin_1826v1']
        expect(styles.layers.length).toBeGreaterThan(0)
        for (const l of styles.layers as any[]) {
            expect(l.id.startsWith('Kataster')).toBe(true)
            expect(tilesets).toContain(l['source-layer'])
        }
        expect((styles as any).sources).toBeUndefined()
    })
})

describe('urkatasterLayerStyles', () => {
    it('returns independent copies, topmost style layer first', () => {
        const a = getUrkatasterLayerDefinitions()
        a[0].id = 'changed'
        const b = getUrkatasterLayerDefinitions()
        expect(b[0].id).not.toBe('changed')
        expect(b[0].id).toBe('Kataster-Orte')
        expect(b[b.length - 1].id).toBe('Kataster-Kulturarten')
    })

    it('empty map style has no layers or sources but keeps only the glyphs', () => {
        const style = getEmptyMapStyle()
        expect(style).toMatchObject({ version: 8, sources: {}, layers: [] })
        expect(style.sprite).toBeUndefined()
        expect(style.glyphs).toBe(window.location.origin + '/fonts/{fontstack}/{range}.pbf')
    })

    it('resolves namespaced ids by original name without matching longer names', () => {
        const layer = new VectorLayer(URKATASTER_LAYER_ID, '1826', 'u', 0, 24, '', getUrkatasterLayerDefinitions())
        const id = getUrkatasterDefId(layer, 'Kataster-Gebaeude')!
        expect(layer.layerDefinitions.find(d => d.id === id)!['source-layer']).toBe('kataster_buildings_1826')
        expect(layer.layerDefinitions.find(d => d.id === id)!.type).toBe('fill')
        expect(getUrkatasterDefId(layer, 'nope')).toBeUndefined()
    })
})
