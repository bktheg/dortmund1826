import { defineStore } from 'pinia'
import { useFlurStore } from '@/stores/flurStore'
import { fetchFromAllKreise } from '@/services/metadataService'

type EigentuemerExport = {
    id:string,
    n:string
}

class Eigentuemer {
    constructor(public gemeindeId:string, public id:string, public name:string) {}
}

// A few entries have no name; they go first, as in the former global file
function compareNames(a?:string, b?:string):number {
    if( a === undefined || b === undefined ) {
        return Number(b === undefined) - Number(a === undefined)
    }
    return a.localeCompare(b, 'de')
}

export const useEigentuemerStore = defineStore({
    id: 'eigentuemer',
    state: () => ({
      eigentuemer: [] as Eigentuemer[],
      loading: false,
      error: null as unknown
    }),
    actions: {
      async fetchEigentuemer() {
        if( this.loading || this.eigentuemer.length > 0 ) {
            return;
        }
        this.loading = true
        this.eigentuemer = []
        try {
            const folders = await useFlurStore().fetchKreisFolders()
            const kreisExports = await fetchFromAllKreise<Record<string,EigentuemerExport[]>>(folders, 'eigentuemer.json')
            const eigentuemerResult = []
            for( const eigentuemerExport of kreisExports ) {
                for( const gemeinde in eigentuemerExport ) {
                    eigentuemerResult.push(...eigentuemerExport[gemeinde].map(e => new Eigentuemer(gemeinde, e.id, e.n)))
                }
            }
            // Hits are listed and capped in store order: by Gemeinde id, then by name
            eigentuemerResult.sort((a,b) => a.gemeindeId < b.gemeindeId ? -1 : a.gemeindeId > b.gemeindeId ? 1 : compareNames(a.name, b.name))
            this.eigentuemer = eigentuemerResult;
        } catch (error) {
          this.error = error
        } finally {
          this.loading = false
        }
      }
    }
  })