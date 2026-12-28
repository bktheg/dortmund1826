import { describe, it, expect, vi, afterEach } from 'vitest'
import { getUrkatasterPatternImages } from './urkatasterPatternImages'
import { getUrkatasterLayerDefinitions } from './urkatasterLayerStyles'

describe('urkatasterPatternImages', () => {
    afterEach(() => vi.restoreAllMocks())

    it('provides every fill-pattern image of the Urkataster style', () => {
        const pattern = getUrkatasterLayerDefinitions()
            .find(d => d.id === 'Kataster-Kulturarten-Pattern')!.paint['fill-pattern']
        // ['match', input, label, name, label, name, fallback]
        const names = [pattern[3], pattern[5]]
        expect(Object.keys(getUrkatasterPatternImages()).sort()).toEqual(names.sort())
    })

    it('draws 20px icons at double resolution', () => {
        const ctx = { scale: vi.fn(), translate: vi.fn(), fill: vi.fn(), stroke: vi.fn(), fillRect: vi.fn(), getImageData: vi.fn(() => 'data') }
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as any)
        vi.stubGlobal('Path2D', class {})
        for (const createImage of Object.values(getUrkatasterPatternImages())) {
            expect(createImage.pixelRatio).toBe(2)
            expect(createImage()).toBe('data')
            expect(ctx.getImageData).toHaveBeenLastCalledWith(0, 0, 40, 40)
        }
        vi.unstubAllGlobals()
    })
})
