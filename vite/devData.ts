import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { resolve, sep } from 'node:path'
import type { Plugin } from 'vite'

export const DATA_ORIGIN = 'https://dortmund1826.de'

const DATA_PATH = /^\/(metadata|adressdaten|tilesets)\//

export type DataSource = 'production' | 'fixtures' | 'none'

export function dataSourceFor(mode: string): DataSource {
    if (mode === 'staging') return 'none'
    return mode === 'e2e' ? 'fixtures' : 'production'
}

export function isDataPath(url: string): boolean {
    return DATA_PATH.test(url)
}

/** Production tilejson holds absolute tile URLs, which the browser blocks (no CORS headers). */
export function rewriteTileJson(body: string, localOrigin: string): string {
    return body.split(DATA_ORIGIN).join(localOrigin)
}

function isTileJson(url: string): boolean {
    return url.split('?')[0].endsWith('/tilejson.json')
}

function isJson(body: string): boolean {
    try {
        JSON.parse(body)
        return true
    } catch {
        return false
    }
}

function localOrigin(req: IncomingMessage): string {
    const protocol = 'encrypted' in req.socket ? 'https' : 'http'
    return `${protocol}://${req.headers.host}`
}

export async function proxyToProduction(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = req.url ?? '/'
    if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.statusCode = 405
        res.end()
        return
    }
    try {
        const upstream = await fetch(DATA_ORIGIN + url, { method: req.method, signal: AbortSignal.timeout(30000) })
        let body: Buffer = Buffer.from(await upstream.arrayBuffer())
        // Production labels tilejson as binary and may answer a missing file with index.html
        if (upstream.ok && isTileJson(url) && isJson(body.toString('utf8'))) {
            body = Buffer.from(rewriteTileJson(body.toString('utf8'), localOrigin(req)))
        }
        res.statusCode = upstream.status
        const contentType = upstream.headers.get('content-type')
        if (contentType) res.setHeader('Content-Type', contentType)
        res.end(body)
    } catch (error) {
        res.statusCode = 502
        res.end(`${DATA_ORIGIN} nicht erreichbar: ${String(error)}`)
    }
}

export async function serveFixture(root: string, req: IncomingMessage, res: ServerResponse): Promise<void> {
    try {
        const path = decodeURIComponent((req.url ?? '/').split('?')[0])
        const file = resolve(root, '.' + path)
        if (!file.startsWith(resolve(root) + sep)) throw new Error('outside of fixtures')
        const body = await readFile(file)
        res.setHeader('Content-Type', 'application/json')
        res.end(body)
    } catch {
        res.statusCode = 404
        res.end('Not found')
    }
}

/** Serves the data paths of the dev and preview server; the build is not affected. */
export function devData(mode: string, fixtureRoot: string): Plugin {
    const source = dataSourceFor(mode)
    const middleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
        if (source === 'none' || !isDataPath(req.url ?? '')) return next()
        if (source === 'fixtures') void serveFixture(fixtureRoot, req, res)
        else void proxyToProduction(req, res)
    }
    return {
        name: 'dortmund1826-dev-data',
        configureServer(server) {
            server.middlewares.use(middleware)
        },
        configurePreviewServer(server) {
            server.middlewares.use(middleware)
        },
    }
}
