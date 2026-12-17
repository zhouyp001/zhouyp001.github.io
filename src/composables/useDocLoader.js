import { ref } from 'vue'
import { marked } from 'marked'

// 远程 Markdown 文档加载：jsDelivr CDN → raw 依次尝试（8s 超时）、5s 慢网提示、失败兜底
// 逻辑原样迁移自原 modal.js（marked 改为 npm 打包引入，不再有「marked 缺失」分支）
const TIMEOUT_MS = 8000
const SLOW_MS = 5000

async function fetchText(url, signal) {
  const controller = new AbortController()
  const abort = () => controller.abort()
  signal.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(abort, TIMEOUT_MS)
  try {
    if (signal.aborted) abort()
    const result = await fetch(url, { signal: controller.signal })
    if (!result.ok) throw new Error('HTTP ' + result.status)
    return await result.text()
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', abort)
  }
}

function resolveAssetUrl(href, doc, flavor) {
  if (!href) return href
  if (/^(?:[a-z][a-z0-9+.\-]*:|\/\/|#)/i.test(href)) return href

  var repo = doc.repo
  if (!repo) return href

  function repoRoot(f) {
    if (f === 'raw') return 'https://raw.githubusercontent.com/' + repo.owner + '/' + repo.name + '/' + repo.branch + '/'
    if (f === 'blob') return 'https://github.com/' + repo.owner + '/' + repo.name + '/blob/' + repo.branch + '/'
    return 'https://cdn.jsdelivr.net/gh/' + repo.owner + '/' + repo.name + '@' + repo.branch + '/'
  }
  var dir = (doc.dir || '').replace(/^\/+|\/+$/g, '')
  function fileBase(f) {
    return repoRoot(f) + (dir ? dir + '/' : '')
  }

  var isRepoRoot = href.charAt(0) === '/'
  var rel = isRepoRoot ? href.slice(1) : href
  var base = isRepoRoot ? repoRoot(flavor) : fileBase(flavor)
  if (!base) return href
  try {
    return new URL(rel, base).href
  } catch (e) {
    return href
  }
}

function processDocHtml(rawHtml, doc) {
  if (typeof DOMParser === 'undefined') return rawHtml
  var d = new DOMParser().parseFromString(rawHtml, 'text/html')

  d.querySelectorAll('img').forEach(function (img) {
    var src = img.getAttribute('src')
    if (!src) return
    var cdn = resolveAssetUrl(src, doc, 'cdn')
    var raw = resolveAssetUrl(src, doc, 'raw')
    if (cdn) img.setAttribute('src', cdn)
    if (raw && raw !== cdn) img.setAttribute('data-raw', raw)
    img.setAttribute('loading', 'lazy')
    img.setAttribute('decoding', 'async')
    const frame = d.createElement('span')
    frame.className = 'doc-image-frame pending'
    img.replaceWith(frame)
    frame.append(img)
  })

  d.querySelectorAll('a').forEach(function (a) {
    var href = a.getAttribute('href')
    if (!href) return
    var url = resolveAssetUrl(href, doc, 'blob')
    if (url) a.setAttribute('href', url)
    if (/^https?:\/\//i.test(url || '')) {
      a.setAttribute('target', '_blank')
      a.setAttribute('rel', 'noopener')
    }
  })

  return d.body.innerHTML
}

export function useDocLoader() {
  const status = ref('idle') // idle | loading | slow | ready | fallback
  const html = ref('')
  const currentDoc = ref(null)

  let active
  let slowTimer

  function cancel() {
    active?.abort()
    active = null
    clearTimeout(slowTimer)
    currentDoc.value = null
    html.value = ''
    status.value = 'idle'
  }

  async function loadDoc(doc) {
    cancel()
    const run = active = new AbortController()
    currentDoc.value = doc
    status.value = 'loading'
    slowTimer = setTimeout(() => {
      if (active === run) status.value = 'slow'
    }, SLOW_MS)
    for (const url of [doc.cdn, doc.raw].filter(Boolean)) {
      try {
        const body = await fetchText(url, run.signal)
        if (active !== run) return
        html.value = processDocHtml(marked.parse(body), doc)
        status.value = 'ready'
        clearTimeout(slowTimer)
        return
      } catch {
        if (active !== run) return
      }
    }
    if (active === run) {
      clearTimeout(slowTimer)
      status.value = 'fallback'
    }
  }

  function retry() {
    if (currentDoc.value) return loadDoc(currentDoc.value)
  }

  return { status, html, loadDoc, retry, cancel }
}
