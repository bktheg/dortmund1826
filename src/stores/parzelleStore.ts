import { defineStore, storeToRefs } from 'pinia'
import { useFlurStore } from '@/stores/flurStore'
import { fetchMetadata } from '@/services/metadataService'
import type { InfoExport } from '@/services/infoService'
import { mapInfos,Info } from '@/services/infoService'

type ParzelleBuildingExport = {
    b:string, // Bezeichnung
    n:string // hnr
}

type ParzelleSubareaExport = {
    e:string, // eigentuemer
    a:string, // mutterrolle (artikel)
    t?:string, // typ
    k?:string, // klasse
    f?:string, // flaeche
    r?:string|null // reinertrag
}

type ParzelleExport = {
    n:string, // nr
    f:string, // flaeche
    r:string, // reinertrag
    e:string, // eigentuemer
    a:string, // mutterrolle (artikel)
    k:string, // klasse
    l:string, // lage,
    t:string, // typ
    p:number[],// position
    i:InfoExport[], // infos
    b:ParzelleBuildingExport[], // buildings
    u:ParzelleSubareaExport[] // Unterflächen (subareas)
}

export class ParzelleBuilding {
    constructor(public bezeichnung:string, public hnr:string) {}
}

export class ParzelleSubarea {
    constructor(
        public eigentuemer:string,
        public artikelNr:string,
        public typ?:string,
        public klasse?:string,
        public flaeche?:string,
        public reinertrag?:string|null) {}
}

export class Parzelle {
    constructor(
        public gemeindeId:string,
        public flur:number,
        public parzelle:string,
        public eigentuemer:string,
        public artikelNr:string,
        public flaeche:string,
        public reinertrag:string,
        public typ:string,
        public klasse:string,
        public lage:string,
        public position:number[],
        public info:Info[],
        public buildings:ParzelleBuilding[],
        public subareas:ParzelleSubarea[]) {}
}


export const useParzelleStore = defineStore({
    id: 'parzelle',
    state: () => ({
      parzellen: new Map<string,Map<number,Parzelle[]>>(),
      loading: new Set<string>(),
      error: null as unknown
    }),
    actions: {
      async fetchParzellen(gemeinde:string, flur:number) {
        const loadingId = `${gemeinde}-${flur}`;
        if( this.loading.has(loadingId) || (this.parzellen.has(gemeinde) && this.parzellen.get(gemeinde)?.has(flur)) || !gemeinde || !flur) {
            return;
        }
        this.loading.add(loadingId);
        try {
            const folder = await useFlurStore().fetchGemeindeFolder(gemeinde)
            const parzellenExport = await fetchMetadata<ParzelleExport[]>(`${folder}parzellen_${gemeinde}_${flur}.json`)

            const result:Parzelle[] = [];
            for( const p of parzellenExport ) {
                const infos = mapInfos(p.i);
                const subareas = p.u == null ? [] : p.u.map(u => new ParzelleSubarea(u.e, u.a, u.t, u.k, u.f, u.r));
                result.push(new Parzelle(gemeinde, flur, p.n, p.e, p.a, p.f, p.r, p.t, p.k, p.l, p.p, infos, p.b == null ? [] : p.b.map(b => new ParzelleBuilding(b.b, b.n)), subareas));
            }

            this.$patch((state) => {
                if( !this.parzellen.has(gemeinde) ) {
                    this.parzellen.set(gemeinde, new Map<number, Parzelle[]>());
                }
                this.parzellen.get(gemeinde)?.set(flur, result);
            });
        } catch (error) {
          this.error = error
        } finally {
          this.loading.delete(loadingId)
        }
      }
    }
  })