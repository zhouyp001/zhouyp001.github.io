<script setup>
import SvgSprite from './components/SvgSprite.vue'
import ModalViewer from './components/ModalViewer.vue'
import RouteProgress from './components/RouteProgress.vue'
import { nextTick, onMounted } from 'vue'

onMounted(async () => {
  await nextTick()
  window.dispatchEvent(new Event('portal:ready'))
})
</script>

<template>
  <SvgSprite />
  <RouteProgress />
  <RouterView />
  <ModalViewer />
</template>
