<script lang="ts">
import { ref, nextTick } from 'vue'
import router from '@/router';
import type mapboxgl from 'mapbox-gl'
import { usePreviewStore } from '@/stores/previewStore'
import { useMapLayerStore } from '@/stores/mapLayerStore'
import { hasLayerInfo } from '@/services/layerInfoService'
import { removeNonKatasterLayers, OSM_LAYER_ID } from '@/utils/osmBaseMap'
import { URKATASTER_LAYER_ID, getEmptyMapStyle, getUrkatasterDefId } from '@/stores/urkatasterLayerStyles'
import type { VectorLayer } from '@/models/mapLayer'
import { HoverController } from '@/utils/hoverController'
import { DurchfahrtCrossController } from '@/utils/durchfahrtCrossController'
import { GewerbeHighlightController } from '@/utils/gewerbeHighlightController'

// Pseudo layer id of the drop zone behind the last layer in the list
const LIST_END = '__list-end__'

export type HighlightEvent = {
    gemeindeId:string;
    artikel:string;
}

class ParzellenDetailControl {
    private map:mapboxgl.Map | null = null;
    private container:HTMLElement | null = null;

    onAdd(map:mapboxgl.Map){
        this.map = map;
        this.container = document.createElement('div');
        this.container.className = 'mapboxgl-ctrl mapboxgl-ctrl-group ctrl-parzellen-detail';

        const button = document.createElement('button');
        button.type = 'button';
        button.ariaLabel = 'Parzelle untersuchen';

        const span = document.createElement('span');
        span.className = 'mapboxgl-ctrl-icon';
        span.ariaHidden = 'true';
        span.title = 'Parzellen untersuchen';
        button.appendChild(span);

        this.container.appendChild(button);
        return this.container;
    }
    onRemove(){
        this.container?.parentNode?.removeChild(this.container);
        this.map = null;
    }
}

export default {
    setup() {
        const layerStore = useMapLayerStore()
        const dragFromId = ref<string | null>(null)
        const dragOverId = ref<string | null>(null)
        return { layerStore, dragFromId, dragOverId, hasLayerInfo, LIST_END }
    },
    data() {
        return {
            map: null as any | null,
            marker: null as any as mapboxgl.Marker,
            clickEnabled: false,
            hoverLayer: 'kataster_areas_1826v2',
            dynamicLayerPrefix: 'kataster-areas-',
            localDevMode: false,
            hoverController: null as HoverController | null,
            durchfahrtCrossController: null as DurchfahrtCrossController | null,
            gewerbeHighlightController: null as GewerbeHighlightController | null,
        }
    },
    mounted() {
        this.localDevMode = import.meta.env.VITE_SERVER_URL != null && import.meta.env.VITE_SERVER_URL != ''
        const previewStore = usePreviewStore()
        previewStore.init()
        this.layerStore.initLayers(import.meta.env.VITE_SERVER_URL ?? '', this.localDevMode || previewStore.preview, this.localDevMode)

        window.mapboxgl.accessToken = 'pk.eyJ1IjoiYmt0aGVnIiwiYSI6ImNrZ3dnZnpkazA5d3AyeXBmNGhwdTZrbzYifQ.brEDeLH2Z1BPGZmQNcqwSQ';
        this.map = new window.mapboxgl.Map({
            container: 'map',
            // Data-preview: no Mapbox style content at all, every layer (incl. 1826) is a vector layer
            style: this.localDevMode ? getEmptyMapStyle() : 'mapbox://styles/bktheg/ckgxnl0qt2jmb19pgsoo0xqdp',
            center: [7.464, 51.514],
            zoom: 13.75,
            hash: true,
            pitchWithRotate: false,
            dragRotate: false,
            dragPan: true,
            touchPitch: false,
            customAttribution:"Christopher Jung"
        });

        this.setupGewerbeHighlight();

        this.map.on('load', () => {
            if( previewStore.preview && !this.localDevMode ) {
                // Preview: the OSM vector layer replaces the Mapbox style's own content as "Heute"
                removeNonKatasterLayers(this.map)
            }

            this.layerStore.addAllToMap(this.map)
            if( this.localDevMode || previewStore.preview ) {
                this.layerStore.enableLayer(OSM_LAYER_ID, this.map)
            }
            if( this.localDevMode ) {
                this.layerStore.enableLayer(URKATASTER_LAYER_ID, this.map)
            }
            // Layers may have been enabled before the style was ready; make sure "Heute" is
            // greyed out if something sits above it.
            this.layerStore._applyEmphasis(this.map)

            this.layerStore.updateDisabledStatus(this.map)

            document.getElementsByClassName('ctrl-parzellen-detail').item(0)?.addEventListener('click', () => {
                this.clickEnabled = !this.clickEnabled;
            });

            this.setupHover();
            this.setupDurchfahrtCross();
        });

        // Only user-initiated moves carry an originalEvent (drag, wheel, +/- buttons); programmatic
        // fitBounds/flyTo do not. Lets views react once the user takes over the camera.
        this.map.on('movestart', (e:any) => {
            if (e.originalEvent) this.emitter.emit('map-user-move');
        });
        this.map.on('zoom', () => this.layerStore.updateDisabledStatus(this.map));
        // Panning does not change zoom, so re-evaluate the bbox-based disabling on moveend too.
        this.map.on('moveend', () => this.layerStore.updateDisabledStatus(this.map));
        // The zoom that frames a layer's extent depends on the viewport size.
        this.map.on('resize', () => this.layerStore.updateDisabledStatus(this.map));
        // A vector layer's tilejson bounds arrive asynchronously; re-evaluate once a source
        // finishes loading so the layer greys out immediately if the viewport is already outside it.
        this.map.on('sourcedata', (e:any) => {
            if (e.isSourceLoaded) this.layerStore.updateDisabledStatus(this.map);
        });

        const nav = new window.mapboxgl.NavigationControl();
        this.map.addControl(nav, 'top-left');

        const scale = new window.mapboxgl.ScaleControl({
            maxWidth: 100,
            unit: 'metric'
        });
        this.map.addControl(scale);
        this.map.addControl(
            new window.mapboxgl.GeolocateControl({
                positionOptions: {
                    enableHighAccuracy: true
                },
                trackUserLocation: true,
                showUserHeading: true
            }), 'top-left'
        );
        this.map.addControl(new ParzellenDetailControl(), 'top-left');

        this.emitter.on("map-highlight-location", (target:any) => {
            if( this.marker ) {
                this.marker.remove();
            }
            if( target.location.length > 2 ) {
                const loc = target.location as number[][];
                const latlng = [loc[0], loc[2]];
                this.fitBoundsAfterLayout(latlng);
            }
            else if( Array.isArray(target.location[0]) ) {
                const loc = target.location as number[][];
                const latlng = [loc[0], loc[1]];
                this.fitBoundsAfterLayout(latlng);
            }
            else {
                this.marker = new window.mapboxgl.Marker()
                    .setLngLat(target.location as [number, number])
                    .addTo(this.map);
                if( target.zoom ) {
                    this.map.flyTo({center: target.location, zoom: target.zoom});
                }
                else {
                    this.map.flyTo({center: target.location});
                }
            }
        });

        this.emitter.on('map-highlight-areas', (target:HighlightEvent) => {
            if( this.map.loaded() ) {
                this.onHighlightAreas(target);
            }
            else {
                this.map.on('load', () => this.onHighlightAreas(target));
            }
        })

        this.emitter.on('map-enable-layer', (layerId:string) => {
            const enable = () => this.layerStore.enableLayer(layerId, this.map);
            if( this.map.loaded() ) {
                enable();
            }
            else {
                this.map.on('load', enable);
            }
        });

        this.emitter.on('map-highlight-buildings', (buildingIds:number[] | null) => {
            if( buildingIds && buildingIds.length > 0 ) {
                this.gewerbeHighlightController?.setTargets(buildingIds);
            }
            else {
                this.gewerbeHighlightController?.clear();
            }
        });

        this.emitter.on("map-resize", () => {
          setTimeout(() => this.map.resize(), 50)
        });
    },

    beforeUnmount() {
        this.dragFromId = null
        this.dragOverId = null
        this.hoverController?.teardown()
        this.durchfahrtCrossController?.teardown()
        this.gewerbeHighlightController?.teardown()
    },

    watch: {
        clickEnabled(newVal: boolean) {
            if (!newVal) {
                this.hoverController?.clearAll()
            }
        },
    },

    methods: {
        // The sidebar may appear/disappear with the route, which changes the map's size. Let the DOM
        // update and re-measure the canvas first, otherwise fitBounds computes the zoom for the old size.
        async fitBoundsAfterLayout(bounds:any) {
            await nextTick();
            this.map.resize();
            this.map.fitBounds(bounds);
        },

        onDragStart(id: string, e: DragEvent): void {
            if (!e.dataTransfer) return
            this.dragFromId = id
            e.dataTransfer.effectAllowed = 'move'
        },

        onDragEnd(): void {
            this.dragFromId = null
            this.dragOverId = null
        },

        onDragEnter(id: string): void {
            if (!this.dragFromId) return
            this.dragOverId = id
        },

        onDragLeave(id: string, e: DragEvent): void {
            const target = e.currentTarget as Element | null
            if (target?.contains(e.relatedTarget as Node | null)) return
            if (this.dragOverId === id) this.dragOverId = null
        },

        onDrop(targetId: string): void {
            if (!this.dragFromId || this.dragFromId === targetId) return
            this.layerStore.reorderLayer(this.dragFromId!, targetId === LIST_END ? null : targetId, this.map)
            this.dragFromId = null
            this.dragOverId = null
        },

        layerCheckboxId(id: string): string {
            if (id === 'heute') return 'layerHeute'
            return 'layer' + id.replace(/-/g, '')
        },

        setupHover() {
            this.hoverController = new HoverController({
                map: this.map,
                getLayers: () => this.layerStore.layers,
                isEnabled: () => this.clickEnabled,
                navigate: (route) => router.push(route),
            });
            this.hoverController.setup();
        },

        setupDurchfahrtCross() {
            const getLayer = () => this.layerStore.layers.find(l => l.id === 'vector-do1914');
            if (!getLayer()) return;
            this.durchfahrtCrossController = new DurchfahrtCrossController({
                map: this.map,
                getLayer,
            });
            this.durchfahrtCrossController.setup();
        },

        setupGewerbeHighlight() {
            const getLayer = () => this.layerStore.layers.find(l => l.id === 'vector-do1914');
            if (!getLayer()) return;
            this.gewerbeHighlightController = new GewerbeHighlightController({
                map: this.map,
                getLayer,
            });
            this.gewerbeHighlightController.setup();
        },

        // Source and anchor (style layer the highlight sits below) of the 1826 areas: the Mapbox
        // style in normal mode, the vector-urkataster layer in data-preview.
        highlightTarget(): { source: string, anchor: string | undefined } {
            if( !this.localDevMode ) {
                return { source: 'composite', anchor: 'Kataster-Gebaeude' }
            }
            const layer = this.layerStore.layers.find(l => l.id === URKATASTER_LAYER_ID) as VectorLayer | undefined
            return { source: URKATASTER_LAYER_ID, anchor: layer ? getUrkatasterDefId(layer, 'Kataster-Gebaeude') : undefined }
        },

        // Keep the highlight below the building fill; without that layer on the map it stays on top.
        moveHighlightLayer(id:string, anchor:string | undefined) {
            if( anchor && this.map?.getLayer(anchor) != null ) {
                this.map.moveLayer(id, anchor)
            }
        },

        onHighlightAreas(target:HighlightEvent) {
            if( this.map?.getLayer(this.dynamicLayerPrefix+'highlight') == null ) {
                const { source, anchor } = this.highlightTarget()
                this.map?.addLayer({
                    'id': this.dynamicLayerPrefix+'highlight-fill',
                    'type': 'fill',
                    'source': source,
                    'source-layer': this.hoverLayer,
                    'layout': {},
                    'paint': {
                        'fill-color': '#DD7744',
                        'fill-opacity':0.15
                    },
                    'filter': false
                });
                this.moveHighlightLayer(this.dynamicLayerPrefix+'highlight-fill', anchor)

                this.map?.addLayer({
                    'id': this.dynamicLayerPrefix+'highlight',
                    'type': 'line',
                    'source': source,
                    'source-layer': this.hoverLayer,
                    'layout': {},
                    'paint': {
                        'line-color': '#DD7744',
                        'line-width': 2,
                        'line-opacity':1
                    },
                    'filter': false
                });
                this.moveHighlightLayer(this.dynamicLayerPrefix+'highlight', anchor)
            }

            if( target != null ) {
                this.map?.setFilter(this.dynamicLayerPrefix+'highlight',[
                            'all',['match',['get','artikel'],[target.artikel],true,false],['match',['get','gemeinde'],[target.gemeindeId],true,false]]
                );

                this.map?.setFilter(this.dynamicLayerPrefix+'highlight-fill',[
                            'all',['match',['get','artikel'],[target.artikel],true,false],['match',['get','gemeinde'],[target.gemeindeId],true,false]]
                );
            }
            else {
                this.map?.setFilter(this.dynamicLayerPrefix+'highlight', false);
                this.map?.setFilter(this.dynamicLayerPrefix+'highlight-fill', false);
            }
        }
    }
}
</script>
<template>
    <div id='map' :class="clickEnabled ? 'map-cursor-parzellen-info' : ''"></div>
    <nav id='layer' :class="{ dragging: !!dragFromId }">
        <template v-for="layer of layerStore.layers" :key="layer.id">
            <div v-if="!layer.parentId"
                 :draggable="layer.sortable"
                 :class="{ 'drop-target': dragOverId === layer.id && dragFromId !== layer.id, 'is-dragging': dragFromId === layer.id }"
                 @dragstart="onDragStart(layer.id, $event)"
                 @dragend="onDragEnd"
                 @dragenter="onDragEnter(layer.id)"
                 @dragleave="onDragLeave(layer.id, $event)"
                 @dragover.prevent
                 @drop.prevent="onDrop(layer.id)">
                <span v-if="layer.sortable" class="drag-handle">⠿</span>
                <label :class="layer.disabled ? 'disabled' : ''">
                    <input type="checkbox" value="true" :id="layerCheckboxId(layer.id)" v-model="layer.visible" @change="layerStore.toggleLayer(layer.id, map)"/>{{layer.name}}
                </label>
                <button v-if="layer.canZoomToExtent" type="button" class="layer-info-btn layer-zoom-btn" title="Auf Kartenebene zoomen" aria-label="Auf Kartenebene zoomen" @click="layerStore.zoomToLayer(layer.id, map)"><svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M1.5 5.5v-4h4M10.5 1.5h4v4M14.5 10.5v4h-4M5.5 14.5h-4v-4"/></svg></button>
                <router-link v-if="hasLayerInfo(layer.id)" class="layer-info-btn" :to="{ name: 'layer-info', params: { layername: layer.id } }" title="Informationen zur Kartenebene">i</router-link>
                <div v-for="child of layerStore.layers.filter(l => l.parentId === layer.id)" :key="child.id">
                    <label :class="child.disabled ? 'disabled' : ''">
                        <input type="checkbox" value="true" :id="layerCheckboxId(child.id)" v-model="child.visible" @change="layerStore.toggleLayer(child.id, map)"/>{{child.name}}
                    </label>
                    <button v-if="child.canZoomToExtent" type="button" class="layer-info-btn layer-zoom-btn" title="Auf Kartenebene zoomen" aria-label="Auf Kartenebene zoomen" @click="layerStore.zoomToLayer(child.id, map)"><svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M1.5 5.5v-4h4M10.5 1.5h4v4M14.5 10.5v4h-4M5.5 14.5h-4v-4"/></svg></button>
                    <router-link v-if="hasLayerInfo(child.id)" class="layer-info-btn" :to="{ name: 'layer-info', params: { layername: child.id } }" title="Informationen zur Kartenebene">i</router-link>
                </div>
            </div>
        </template>
        <!-- Drop zone behind the last layer, only present while dragging -->
        <div v-if="dragFromId" class="drop-end"
             :class="{ 'drop-target': dragOverId === LIST_END }"
             @dragenter="onDragEnter(LIST_END)"
             @dragleave="onDragLeave(LIST_END, $event)"
             @dragover.prevent
             @drop.prevent="onDrop(LIST_END)">&nbsp;</div>
    </nav>
</template>

<style scoped>
    #map {height:100%;position:absolute;top:0;bottom:0;left:0;right:0}

    #layer {
        background-color:hsla(0,0%,100%,.5);
        position: absolute;
        z-index: 1;
        top: 4em;
        right: 0px;
        min-width:9em
    }

    #layer div {
        color: #404040;
        display: block;
        margin: 0;
        padding: 0;
        padding: 0em 1em .0em;
        text-decoration: none;
        border-bottom: 1px solid rgba(0, 0, 0, 0.25);
        text-align: left;
    }

    #layer > div {
        padding: .5em .7em .4em;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        column-gap: 0.5em;
    }

    #layer div:last-child {
        border: none;
    }

    #layer label {
        flex: 1 1 auto;
        cursor: pointer;
        display: flex;
        align-items: center;
        gap: 0.4em;
    }

    #layer label input[type=checkbox] {
        flex: 0 0 auto;
        margin: 0;
    }

    label.disabled {
        color:darkgray
    }

    .layer-info-btn {
        flex: 0 0 auto;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 1.4em;
        height: 1.4em;
        text-align: center;
        border-radius: 3px;
        color: #808080;
        font-size: 0.85em;
        font-style: italic;
        font-family: Georgia, 'Times New Roman', serif;
        text-decoration: none;
        cursor: pointer;
        transition: background-color .12s ease, color .12s ease;
    }

    .layer-zoom-btn {
        border: none;
        background: none;
        padding: 0;
        margin-right: -0.35em;
    }

    .layer-info-btn:hover {
        background-color: rgba(0, 0, 0, 0.08);
        color: #303030;
    }

    #layer > div[draggable="true"] {
        cursor: grab;
    }

    .drag-handle {
        flex: 0 0 auto;
        color: #666;
        user-select: none;
    }

    #layer > div > div {
        flex-basis: 100%;
        display: flex;
        align-items: center;
        column-gap: 0.5em;
        padding-left: 2em;
    }

    #layer > div.drop-target {
        box-shadow: inset 0 2px 0 0 #4a90d9;
    }

    #layer > div.drop-end {
        min-height: 1.2em;
        padding-top: 0;
        padding-bottom: 0;
    }

    #layer > div.is-dragging {
        opacity: 0.5;
    }

    #layer.dragging > div * {
        pointer-events: none;
    }
</style>
<style>
    .map-cursor-parzellen-info .ctrl-parzellen-detail {
        background-color:var(--color-light-text);
    }
    .ctrl-parzellen-detail .mapboxgl-ctrl-icon {
        background-image:url('/infobutton.svg');
        background-size:26px 26px;
    }
    .map-cursor-parzellen-info .mapboxgl-canvas-container {
        cursor:url('/infobutton.svg') 5 5, help;
    }
</style>
