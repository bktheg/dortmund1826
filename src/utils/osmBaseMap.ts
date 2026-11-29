// OSMF Shortbread vector tiles as an alternative "Heute" base map (preview / data-preview only).
// Policy: https://operations.osmfoundation.org/policies/vector/
import { VectorLayer } from '@/models/mapLayer'

export const OSM_LAYER_ID = 'vector-osm'
export const DEFAULT_OSM_TILEJSON_URL = 'https://vector.openstreetmap.org/shortbread_v1/tilejson.json'

export function getOsmTileJsonUrl(): string {
    const url = import.meta.env.VITE_OSM_VECTOR_TILEJSON_URL
    return url != null && url !== '' ? url : DEFAULT_OSM_TILEJSON_URL
}

const FONT_REGULAR = ['Open Sans Regular', 'Arial Unicode MS Regular']
const FONT_BOLD = ['Open Sans Bold', 'Arial Unicode MS Regular']

const LABEL_NAME = ['coalesce', ['get', 'name_de'], ['get', 'name']]

const MAJOR = ['motorway', 'trunk', 'primary']
const MEDIUM = ['secondary', 'tertiary']
const MINOR = ['residential', 'unclassified', 'living_street', 'pedestrian', 'service']
const PATHS = ['footway', 'path', 'cycleway', 'steps', 'track', 'bridleway']

function kindIn(kinds: string[]) {
    return ['in', ['get', 'kind'], ['literal', kinds]]
}

function streetWidth(major: number, medium: number, minor: number, path: number) {
    return ['match', ['get', 'kind'], MAJOR, major, MEDIUM, medium, MINOR, minor, PATHS, path, 0]
}

export function getOsmBaseLayerDefinitions(): any[] {
    const src = OSM_LAYER_ID
    return [
        { id: 'ocean', type: 'fill', source: src, 'source-layer': 'ocean',
          paint: { 'fill-color': '#cfe0ea' } },
        { id: 'land', type: 'fill', source: src, 'source-layer': 'land',
          paint: { 'fill-color': ['match', ['get', 'kind'],
              ['forest', 'wood', 'grass', 'meadow', 'park', 'garden', 'village_green', 'recreation_ground', 'heath', 'scrub', 'grassland'], '#dfe9d2',
              ['farmland', 'farmyard', 'orchard', 'vineyard', 'allotments'], '#e8ecd6',
              ['residential', 'commercial', 'retail', 'industrial'], '#ece9e4',
              '#eceae4'] } },
        { id: 'sites', type: 'fill', source: src, 'source-layer': 'sites',
          paint: { 'fill-color': '#e4e4de', 'fill-opacity': 0.7 } },
        { id: 'water-polygons', type: 'fill', source: src, 'source-layer': 'water_polygons',
          paint: { 'fill-color': '#bcd5e3' } },
        { id: 'water-lines', type: 'line', source: src, 'source-layer': 'water_lines',
          paint: { 'line-color': '#bcd5e3',
              'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 16, ['match', ['get', 'kind'], ['river', 'canal'], 5, 2]] } },
        { id: 'buildings', type: 'fill', source: src, 'source-layer': 'buildings', minzoom: 14,
          paint: { 'fill-color': '#d9d4cc', 'fill-outline-color': '#c4beb4' } },
        { id: 'boundaries', type: 'line', source: src, 'source-layer': 'boundaries',
          paint: { 'line-color': '#a9a2b8', 'line-dasharray': [3, 2], 'line-width': 1 } },
        { id: 'streets-casing', type: 'line', source: src, 'source-layer': 'streets',
          filter: kindIn([...MAJOR, ...MEDIUM, ...MINOR]),
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#c9c4bb',
              'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 14, streetWidth(4, 3, 2, 0), 19, streetWidth(22, 18, 12, 0)] } },
        { id: 'streets', type: 'line', source: src, 'source-layer': 'streets',
          filter: kindIn([...MAJOR, ...MEDIUM, ...MINOR, ...PATHS]),
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
              'line-color': ['match', ['get', 'kind'], MAJOR, '#f4d9a8', MEDIUM, '#fbf1d3', PATHS, '#bdb8ae', '#ffffff'],
              'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.3, 14, streetWidth(3, 2, 1.2, 0.6), 19, streetWidth(18, 14, 9, 2)] } },
        { id: 'street-labels', type: 'symbol', source: src, 'source-layer': 'street_labels', minzoom: 14,
          layout: { 'symbol-placement': 'line', 'text-field': LABEL_NAME, 'text-font': FONT_REGULAR,
              'text-size': ['interpolate', ['linear'], ['zoom'], 14, 10, 19, 14] },
          paint: { 'text-color': '#555555', 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 } },
        { id: 'place-labels', type: 'symbol', source: src, 'source-layer': 'place_labels',
          layout: { 'text-field': LABEL_NAME, 'text-font': FONT_BOLD,
              'text-size': ['match', ['get', 'kind'], ['city', 'town'], 16, 12] },
          paint: { 'text-color': '#444444', 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 } },
    ]
}

/**
 * Preview mode drops the Mapbox style's own content: every style layer whose id does not start
 * with "kataster" (case-insensitive) is removed. "Heute" is then provided by createOsmLayer().
 */
export function removeNonKatasterLayers(map: any): void {
    for (const id of Object.keys(map.style._layers)) {
        if (!id.toLowerCase().startsWith('kataster')) {
            map.removeLayer(id)
        }
    }
}

/** The OSM base map as a stand-alone, sortable vector layer (own source, own style layers). */
export function createOsmLayer(): VectorLayer {
    // VectorLayer expects its definitions topmost-first (it stacks each one below the previous),
    // while the definitions above are written bottom-up, hence the reverse().
    // Zoom range is for the layer list only (min 3 keeps "zoom to extent" off for the world-wide
    // tilejson bounds); the source itself takes zoom range and attribution from the TileJSON.
    const layer = new VectorLayer(OSM_LAYER_ID, 'Heute', getOsmTileJsonUrl(), 3, 24, '', getOsmBaseLayerDefinitions().reverse())
    layer.tileJsonDefinesSource = true
    layer.ghostStyle = { buildingFillColor: '#9a9a9a', buildingFillOpacity: 0.3, lineColor: '#c0c0c0' }
    return layer
}
