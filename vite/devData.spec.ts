// @vitest-environment node
import { fileURLToPath } from 'node:url'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { dataSourceFor, isDataPath, proxyToProduction, serveFixture } from './devData'

const fixtureRoot = fileURLToPath(new URL('../tests/fixtures/e2e', import.meta.url))

function request(url: string): IncomingMessage {
    return { url, method: 'GET', headers: { host: 'localhost:5173' }, socket: {} } as unknown as IncomingMessage
}

function response() {
    const res = { statusCode: 200, headers: {} as Record<string, string>, body: '' }
    return Object.assign(res, {
        setHeader(name: string, value: string) { res.headers[name] = value },
        end(body: Buffer | string) { res.body = String(body) },
    })
}

afterEach(() => vi.unstubAllGlobals())

describe('mode selection', () => {
    it('uses production except for data-preview and e2e', () => {
        expect(dataSourceFor('development')).toBe('production')
        expect(dataSourceFor('production')).toBe('production')
        expect(dataSourceFor('staging')).toBe('none')
        expect(dataSourceFor('e2e')).toBe('fixtures')
    })

    it('only takes over the data paths, not app routes', () => {
        expect(isDataPath('/metadata/index.json?v=1')).toBe(true)
        expect(isDataPath('/adressdaten/1914/by-street/_index.json')).toBe(true)
        expect(isDataPath('/tilesets/do1610/14/1/2.pbf')).toBe(true)
        expect(isDataPath('/haeuserbuch/dortmund/x')).toBe(false)
        expect(isDataPath('/search/lage/bach')).toBe(false)
    })
})

describe('proxyToProduction', () => {
    async function proxy(url: string, status: number, body: string) {
        const fetchMock = vi.fn().mockResolvedValue(new Response(body, { status, headers: { 'content-type': 'x/y' } }))
        vi.stubGlobal('fetch', fetchMock)
        const res = response()
        await proxyToProduction(request(url), res as unknown as ServerResponse)
        expect(fetchMock).toHaveBeenCalledWith('https://dortmund1826.de' + url, { method: 'GET', signal: expect.any(AbortSignal) })
        return res
    }

    const tileJson = '{"tiles":["https://dortmund1826.de/tilesets/a/{z}/{x}/{y}.pbf"]}'

    it('points tile URLs of a tilejson to the local server', async () => {
        const res = await proxy('/tilesets/a/tilejson.json?v=1', 200, tileJson)
        expect(res.body).toBe('{"tiles":["http://localhost:5173/tilesets/a/{z}/{x}/{y}.pbf"]}')
    })

    it('passes other files and errors through unchanged', async () => {
        expect((await proxy('/metadata/index.json', 200, tileJson)).body).toBe(tileJson)
        const res = await proxy('/tilesets/a/tilejson.json', 403, tileJson)
        expect(res.statusCode).toBe(403)
        expect(res.body).toBe(tileJson)
        expect(res.headers['Content-Type']).toBe('x/y')
    })

    it('leaves a tilejson that is not JSON unchanged', async () => {
        const html = '<meta content="https://dortmund1826.de">'
        expect((await proxy('/tilesets/a/tilejson.json', 200, html)).body).toBe(html)
    })

    it('does not forward writing requests', async () => {
        const fetchMock = vi.fn()
        vi.stubGlobal('fetch', fetchMock)
        const res = response()
        await proxyToProduction({ ...request('/metadata/index.json'), method: 'POST' } as IncomingMessage, res as unknown as ServerResponse)
        expect(res.statusCode).toBe(405)
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('answers 502 if production is unreachable', async () => {
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
        const res = response()
        await proxyToProduction(request('/metadata/index.json'), res as unknown as ServerResponse)
        expect(res.statusCode).toBe(502)
    })
})

describe('serveFixture', () => {
    async function serve(url: string) {
        const res = response()
        await serveFixture(fixtureRoot, request(url), res as unknown as ServerResponse)
        return res
    }

    it('serves a committed fixture', async () => {
        const res = await serve('/metadata/index.json?v=1')
        expect(res.statusCode).toBe(200)
        expect(JSON.parse(res.body).s).toHaveLength(2)
    })

    it('answers 404 for missing files and paths outside the fixtures', async () => {
        expect((await serve('/metadata/missing.json')).statusCode).toBe(404)
        expect((await serve('/metadata/..%2F..%2F..%2F..%2Fpackage.json')).statusCode).toBe(404)
    })
})
