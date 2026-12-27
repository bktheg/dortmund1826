import { defineStore } from 'pinia'
import { useFlurStore } from '@/stores/flurStore'
import { fetchFromAllKreise } from '@/services/metadataService'

type AllParzellenExport = {
    n:string, // nr
    a:string, // mutterrolle (artikel)
    p:number[]// position
}

class Parzelle {
    constructor(public gemeindeId:string, public flur:number, public parzelle:string, public artikel:string, public location:number[]) {}
}

export const useAllParzellenStore = defineStore({
    id: 'allParzellen',
    state: () => ({
      parzellen: [] as Parzelle[],
      loading: false,
      error: null as unknown
    }),
    actions: {
      async fetchAllParzellen() {
        if( this.loading || this.parzellen.length > 0 ) {
            return;
        }
        this.loading = true
        this.parzellen = []
        try {
            const flurStore = useFlurStore()
            const folders = await flurStore.fetchKreisFolders()
            const kreisExports = await fetchFromAllKreise<Record<string,Record<string,AllParzellenExport[]>>>(folders, 'allparzellen.json')
            const parzellenResult = []
            for( const parzellenExport of kreisExports ) {
                for( const gemeinde in parzellenExport ) {
                    for( const flur in parzellenExport[gemeinde] ) {
                        for( const p of parzellenExport[gemeinde][flur] ) {
                            parzellenResult.push(new Parzelle(gemeinde, parseInt(flur), p.n, p.a, p.p))
                        }
                    }
                }
            }
            // Hits are listed and capped in store order: the Gemeinden as in the admin hierarchy
            const position = new Map(flurStore.gemeinden.map((g, i) => [g.id, i]))
            parzellenResult.sort((a,b) => (position.get(a.gemeindeId) ?? 0) - (position.get(b.gemeindeId) ?? 0))
            this.parzellen = parzellenResult;
        } catch (error) {
          this.error = error
        } finally {
          this.loading = false
        }
      }
    }
  })