---
project_name: 'dortmund1826'
user_name: 'Christopher'
date: '2026-06-22'
sections_completed: ['technology_stack', 'language_rules', 'framework_rules', 'testing_rules', 'quality_rules', 'workflow_rules', 'anti_patterns']
status: 'complete'
rule_count: 37
optimized_for_llm: true
---

# Project Context for AI Agents

_This file contains critical rules and patterns that AI agents must follow when implementing code in this project. Focus on unobvious details that agents might otherwise miss._

---

## Technology Stack & Versions

- **Vue** ^3.5.39 — Composition API (`<script setup lang="ts">`) is the project standard
- **TypeScript** ~5.9.3 — `allowJs: true`, `strict: true`, `verbatimModuleSyntax: true`, ES2019 lib, `@/` alias for `src/`
- **Vite** ^8.1.3 — build tool; `__APP_VERSION__` global defined via `vite.config.ts`
- **Vue Router** 4.5 — web history mode; all routes except home use lazy `import()`
- **Pinia** 2.0.17 — `defineStore({ id, state, actions })` pattern; no getters pattern established
- **Mapbox GL** v2.15.0 — loaded via CDN script tag in `index.html`, NOT an npm package; `@types/mapbox-gl` provides TS types only
- **Axios** 1.7.9 + vue-axios 3.4.1 — HTTP client; imported directly as `axios`, not from vue instance
- **mitt** 3.0.0 — event bus; provided app-wide via `app.provide('emitter', emitter)`, consumed with `inject('emitter')`
- **vue-final-modal** 4.4.4 — modal system; requires `<ModalsContainer />` in App root template
- **Lodash** 4.17.21 — imported as named sub-module (`import _debounce from 'lodash/debounce'`)
- **vue3-treeselect** 0.1.10 + local vendored copy in `src/components/treeselect/` (JS, not TS)
- **vue-easy-spinner** 0.1.0 — registered globally with prefix `easy`
- **Data API**: JSON files fetched from `import.meta.env.VITE_SERVER_URL`; cache-busted with `?v=${__APP_VERSION__}`. Kataster metadata uses format v2 (genmap `docs/metadata-format-v2.md`): `metadata/index.json` plus one folder per Kreis; its URLs are built only in `src/services/metadataService.ts`

## Critical Implementation Rules

### Language-Specific Rules

- Always use `<script setup lang="ts">` — this is the project standard; do not use the Options API for new code
- Import path alias `@/` resolves to `src/` — prefer it over relative paths for cross-directory imports
- `allowJs: true` is set — vendored JS in `src/components/treeselect/` may require `// @ts-ignore` on imports from it
- `strict: true` and `verbatimModuleSyntax: true` are enabled in tsconfig — keep new code strict-null-safe and use `import type` for type-only imports
- `__APP_VERSION__` is a compile-time global injected by Vite — no need to import it, use directly in expressions
- Mapbox GL must be typed via `import type mapboxgl from 'mapbox-gl'` (types only) — never do a value import since there's no npm package; the runtime global is loaded by the CDN script
- Domain data from the API uses single-letter property names (e.g. `n`, `f`, `r`, `e`, `a`, `k`, `l`, `t`, `p`, `i`, `b`) — always define a typed `*Export` interface for raw API data and map it to a proper domain class; never use single-letter props in UI code
- Domain entities are ES classes with constructors (e.g. `Parzelle`, `Gemeinde`, `Flur`), not plain objects or interfaces — follow this pattern for new domain types
- Async data fetching uses `async/await` inside Pinia actions with explicit try/catch/finally; use the same pattern for new actions

### Framework-Specific Rules

**Vue Components:**
- Component files use PascalCase naming (e.g. `LoadingSpinner.vue`, `HaeuserbuchStreet.vue`)
- All new components must use `<script setup lang="ts">` only — no `export default {}` blocks
- The emitter (mitt) is injected via `inject('emitter') as Emitter<any>` — never import it directly
- `router.afterEach` emits `"map-resize"` on every route change — Map.vue listens for this; be aware when adding routes or navigation logic
- Lazy-load all new routes with `() => import(...)` — only HomeView is eagerly loaded

**Pinia Stores:**
- Pattern: `defineStore({ id: 'name', state: () => ({ ... }), actions: { ... } })`
- State uses native `Map<K,V>` and `Set<T>` (not plain objects) for keyed/unique data — follow this for new stores
- Guard against duplicate fetches: check loading state and existing data before fetching (see `fetchParzellen` pattern)
- Use `this.$patch(state => { ... })` when mutating nested Map/Set state
- Import stores in components with `useXxxStore()` and destructure reactive refs via `storeToRefs(store)`

**Vue Router:**
- Routes use named navigation (`{ name: 'routeName', params: { ... } }`) — use names, not hardcoded paths
- Watch `route.params` with `{ immediate: true }` to react to both initial load and navigation changes
- Use `onBeforeRouteUpdate` for in-component route change handling where appropriate

### Metadata Layout (format v2)

- `metadata/index.json` — `k`, `b`, `g`, `f` (hierarchy, ordered by id; `flurStore` sorts by name / Flur number) and `s` (`[{k, p, h}]`, the folder of each Kreis). Never hard-code Kreise
- `metadata/<kreis>/{allparzellen,eigentuemer,bezeichnungen}.json` — loaded from all Kreise and merged; `SearchView` loads only what the search type needs
- `metadata/<kreis>/{parzellen_<gemeinde>_<flur>,mutterrollen_<gemeinde>,haeuserbuch_<gemeinde>}.json` — loaded on demand; the store gets the folder from `flurStore.fetchGemeindeFolder()`
- `bb`/`box` are two-point boxes `[[minLng,minLat],[maxLng,maxLat]]`
- The legacy files at the root (`admin.json`, ...) are no longer read

### Testing Rules

- **Unit tests**: Vitest ^4.1.10 + @vue/test-utils + happy-dom (`test.environment` in `vite.config.ts`) — run with `npm test`
  - Test files live alongside source: `src/stores/*.spec.ts`, `src/services/*.spec.ts` (glob `src/**/*.spec.ts`; dev server helpers in `vite/*.spec.ts`)
  - Mock `axios` via factory: `vi.mock('axios', () => ({ default: { get: vi.fn() } }))` — use a real Pinia instance via `createPinia()` + `setActivePinia()` in `beforeEach`
  - Metadata test data is a frozen, trimmed subset of real data in `tests/fixtures/metadata-v2/`; unit tests must not depend on anything under `public/`
  - Highest value targets already covered: `infoService`, `quellenService`, `searchService` (SearchResult), `parzelleStore`
- **E2E tests**: Playwright ^1.44 in `e2e/` — Playwright starts its own server (`--mode e2e`, port 5174) which serves the data paths from the committed fixtures in `tests/fixtures/e2e/` (mirrors the server paths, trimmed real data, missing file = 404). Extend these fixtures when a test needs more data; never rely on `public/` or production. Mapbox GL still loads sprite and glyphs from Mapbox (access token in `Map.vue`); `.env.e2e` points the OSM tiles at a fixture
- Type checking is a separate gate covering three projects: `npm run type-check` runs `vue-tsc --noEmit` for `src` (root tsconfig) plus `-p tsconfig.config.json` (Vite/Vitest config) and `-p e2e/tsconfig.json` (Playwright tests); all three enable `strict` + `verbatimModuleSyntax`

### Code Quality & Style Rules

- No ESLint or Prettier config exists — there is no enforced formatter; follow the style visible in existing files
- Indentation: 4 spaces in `.vue` and `.ts` files (as seen throughout the codebase)
- No trailing comments explaining what code does — names should be self-explanatory
- UI display text is in **German** — all labels, button text, error messages, and user-facing strings must be German
- Domain terminology uses German names: `Gemeinde`, `Flur`, `Parzelle`, `Bürgermeisterei`, `Kreis`, `Eigentuemer`, `Haeuserbuch`, `Mutterrolle` — do not translate these to English in code
- File naming: views in `src/views/` use `*View.vue` suffix; stores in `src/stores/` use `*Store.ts` suffix; services in `src/services/` use `*Service.ts` suffix
- No linting script in `package.json` — `type-check` (`vue-tsc --noEmit`) is the only automated code quality check

### Development Workflow Rules

- **Dev server**: `npm run dev` (Vite, default port); `npm run preview` serves the built `dist/` on port 4173
- **Staging preview**: `npm run data-preview` — runs on port 4173 with `--mode staging` (uses `.env.staging` for `VITE_SERVER_URL`)
- **Production build**: `npm run build` — runs `vue-tsc --noEmit` and `vite build` in parallel via `npm-run-all`
- **Data sources**: `VITE_SERVER_URL` is empty by default (also without a `.env` file), so data URLs are relative. In dev and preview, `vite/devData.ts` proxies `/metadata/`, `/adressdaten/` and `/tilesets/` to https://dortmund1826.de and rewrites the tile URLs in `tilejson.json` (production sends no CORS headers). In `data-preview` (mode `staging`) there is no proxy. In production the built app and its data are served from the same domain. No data files belong in `public/`
- **Version** is taken from `package.json` `"version"` field (`npm_package_version`) and exposed as `__APP_VERSION__` — bump `package.json` version when releasing; the value is appended as `?v=` on all data JSON requests for cache busting
- No CI/CD config detected in the repository
- Git branch: working on `main` directly (no feature branch convention observed)

### Critical Don't-Miss Rules

- **Never import mapbox-gl as a value** — it is not an npm dependency; only `import type` is valid. The `mapboxgl` global is available at runtime via the CDN script in `index.html`
- **Never use single-letter API field names in UI or business logic** — define `*Export` types for raw data and map to domain classes immediately after fetch (see `parzelleStore.ts`)
- **Never use Options API for new components** — the project standard is `<script setup lang="ts">` exclusively
- **Do not mutate nested `Map`/`Set` state in Pinia directly** — use `this.$patch(state => { ... })` to ensure reactivity
- **`__APP_VERSION__` is not typed** — declare it in `src/env.d.ts` if TypeScript complains: `declare const __APP_VERSION__: string`
- **Map style and layers** — the map starts with an empty inline style (`getEmptyMapStyle()`); every layer is added by `mapLayerStore`. Vector layers (1610, 1826 `vector-urkataster`, 1914, "Heute" `vector-osm`) use `{layerId}` as source and `{layerId}-…` as style layer ids; WMS layers use `wms-{id}-layer` / `wms-{id}-source`
- **Do not delete the old Mapbox style `ckgxnl0qt2jmb19pgsoo0xqdp` in Mapbox Studio** — the sprite with the area patterns is still loaded from it
- **Preview switch stays** — `?preview=1` / `?preview=0` (`previewStore`, initialised in `Map.vue`) is the permanent feature switch for testing new features. Keep it, also while no feature depends on it: it is not dead code
- **All user-visible text must be in German** — do not introduce English strings in templates or computed labels

---

## Usage Guidelines

**For AI Agents:**
- Read this file before implementing any code
- Follow ALL rules exactly as documented
- When in doubt, prefer the more restrictive option
- Update this file if new patterns emerge

**For Humans:**
- Keep this file lean and focused on agent needs
- Update when technology stack changes
- Review quarterly for outdated rules
- Remove rules that become obvious over time

Last Updated: 2026-06-22 (testing section updated after initial test suite added)
