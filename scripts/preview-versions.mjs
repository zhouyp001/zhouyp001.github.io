import { preview } from 'vite'
import { readFileSync } from 'node:fs'
import { readVersions } from '../src/versions.js'

const filename = 'dist/versions.json'
const built = readFileSync(filename)
const versions = readVersions(JSON.parse(built.toString('utf8')))
if (!built.equals(readFileSync('versions.json'))) {
  throw new Error('versions.json has changed. Run npm run build:versions first.')
}
// MPA mode: unknown URLs must not be silently served the root SPA.
const server = await preview({
  configFile: false,
  appType: 'mpa',
  build: { outDir: 'dist' },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
})
server.printUrls()
console.log('Versions:', versions.map(v => v.path).join(', '))
