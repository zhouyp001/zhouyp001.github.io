import assert from 'node:assert/strict'
import { test } from 'node:test'
import { useDocLoader } from '../src/composables/useDocLoader.js'

const doc = { cdn: 'https://cdn.test/doc', raw: 'https://raw.test/doc' }

test('reads raw only after CDN fails and keeps loading until the body arrives', async t => {
  let completeBody
  const paths = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    paths.push(url)
    return url === doc.cdn
      ? { ok: false, status: 404 }
      : { ok: true, text: () => new Promise(resolve => { completeBody = resolve }) }
  })
  const loader = useDocLoader()
  const request = loader.loadDoc(doc)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(loader.status.value, 'loading')
  completeBody('# Ready')
  await request
  assert.deepEqual(paths, [doc.cdn, doc.raw])
  assert.equal(loader.status.value, 'ready')
  assert.match(loader.html.value, /Ready/)
})

test('cancel aborts a response body without beginning a fallback', async t => {
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push({ url, signal: options.signal })
    return { ok: true, text: () => new Promise((_, reject) => {
      options.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true })
    }) }
  })
  const loader = useDocLoader()
  const request = loader.loadDoc(doc)
  await new Promise(resolve => setImmediate(resolve))
  loader.cancel()
  await request
  assert.equal(loader.status.value, 'idle')
  assert.equal(requests.length, 1)
  assert.equal(requests[0].signal.aborted, true)
  assert.equal(loader.html.value, '')
})

test('obsolete responses do not replace the most recent document', async t => {
  let completeOld
  t.mock.method(globalThis, 'fetch', async (url) => ({
    ok: true,
    text: () => url === doc.cdn
      ? new Promise(resolve => { completeOld = resolve })
      : Promise.resolve('New document'),
  }))
  const loader = useDocLoader()
  const obsolete = loader.loadDoc(doc)
  await new Promise(resolve => setImmediate(resolve))
  await loader.loadDoc({ cdn: doc.raw })
  completeOld('Old document')
  await obsolete
  assert.match(loader.html.value, /New document/)
  assert.doesNotMatch(loader.html.value, /Old document/)
})
