import { defineStore } from 'pinia'
import { useFlurStore } from '@/stores/flurStore'
import { fetchFromAllKreise } from '@/services/metadataService'

export type BezeichnungExport = {
    g:string,
    f:number,
    n:string,
    t:number,
    l:number[]
}

export const useBezeichnungStore = defineStore({
    id: 'bezeichnung',
    state: () => ({
      bezeichnungen: [] as BezeichnungExport[],
      loading: false,
      error: null as unknown
    }),
    actions: {
      async fetchBezeichnungen() {
        if( this.loading || this.bezeichnungen.length > 0 ) {
            return;
        }
        this.bezeichnungen = []
        this.loading = true
        try {
            const folders = await useFlurStore().fetchKreisFolders()
            const kreisExports = await fetchFromAllKreise<BezeichnungExport[]>(folders, 'bezeichnungen.json')
            this.bezeichnungen = kreisExports.flat()
        } catch (error) {
          this.error = error
        } finally {
          this.loading = false
        }
      }
    }
  })