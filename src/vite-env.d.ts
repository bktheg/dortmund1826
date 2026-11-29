interface ViteTypeOptions {
}

interface ImportMetaEnv {
  readonly VITE_SERVER_URL: string
  readonly VITE_OSM_VECTOR_TILEJSON_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}