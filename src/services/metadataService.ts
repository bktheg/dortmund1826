import axios from 'axios'

export const INDEX_PATH = 'metadata/index.json'

function metadataUrl(path:string):string {
    return import.meta.env.VITE_SERVER_URL+`/${path}?v=${__APP_VERSION__}`
}

export async function fetchMetadata<T>(path:string):Promise<T> {
    const response = await axios.get(metadataUrl(path))
    // A missing file can be answered with the SPA's index.html and status 200
    if( typeof response.data !== 'object' || response.data === null ) {
        throw new Error('Keine JSON-Daten: '+path)
    }
    return response.data as T
}

/** Loads the file of the same name from every Kreis folder; fails if any Kreis fails. */
export function fetchFromAllKreise<T>(folders:string[], file:string):Promise<T[]> {
    return Promise.all(folders.map(folder => fetchMetadata<T>(folder+file)))
}
