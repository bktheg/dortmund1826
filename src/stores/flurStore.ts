import { defineStore } from 'pinia'
import { fetchMetadata, INDEX_PATH } from '@/services/metadataService'
import type { InfoExport } from '@/services/infoService'
import { mapInfos,Info } from '@/services/infoService'

type AdminExport = {
    f:FlurExport[], // Fluren
    g:GemeindeExport[], // Gemeinden
    b:BuergermeistereiExport[], // Buergermeistereien
    k:KreisExport[] // Kreise
    s:KreisShardExport[] // Kreis shards
}

type KreisShardExport = {
    k:string, // kreis
    p:string // folder
}

type BuergermeistereiExport = {
    i:string, // id
    n:string // name
    k:string, // kreis
    a:InfoExport[] // infos
}

type KreisExport = {
    i:string, // id
    n:string, // name
    a:InfoExport[] // infos
}

type GemeindeExport = {
    b:string, // Buergermeisterei
    n:string, // name
    i:string, // id
    qv:string, // quelle vermessung
    qb:string, // quelle flurbuch
    qm:string, // quelle mutterrollen
    qg:string, // quelle gueterverzeichnis
    bb:number[], // bbox
    a:InfoExport[] // infos
    hb?:boolean // haeuserbuch
}

type FlurExport = {
    g:string, // Gemeinde
    n:number, // Nr
    name:string,
    qmap:string,
    box:number[],
    lt:string
}

export class Flur {
    constructor(
        public nr:number, 
        public name:string, 
        public gemeindeId:string, 
        public quelleUrkarten:string, 
        public bbox:number[],
        public gemeinde:Gemeinde,
        public legalText:string) {}
}

export class Gemeinde {
    constructor(
        public id:string, 
        public name:string, 
        public buergermeisterei:Buergermeisterei, 
        public quelleVermessung:string, 
        public quelleFlurbuch:string, 
        public quelleMutterrollen:string,
        public quelleGueterverzeichnis:string,
        public bbox:number[],
        public infos:Info[],
        public haeuserbuch:boolean) {}
}

export class Buergermeisterei {
    constructor(
        public id:string, 
        public name:string,
        public kreis:Kreis,
        public infos:Info[]) {}
}

export class Kreis {
    constructor(
        public id:string, 
        public name:string,
        public infos:Info[]) {}
}

const NULL_KREIS = new Kreis('', '', [])
const NULL_BMSTR = new Buergermeisterei('', '', NULL_KREIS, [])

function byName(a:{name:string}, b:{name:string}):number {
    return a.name.localeCompare(b.name, 'de')
}

function mapIndex(data:AdminExport) {
    const kreise = data.k.map(k => new Kreis(k.i, k.n, mapInfos(k.a))).sort(byName)

    const buergermeistereien:Buergermeisterei[] = []
    for( const b of data.b ) {
        const kreis = kreise.find(k => k.id == b.k)
        if( !kreis ) {
            console.log("Unbekannter Kreis", b.k);
            continue;
        }
        buergermeistereien.push(new Buergermeisterei(b.i, b.n, kreis, mapInfos(b.a)))
    }
    buergermeistereien.sort((a,b) => kreise.indexOf(a.kreis)-kreise.indexOf(b.kreis) || byName(a,b))

    const gemeinden:Gemeinde[] = []
    for( const g of data.g ) {
        const buergermeisterei = buergermeistereien.find(b => b.id == g.b)
        if( !buergermeisterei ) {
            console.log("Unbekannte Buergermeisterei", g.b);
            continue;
        }
        gemeinden.push(new Gemeinde(g.i,g.n,buergermeisterei,g.qv,g.qb,g.qm,g.qg,g.bb, mapInfos(g.a),g.hb ?? false))
    }
    gemeinden.sort((a,b) => buergermeistereien.indexOf(a.buergermeisterei)-buergermeistereien.indexOf(b.buergermeisterei) || byName(a,b))

    const flure:Flur[] = []
    for( const f of data.f ) {
        const gemeinde = gemeinden.find(g => g.id == f.g)
        if( !gemeinde ) {
            console.log("Unbekannte Gemeinde", f.g);
            continue;
        }
        flure.push(new Flur(f.n,f.name,f.g,f.qmap,f.box,gemeinde,f.lt))
    }
    flure.sort((a,b) => gemeinden.indexOf(a.gemeinde)-gemeinden.indexOf(b.gemeinde) || a.nr-b.nr)

    const kreisFolders = new Map(data.s.map(s => [s.k, s.p]))

    return { kreise, buergermeistereien, gemeinden, flure, kreisFolders }
}

export const useFlurStore = defineStore({
    id: 'flur',
    state: () => ({
        flure: [] as Flur[],
        gemeinden: [] as Gemeinde[],
        buergermeistereien: [] as Buergermeisterei[],
        kreise: [] as Kreis[],
        kreisFolders: new Map<string,string>(),
        request: null as Promise<void>|null,
        loading: false,
        error: null as unknown,
    }),
    getters: {
        getFlure: (state) => {
            return () => state.flure
        },
        getFlurById: (state) => (gemeindeId:string, flurId:number):Flur => (state.flure.filter((f) => f.gemeindeId == gemeindeId && f.nr == flurId)[0]),
        getGemeindeById: (state) => (gemeindeId:string):Gemeinde => {
                if( state.loading ) {
                    return new Gemeinde('','',NULL_BMSTR,'','','','',[],[], false)
                }
                const gemeinde = state.gemeinden.find(g => g.id == gemeindeId)
                if( !gemeinde ) {
                    throw new Error("Unknown: Gemeinde "+gemeinde);
                }
                return gemeinde;
        },
        getBuergermeistereiById: (state) => (bmstrId:string):Kreis => {
                if( state.loading ) {
                    return NULL_BMSTR
                }
                const bmstr = state.buergermeistereien.find(b => b.id == bmstrId)
                if( !bmstr ) {
                    throw new Error("Unknown: Buergermeisterei "+bmstr);
                }
                return bmstr;
        },
        getKreisById: (state) => (kreisId:string):Kreis => {
                if( state.loading ) {
                    return NULL_KREIS
                }
                const kreis = state.kreise.find(k => k.id == kreisId)
                if( !kreis ) {
                    throw new Error("Unknown: Kreis "+kreis);
                }
                return kreis;
        }
    }, 
    actions: {
        fetchFlure():Promise<void> {
            if( this.request ) {
                return this.request
            }
            if( this.kreisFolders.size > 0 ) {
                return Promise.resolve()
            }
            this.loading = true
            this.error = null
            this.request = fetchMetadata<AdminExport>(INDEX_PATH)
                .then(data => { Object.assign(this.$state, mapIndex(data)) })
                .catch(error => { this.error = error })
                .finally(() => {
                    this.loading = false
                    this.request = null
                })
            return this.request
        },
        async fetchKreisFolders():Promise<string[]> {
            await this.fetchFlure()
            if( this.error ) {
                throw this.error
            }
            return [...this.kreisFolders.values()]
        },
        async fetchGemeindeFolder(gemeindeId:string):Promise<string> {
            await this.fetchKreisFolders()
            const gemeinde = this.gemeinden.find(g => g.id == gemeindeId)
            const folder = gemeinde && this.kreisFolders.get(gemeinde.buergermeisterei.kreis.id)
            if( !folder ) {
                throw new Error(`Unbekannte Gemeinde: ${gemeindeId}`)
            }
            return folder
        }
    }
  })