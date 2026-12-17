<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()
const visible = ref(false)
let active = null
let timer
const cleanup = []

function clear() {
  clearTimeout(timer)
  visible.value = false
  active = null
}

onMounted(() => {
  cleanup.push(
    router.beforeEach((to, from) => {
      clear()
      if (to.path === from.path && to.fullPath.split('#')[0] === from.fullPath.split('#')[0]) return
      active = to
      timer = setTimeout(() => { if (active === to) visible.value = true }, 150)
    }),
    router.afterEach(to => { if (active === to) clear() }),
    router.onError((_error, to) => { if (active === to) clear() }),
  )
})

onBeforeUnmount(() => {
  clear()
  cleanup.forEach(dispose => dispose())
})
</script>

<template>
  <div v-if="visible" class="route-progress" role="status" aria-label="正在打开页面">
    <span aria-hidden="true"></span>
  </div>
</template>

<style scoped>
.route-progress{position:fixed;z-index:1000;inset:0 0 auto;height:3px;pointer-events:none;background:#679cf64a}
.route-progress>span{display:block;width:35%;height:100%;border-radius:4px;background:#3279db;animation:route-progress 1s ease-in-out infinite}
:global(html[data-theme="dark"]) .route-progress>span{background:#86b9ff}
@keyframes route-progress{0%{transform:translateX(-100%)}100%{transform:translateX(286%)}}
@media(prefers-reduced-motion:reduce){.route-progress>span{animation:none;width:100%}}
</style>
