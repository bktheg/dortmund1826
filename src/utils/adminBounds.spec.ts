import { describe, it, expect } from 'vitest'
import { Gemeinde, Buergermeisterei, Kreis } from '@/stores/flurStore'
import { adminBounds } from './adminBounds'

const kreisDo = new Kreis('dortmund', 'Dortmund', [])
const kreisBo = new Kreis('bochum', 'Bochum', [])
const bmAplerbeck = new Buergermeisterei('aplerbeck', 'Aplerbeck', kreisDo, [])
const bmDortmund = new Buergermeisterei('dortmund', 'Dortmund', kreisDo, [])
const bmWitten = new Buergermeisterei('witten', 'Witten', kreisBo, [])

function ring(minLng: number, minLat: number, maxLng: number, maxLat: number): number[] {
    return [[minLng, minLat], [minLng, maxLat], [maxLng, maxLat], [maxLng, minLat], [minLng, minLat]] as unknown as number[]
}

function gemeinde(id: string, bm: Buergermeisterei, bbox: number[]): Gemeinde {
    return new Gemeinde(id, id, bm, '', '', '', '', bbox, [], false)
}

const gemeinden = [
    gemeinde('aplerbeck', bmAplerbeck, ring(7.54, 51.47, 7.58, 51.51)),
    gemeinde('asseln', bmAplerbeck, ring(7.56, 51.51, 7.60, 51.55)),
    gemeinde('dortmund', bmDortmund, ring(7.45, 51.50, 7.48, 51.52)),
    gemeinde('somborn', bmWitten, ring(7.32, 51.48, 7.36, 51.49)),
]

describe('adminBounds', () => {
    it('returns the bbox of a single Gemeinde', () => {
        expect(adminBounds('g', 'dortmund', gemeinden)).toEqual([[7.45, 51.50], [7.48, 51.52]])
    })

    it('returns the union of all Gemeinden of a Bürgermeisterei', () => {
        expect(adminBounds('b', 'aplerbeck', gemeinden)).toEqual([[7.54, 51.47], [7.60, 51.55]])
    })

    it('returns the union of all Gemeinden of a Kreis', () => {
        expect(adminBounds('k', 'dortmund', gemeinden)).toEqual([[7.45, 51.47], [7.60, 51.55]])
    })

    it('distinguishes the same id on different levels', () => {
        expect(adminBounds('g', 'dortmund', gemeinden)).not.toEqual(adminBounds('k', 'dortmund', gemeinden))
    })

    it('covers two-point boxes of the metadata format v2', () => {
        const boxes = [
            gemeinde('aplerbeck', bmAplerbeck, [[7.54, 51.47], [7.58, 51.51]] as unknown as number[]),
            gemeinde('asseln', bmAplerbeck, [[7.56, 51.51], [7.60, 51.55]] as unknown as number[]),
        ]
        expect(adminBounds('b', 'aplerbeck', boxes)).toEqual([[7.54, 51.47], [7.60, 51.55]])
    })

    it('returns null for an unknown id', () => {
        expect(adminBounds('g', 'xyz', gemeinden)).toBeNull()
    })

    it('returns null for an unknown type', () => {
        expect(adminBounds('x', 'dortmund', gemeinden)).toBeNull()
    })

    it('returns null when the matching Gemeinde has no bbox points', () => {
        expect(adminBounds('g', 'leer', [gemeinde('leer', bmDortmund, [])])).toBeNull()
    })

    it('skips Gemeinden without a bbox instead of failing', () => {
        const broken = gemeinde('kaputt', bmAplerbeck, null as unknown as number[])
        expect(adminBounds('b', 'aplerbeck', [...gemeinden, broken])).toEqual([[7.54, 51.47], [7.60, 51.55]])
    })
})
