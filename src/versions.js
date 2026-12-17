// One allowlist for navigation, the local build and the Pages job.
// A version is a single path segment: never accept arbitrary URLs or git revspecs.
export function readVersions(config) {
  const items = config?.versions
  if (!Array.isArray(items) || !items.length || items[0]?.label !== 'latest'
    || items[0]?.path !== '/' || ('tag' in items[0] || 'injectVersionSwitcher' in items[0])) {
    throw new Error('versions.json must start with { "label": "latest", "path": "/" }')
  }
  const labels = new Set()
  const tags = new Set()
  for (const [index, item] of items.entries()) {
    if (!item || typeof item.label !== 'string' || !item.label.trim()
      || item.label !== item.label.trim() || item.label.length > 32 || labels.has(item.label)
      || Object.keys(item).some(key => !['label', 'path', 'tag', 'injectVersionSwitcher'].includes(key))) {
      throw new Error('Invalid or duplicate version label/field at index ' + index)
    }
    labels.add(item.label)
    if (!index) continue
    if ('injectVersionSwitcher' in item && typeof item.injectVersionSwitcher !== 'boolean') {
      throw new Error('injectVersionSwitcher must be a boolean at index ' + index)
    }
    const { tag, path } = item
    if (typeof tag !== 'string' || !/^v\d+\.\d+(?:\.\d+)?(?:-[a-zA-Z0-9]+(?:[.-][a-zA-Z0-9]+)*)?$/.test(tag)
      || tag.length > 64 || tags.has(tag.toLowerCase()) || path !== '/' + tag + '/') {
      throw new Error('Invalid or duplicate version tag/path at index ' + index)
    }
    tags.add(tag.toLowerCase())
  }
  return items
}
