import type { Gemeinde } from '@/stores/flurStore'

export type LngLatBounds = [[number, number], [number, number]]

const selectors: Record<string, (g: Gemeinde, id: string) => boolean> = {
    k: (g, id) => g.buergermeisterei.kreis.id == id,
    b: (g, id) => g.buergermeisterei.id == id,
    g: (g, id) => g.id == id,
}

/**
 * Bounding box covering the administrative unit addressed by a start URL
 * (`k` = Kreis, `b` = Bürgermeisterei, `g` = Gemeinde). Kreise and
 * Bürgermeistereien have no bbox of their own, so the union of their
 * Gemeinden is used. Returns `null` when nothing can be located.
 */
export function adminBounds(typ: string, id: string, gemeinden: Gemeinde[]): LngLatBounds | null {
    const select = selectors[typ]
    if (!select) {
        return null
    }

    let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity
    for (const gemeinde of gemeinden) {
        if (!select(gemeinde, id) || !Array.isArray(gemeinde.bbox)) {
            continue
        }
        for (const point of gemeinde.bbox as unknown as number[][]) {
            if (!Array.isArray(point) || point.length < 2) {
                continue
            }
            const [lng, lat] = point
            if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
                continue
            }
            minLng = Math.min(minLng, lng)
            minLat = Math.min(minLat, lat)
            maxLng = Math.max(maxLng, lng)
            maxLat = Math.max(maxLat, lat)
        }
    }

    if (minLng === Infinity) {
        return null
    }
    return [[minLng, minLat], [maxLng, maxLat]]
}
