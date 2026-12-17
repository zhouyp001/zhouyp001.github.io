<script>
import { readVersions } from '../versions'
import { ref as sharedRef } from 'vue'

const entries = sharedRef(null)
const phase = sharedRef('idle')
let request
function listVersions() {
  if (entries.value || request) return
  const controller = new AbortController()
  phase.value = 'loading'
  const slow = setTimeout(() => { phase.value = 'slow' }, 4500)
  const timeout = setTimeout(() => controller.abort(), 9000)
  request = fetch('/versions.json', { cache: 'no-cache', signal: controller.signal })
    .then(response => {
      if (!response.ok) throw new Error('Version menu unavailable')
      return response.json()
    })
    .then(readVersions)
    .then(items => { entries.value = items; phase.value = 'ready' })
    .catch(() => { phase.value = 'error' })
    .finally(() => { clearTimeout(slow); clearTimeout(timeout); request = null })
}
</script>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue'

const base = import.meta.env.BASE_URL
const fallback = { label: base === '/' ? 'latest' : base.split('/')[1], path: base }
const versions = computed(() => {
  const items = entries.value
  if (!items) return base === '/' ? [fallback] : [fallback, { label: 'latest', path: '/' }]
  return items.some(item => item.path === base) ? items : [fallback, ...items]
})
const pending = ref('')
const navigationSlow = ref(false)
let navigationTimer
function resetNavigation() {
  clearTimeout(navigationTimer)
  pending.value = ''
  navigationSlow.value = false
}
function selectVersion(event, item) {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
  resetNavigation()
  pending.value = item.label
  navigationTimer = setTimeout(() => { navigationSlow.value = true }, 4500)
}
const currentLabel = computed(() => versions.value.find(item => item.path === base)?.label ?? fallback.label)
const expanded = ref(false)
const root = ref(null)
const trigger = ref(null)
const listId = useId()

function dismissOutside(event) {
  if (expanded.value && !root.value?.contains(event.target)) expanded.value = false
}

function dismissOnEscape(event) {
  if (!expanded.value) return
  event.preventDefault()
  event.stopPropagation()
  expanded.value = false
  trigger.value?.focus()
}

onMounted(() => {
  document.addEventListener('pointerdown', dismissOutside)
  document.addEventListener('focusin', dismissOutside)
  window.addEventListener('pageshow', resetNavigation)
  listVersions()
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', dismissOutside)
  document.removeEventListener('focusin', dismissOutside)
  window.removeEventListener('pageshow', resetNavigation)
  resetNavigation()
})
</script>

<template>
  <div ref="root" class="version-switch" @keydown.esc="dismissOnEscape">
    <button
      ref="trigger" class="version-trigger" type="button"
      :aria-label="'切换网站版本，当前 ' + currentLabel"
      :aria-expanded="expanded" :aria-controls="listId"
      @click="expanded = !expanded"
    >
      <span class="version-trigger-label">{{ currentLabel }}</span>
      <svg class="version-chevron" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </button>
    <div v-show="expanded" :id="listId" class="version-panel">
      <p class="version-heading">站点版本</p>
      <ul class="version-list" aria-label="站点版本">
        <li v-if="pending" class="version-feedback" role="status">
          {{ navigationSlow ? '打开较慢，可再次选择版本' : '正在打开 ' + pending + '…' }}
        </li>
        <li v-if="phase === 'loading' || phase === 'slow'" class="version-feedback" role="status">
          <span class="version-spinner" aria-hidden="true"></span>{{ phase === 'slow' ? '网络较慢，仍在读取版本…' : '正在读取版本…' }}
        </li>
        <li v-else-if="phase === 'error'" class="version-feedback" role="status">
          版本列表暂不可用 <button type="button" @click="listVersions">重试</button>
        </li>
        <li v-for="item in versions" :key="item.path">
          <span v-if="item.path === base" class="version-option is-current" aria-current="page">
            <span class="version-label">{{ item.label }}</span>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="m3.5 8 3 3 6-6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </span>
          <a v-else class="version-option" :href="item.path" @click="selectVersion($event, item)">
            <span class="version-label">{{ item.label }}</span>
          </a>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.version-switch{
  --version-surface:#eef5fc;--version-glass-top:rgba(251,254,255,.84);
  --version-glass-bottom:rgba(230,241,255,.68);--version-border:rgba(255,255,255,.62);
  --version-rule:rgba(39,73,117,.14);--version-ink:#173451;
  --version-muted:#3e5672;--version-mark:#18539f;--version-active:rgba(241,249,255,.74);
  --version-hover:rgba(255,255,255,.38);
  --version-shadow:0 14px 32px -10px rgba(23,65,118,.42),inset 0 1px 0 rgba(255,255,255,.64);
  display:inline-flex;position:relative;align-items:center;max-width:100%;color:#21426a
}
.version-trigger{
  display:inline-flex;align-items:center;position:relative;max-width:112px;height:36px;
  background:#ffffffac;color:inherit;border:1px solid #64748b42;border-radius:18px;
  padding:0 29px 0 13px;cursor:pointer;font:600 13px/1.25 system-ui,sans-serif
}
.version-trigger-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.version-trigger:disabled{cursor:default;opacity:.75}
.version-trigger:focus-visible{outline:2px solid #377ad5;outline-offset:3px}
.version-chevron{position:absolute;right:10px;pointer-events:none}
.version-trigger[aria-expanded="true"] .version-chevron{transform:rotate(180deg)}
.version-panel{
  position:absolute;z-index:15;inset-block-start:calc(100% + 8px);inset-inline-end:0;
  width:190px;padding:5px;box-sizing:border-box;
  background:var(--version-surface);border:1px solid var(--version-border);
  border-radius:16px;box-shadow:var(--version-shadow);color:var(--version-ink);text-align:left
}
@supports ((backdrop-filter:blur(14px)) or (-webkit-backdrop-filter:blur(14px))){
  .version-panel{
    background:linear-gradient(155deg,var(--version-glass-top),var(--version-glass-bottom));
    -webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)
  }
}
.version-heading{
  margin:0 3px 4px;padding:7px 7px 8px;border-bottom:1px solid var(--version-rule);
  color:var(--version-muted);font:600 11px/1.4 system-ui,sans-serif
}
.version-list{list-style:none;margin:0;padding:0;display:grid;gap:2px;max-height:min(215px,42vh);overflow:auto}
.version-list>li{list-style:none;margin:0;padding:0;min-width:0}
.version-switch .version-list .version-option{
  box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;
  gap:8px;min-height:36px;padding:7px 10px;margin:0;border-radius:7px;
  color:var(--version-ink);text-decoration:none;font:600 13px/1.3 system-ui,sans-serif
}
.version-label{min-width:0;overflow-wrap:anywhere}
.version-option svg{flex:none}
.version-switch .version-list a.version-option:hover{background:var(--version-hover)}
.version-switch .version-list a.version-option:focus-visible{
  background:var(--version-hover);outline:2px solid var(--version-mark);outline-offset:-2px
}
.version-switch .version-list .is-current{color:var(--version-mark);background:var(--version-active)}
:global(html[data-theme="dark"] .version-switch){
  --version-surface:#14233a;--version-glass-top:rgba(26,44,71,.87);
  --version-glass-bottom:rgba(17,31,53,.74);--version-border:rgba(140,175,230,.29);
  --version-rule:rgba(156,195,247,.23);--version-ink:#e4efff;
  --version-muted:#bbd0ea;--version-mark:#b3d7ff;--version-active:rgba(87,141,207,.27);
  --version-hover:rgba(112,158,216,.18);
  --version-shadow:0 12px 30px #0006,inset 0 1px 0 rgba(181,214,255,.13);color:#d5e8ff
}
:global(html[data-theme="dark"] .version-switch .version-trigger){background:#142442;border-color:#95b8e952}
:global(.mobile-menu .version-switch){display:none}
@media(max-width:640px){
  :global(.nav-actions .version-switch){display:none}
  :global(.mobile-menu .version-switch){display:flex;margin:4px 10px}
}
@media(max-width:900px){
  :global(.nav-menu .version-switch){display:flex;margin:0 18px 14px}
  :is(.mobile-menu,.nav-menu) .version-switch{flex-direction:column;align-items:stretch}
  :is(.mobile-menu,.nav-menu) .version-trigger{width:100%;max-width:none;height:44px;border-radius:12px}
  :is(.mobile-menu,.nav-menu) .version-panel{position:static;width:100%;margin-top:6px;box-shadow:none}
  .version-switch .version-list .version-option{min-height:44px}
}
@media(min-width:901px) and (max-width:1060px){
  :global(.nav-inner:has(.version-switch)){gap:12px;padding:0 15px}
  :global(.nav-inner:has(.version-switch) .nav-links a){padding-inline:8px}
}
.version-feedback{font:500 12px/1.45 system-ui,sans-serif;color:var(--version-muted);padding:5px 7px}
.version-feedback button{font:inherit;color:var(--version-mark);background:none;border:0;text-decoration:underline;cursor:pointer}
.version-spinner{display:inline-block;vertical-align:-2px;width:11px;height:11px;margin-inline-end:6px;border:1.5px solid currentColor;border-inline-end-color:transparent;border-radius:50%;opacity:0;animation:version-wait 0s 150ms forwards,version-spin .8s linear 150ms infinite}
@keyframes version-wait{to{opacity:1}}
@keyframes version-spin{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){.version-spinner{display:none}}
</style>
