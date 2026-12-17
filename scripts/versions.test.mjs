import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readVersions } from '../src/versions.js'

const latest = { label: 'latest', path: '/' }
const archive = { label: '演示版', tag: 'v0.1', path: '/v0.1/' }
test('accept the checked-in manifest and a latest-only allowlist', () => {
  readVersions(JSON.parse(readFileSync('versions.json', 'utf8')))
  assert.deepEqual(readVersions({ versions: [latest] }), [latest])
})
test('preserve whitelist order and custom labels', () => {
  assert.deepEqual(readVersions({ versions: [latest, archive] }), [latest, archive])
})
test('reject missing latest, duplicate entries, unsafe refs, paths and URLs', () => {
  for (const versions of [[], [archive], [{ ...latest, tag: 'main' }], [latest, archive, archive],
    [latest, { ...archive, label: 'latest' }], [latest, { ...archive, path: '//example.org/' }],
    [latest, { ...archive, tag: 'main', path: '/main/' }], [latest, { ...archive, path: '/v1.0/' }],
    [latest, { ...archive, path: '/../', tag: '..' }], [latest, { ...archive, tag: 'v1.0^{tree}' }],
    [latest, { ...archive, tag: 'v0.1/../a' }], [latest, { ...archive, command: 'build' }]]) {
    assert.throws(() => readVersions({ versions }))
  }
})

test('legacy injection is opt-in and only accepts a boolean on archive entries', () => {
  for (const flag of [true, false]) {
    const enabled = { ...archive, injectVersionSwitcher: flag }
    assert.deepEqual(readVersions({ versions: [latest, enabled] }), [latest, enabled])
  }
  for (const flag of ['true', 1, null, []]) {
    assert.throws(() => readVersions({ versions: [latest, { ...archive, injectVersionSwitcher: flag }] }), /must be a boolean/)
  }
  assert.throws(() => readVersions({ versions: [{ ...latest, injectVersionSwitcher: true }] }))
})
