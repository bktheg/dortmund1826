// OSMF Shortbread vector tiles as an alternative "Heute" base map (preview / data-preview only).
// Policy: https://operations.osmfoundation.org/policies/vector/

export const OSM_SOURCE_ID = 'osm-shortbread'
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
    const src = OSM_SOURCE_ID
    return [
        { id: 'osm-ocean', type: 'fill', source: src, 'source-layer': 'ocean',
          paint: { 'fill-color': '#cfe0ea' } },
        { id: 'osm-land', type: 'fill', source: src, 'source-layer': 'land',
          paint: { 'fill-color': ['match', ['get', 'kind'],
              ['forest', 'wood', 'grass', 'meadow', 'park', 'garden', 'village_green', 'recreation_ground', 'heath', 'scrub', 'grassland'], '#dfe9d2',
              ['farmland', 'farmyard', 'orchard', 'vineyard', 'allotments'], '#e8ecd6',
              ['residential', 'commercial', 'retail', 'industrial'], '#ece9e4',
              '#eceae4'] } },
        { id: 'osm-sites', type: 'fill', source: src, 'source-layer': 'sites',
          paint: { 'fill-color': '#e4e4de', 'fill-opacity': 0.7 } },
        { id: 'osm-water-polygons', type: 'fill', source: src, 'source-layer': 'water_polygons',
          paint: { 'fill-color': '#bcd5e3' } },
        { id: 'osm-water-lines', type: 'line', source: src, 'source-layer': 'water_lines',
          paint: { 'line-color': '#bcd5e3',
              'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 16, ['match', ['get', 'kind'], ['river', 'canal'], 5, 2]] } },
        { id: 'osm-buildings', type: 'fill', source: src, 'source-layer': 'buildings', minzoom: 14,
          paint: { 'fill-color': '#d9d4cc', 'fill-outline-color': '#c4beb4' } },
        { id: 'osm-boundaries', type: 'line', source: src, 'source-layer': 'boundaries',
          paint: { 'line-color': '#a9a2b8', 'line-dasharray': [3, 2], 'line-width': 1 } },
        { id: 'osm-streets-casing', type: 'line', source: src, 'source-layer': 'streets',
          filter: kindIn([...MAJOR, ...MEDIUM, ...MINOR]),
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#c9c4bb',
              'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 14, streetWidth(4, 3, 2, 0), 19, streetWidth(22, 18, 12, 0)] } },
        { id: 'osm-streets', type: 'line', source: src, 'source-layer': 'streets',
          filter: kindIn([...MAJOR, ...MEDIUM, ...MINOR, ...PATHS]),
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
              'line-color': ['match', ['get', 'kind'], MAJOR, '#f4d9a8', MEDIUM, '#fbf1d3', PATHS, '#bdb8ae', '#ffffff'],
              'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.3, 14, streetWidth(3, 2, 1.2, 0.6), 19, streetWidth(18, 14, 9, 2)] } },
        { id: 'osm-street-labels', type: 'symbol', source: src, 'source-layer': 'street_labels', minzoom: 14,
          layout: { 'symbol-placement': 'line', 'text-field': LABEL_NAME, 'text-font': FONT_REGULAR,
              'text-size': ['interpolate', ['linear'], ['zoom'], 14, 10, 19, 14] },
          paint: { 'text-color': '#555555', 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 } },
        { id: 'osm-place-labels', type: 'symbol', source: src, 'source-layer': 'place_labels',
          layout: { 'text-field': LABEL_NAME, 'text-font': FONT_BOLD,
              'text-size': ['match', ['get', 'kind'], ['city', 'town'], 16, 12] },
          paint: { 'text-color': '#444444', 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 } },
    ]
}

/**
 * Replace the Mapbox style's own content with the OSM vector base map: removes every style layer whose id
 * does not start with "kataster" (case-insensitive), adds the OSM source and the osm-* layers below the
 * first remaining kataster layer.
 */
export function applyOsmBaseMap(map: any): void {
    for (const id of Object.keys(map.style._layers)) {
        if (!id.toLowerCase().startsWith('kataster')) {
            map.removeLayer(id)
        }
    }
    map.addSource(OSM_SOURCE_ID, { type: 'vector', url: getOsmTileJsonUrl() })
    const before = Object.keys(map.style._layers).find(id => id.toLowerCase().startsWith('kataster'))
    for (const layer of getOsmBaseLayerDefinitions()) {
        map.addLayer(layer, before)
    }
}
