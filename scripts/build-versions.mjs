import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readVersions } from '../src/versions.js'

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)))
const output = join(root, 'dist')
const npm = process.env.npm_execpath
if (!npm) throw new Error('Run npm run build:versions')
const manifest = readFileSync(join(root, 'versions.json'))
const versions = readVersions(JSON.parse(manifest.toString('utf8')))

function git(...args) {
  return execFileSync('git', ['-c', 'safe.directory=' + root.replaceAll('\\', '/'), ...args],
    { cwd: root, encoding: 'utf8' }).trim()
}
function run(cwd, args, options = {}) {
  execFileSync(process.execPath, [npm, ...args],
    { cwd, stdio: 'inherit', env: { ...process.env, ...options } })
}

// Only the explicitly configured local refs are resolved. Never fetch/checkout or modify a tag.
const archives = versions.slice(1).map(({ tag, path, injectVersionSwitcher = false }) => {
  let commit
  try {
    commit = git('rev-parse', '--verify', '--quiet', 'refs/tags/' + tag + '^{commit}')
  } catch {
    throw new Error('Missing tag or unresolved commit: ' + tag + '. Check versions.json and local tags.')
  }
  if (/^(120000|160000) /m.test(git('ls-tree', '-r', commit))) {
    throw new Error('Unsupported symlink/submodule in ' + tag)
  }
  return { tag, path, commit, injectVersionSwitcher }
})

function prepareArchive(folder) {
  // Adapters only touch temporary copies of the pre-switcher sources.
  if (existsSync(join(folder, 'src/components/VersionSwitcher.vue'))) return
  const legacy = existsSync(join(folder, 'src/components/layout/AppNav.vue'))
  function replace(file, before, after) {
    const full = join(folder, file)
    const input = readFileSync(full, 'utf8')
    if (!input.includes(before)) throw new Error('Unrecognized historical layout: ' + file)
    writeFileSync(full, input.replaceAll(before, after))
  }
  for (const name of ['src/versions.js', 'src/components/VersionSwitcher.vue']) {
    copyFileSync(join(root, name), join(folder, name))
  }
  replace('vite.config.js', 'defineConfig({', 'defineConfig({\n  base: process.env.PORTAL_BASE,')
  const suffix = legacy ? ',' : ')'
  replace('src/main.js', '{ routes, scrollBehavior }' + suffix, '{ routes, scrollBehavior, base: import.meta.env.BASE_URL }' + suffix)
  if (legacy) {
    const nav = 'src/components/layout/AppNav.vue'
    replace(nav, '<script setup>', "<script setup>\nimport VersionSwitcher from '../VersionSwitcher.vue'")
    replace(nav, '<div class="nav-orgs">', '<VersionSwitcher />\n        <div class="nav-orgs">')
    for (const file of ['src/data/home.js', 'src/data/modals.js']) {
      replace(file, "'/img/", "import.meta.env.BASE_URL + 'img/")
    }
    // Redirect before the historical catch-all, which otherwise sends *.html to home.
    replace('src/router/index.js', 'export const routes = [',
      "export const routes = [\n  { path: '/index.html', redirect: '/' },\n  { path: '/github.html', redirect: '/github' },\n  { path: '/csdn.html', redirect: '/csdn' },")
    // The old TOC/footer use exact route keys, so normalize /github/ after a direct reload.
    replace('src/main.js', '({ app }) => {', "({ app, router }) => {\n    router.beforeEach(to => {\n      const path = to.path.replace(/(?:\\/$|\\.html$)/, '')\n      if (path && path !== to.path) return { path, query: to.query, hash: to.hash, replace: true }\n    })")
  } else {
    replace('vite.config.js', 'defineConfig({',
      "defineConfig({\n  ssgOptions: { includedRoutes: () => ['/', '/projects', '/csdn'] },")
    for (const name of ['SiteNav', 'MobileMenu']) {
      const file = 'src/components/' + name + '.vue'
      replace(file, '<script setup>', "<script setup>\nimport VersionSwitcher from './VersionSwitcher.vue'")
      const anchor = name === 'SiteNav' ? '<ThemeToggle ' : '<button'
      replace(file, anchor, '<VersionSwitcher />\n      ' + anchor)
    }
    for (const file of ['src/data/projects.js', 'src/data/modal.js']) {
      replace(file, "'/assets/", "import.meta.env.BASE_URL + 'assets/")
    }
  }
}

function build(cwd, base, dest, requireSelector = true) {
  console.log('\n[portal] building', base)
  const out = cwd === root ? dest : join(cwd, 'dist')
  run(cwd, ['run', 'build'], { PORTAL_BASE: base, PORTAL_OUT: out })
  if (out !== dest) renameSync(out, dest)
  // Keep both the original HTML aliases and real directories for Pages deep links.
  const pages = readdirSync(dest).filter(name => name.endsWith('.html') && name !== '404.html')
  if (!pages.includes('index.html') || !pages.includes('csdn.html')
    || !pages.some(name => ['projects.html', 'github.html'].includes(name))) {
    throw new Error('Incomplete portal build at ' + base)
  }
  for (const page of pages) {
    const html = readFileSync(join(dest, page), 'utf8')
    if ((requireSelector && !html.includes('version-switch')) || !html.includes('src="' + base + 'assets/')) {
      throw new Error('Missing version selector or wrong asset base: ' + base + page)
    }
    if (page === 'index.html') continue
    const sub = join(dest, page.slice(0, -5))
    mkdirSync(sub, { recursive: true })
    copyFileSync(join(dest, page), join(sub, 'index.html'))
  }
}

const temp = mkdtempSync(join(root, '.portal-build-'))
const site = join(temp, 'site')
const previous = join(temp, 'previous')
let restoreFailed = false
try {
  build(root, '/', site)
  for (const { tag, path, commit, injectVersionSwitcher } of archives) {
    console.log('[portal] extracting', tag, commit)
    const snapshot = join(temp, tag)
    mkdirSync(snapshot)
    const tar = snapshot + '.tar'
    git('archive', '--format=tar', '--output=' + tar, commit)
    execFileSync('tar', ['-xf', tar, '-C', snapshot], { cwd: root })
    for (const file of ['package.json', 'package-lock.json', 'vite.config.js', 'src/main.js']) {
      if (!lstatSync(join(snapshot, file)).isFile()) throw new Error('Missing ' + tag + ':' + file)
    }
    if (injectVersionSwitcher) prepareArchive(snapshot)
    run(snapshot, ['ci', '--ignore-scripts', '--no-fund', '--no-audit', '--prefer-offline'])
    build(snapshot, path, join(site, tag), injectVersionSwitcher)
  }
  // Do not derive a new manifest from tags: ship the exact bytes reviewed in Git.
  writeFileSync(join(site, 'versions.json'), manifest)
  if (existsSync(output)) {
    if (!lstatSync(output).isDirectory() || realpathSync(output) !== output
      || !existsSync(join(output, 'index.html')) || !existsSync(join(output, 'assets'))) {
      throw new Error('Not replacing unknown dist directory')
    }
    renameSync(output, previous)
  }
  try {
    renameSync(site, output)
  } catch (error) {
    if (existsSync(previous)) {
      restoreFailed = true
      renameSync(previous, output)
      restoreFailed = false
    }
    throw error
  }
  console.log('[portal] ready:', versions.map(v => v.path).join(', '))
} finally {
  if (!restoreFailed && dirname(temp) === root && realpathSync(temp) === temp) {
    rmSync(temp, { recursive: true, force: true, maxRetries: 3 })
  }
}
