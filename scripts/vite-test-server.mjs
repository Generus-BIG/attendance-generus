import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const src = fileURLToPath(new URL('../src', import.meta.url))

export function createViteTestServer({ configFile } = {}) {
  return createServer({
    root,
    configFile,
    appType: 'custom',
    resolve: { alias: { '@': src } },
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  })
}
