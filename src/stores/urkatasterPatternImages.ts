// Images of the `fill-pattern` of the Urkataster style, drawn locally instead of loading them from
// a Mapbox sprite.
import type { PatternImage } from '@/models/mapLayer'

const SIZE = 20
const PIXEL_RATIO = 2

function patternImage(draw: (ctx: CanvasRenderingContext2D) => void): PatternImage {
    const createImage = () => {
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = SIZE * PIXEL_RATIO
        const ctx = canvas.getContext('2d')!
        ctx.scale(PIXEL_RATIO, PIXEL_RATIO)
        draw(ctx)
        return ctx.getImageData(0, 0, canvas.width, canvas.height)
    }
    return Object.assign(createImage, { pixelRatio: PIXEL_RATIO })
}

// Brown cross with a white halo, traced from the former sprite
function drawChristianCross(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#ffffff'
    ctx.fill(new Path2D('M10 3 C11.5 3 12.25 3.9 12.25 5 V6.75 H14 Q14.6 6.75 14.6 7.35 V10.4 '
        + 'Q14.6 11 14 11 H12.25 V15.6 Q12.25 17 10 17 Q7.75 17 7.75 15.6 V11 H6 Q5.4 11 5.4 10.4 '
        + 'V7.35 Q5.4 6.75 6 6.75 H7.75 V5 C7.75 3.9 8.5 3 10 3 Z'))
    ctx.fillStyle = '#745e4e'
    ctx.fillRect(8.8, 4, 2.4, 12)
    ctx.fillRect(6.4, 7, 7.2, 3)
}

// Pickaxe (Schlägel), from the own drawing `bergbau-icon-export.svg`
function drawMining(ctx: CanvasRenderingContext2D): void {
    ctx.translate(0, -1031.8622) // half a pixel down, as the former sprite rendered it
    ctx.fillStyle = ctx.strokeStyle = '#000000'
    const head = new Path2D('m 6.9903066,1036.2819 c 3.2022994,0.04 4.9500914,0.1247 6.7485384,1.9133 '
        + '1.564854,1.5561 1.796016,4.0917 1.731468,7.4086 -1.204794,-3.2233 -1.940811,-4.4605 -3.171377,-5.8807 '
        + '-1.230566,-1.4201 -2.7735837,-2.6794 -5.3086294,-3.4412 z')
    ctx.fill(head)
    ctx.lineWidth = 0.0729
    ctx.stroke(head)
    ctx.lineWidth = 0.8748
    ctx.stroke(new Path2D('m 14.564679,1037.8749 -9.9045954,9.4996'))
}

export function getUrkatasterPatternImages(): Record<string, PatternImage> {
    return {
        'religious-christian': patternImage(drawChristianCross),
        'bergbau-icon-export': patternImage(drawMining),
    }
}
