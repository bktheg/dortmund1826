// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { getUrkatasterLayerDefinitions } from './urkatasterLayerStyles'
import { getDo1610LayerDefinitions } from './do1610LayerStyles'
import { getDo1914LayerDefinitions } from './do1914LayerStyles'
import { getOsmBaseLayerDefinitions } from '@/utils/osmBaseMap'

// Basic Latin, Latin Extended (incl. ẞ) and general punctuation
const RANGES = ['0-255', '256-511', '7680-7935', '8192-8447']

describe('self-hosted fonts', () => {
    // Without `text-font` mapbox-gl requests its default stack, so every label layer needs one
    const stacks: string[][] = [
        ...getUrkatasterLayerDefinitions(), ...getDo1610LayerDefinitions(),
        ...getDo1914LayerDefinitions(), ...getOsmBaseLayerDefinitions(),
    ].filter(d => d.layout?.['text-field']).map(d => d.layout['text-font'] ?? [])

    it('uses a single font per stack, as the glyph files are not combined', () => {
        expect(stacks.length).toBeGreaterThan(0)
        for (const stack of stacks) expect(stack).toHaveLength(1)
    })

    it('has the glyph files of every used font in public/fonts', () => {
        for (const font of new Set(stacks.flat())) {
            for (const range of RANGES) {
                expect(existsSync(`public/fonts/${font}/${range}.pbf`), `${font}/${range}`).toBe(true)
            }
        }
    })
})
