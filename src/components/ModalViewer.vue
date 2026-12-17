<script setup>
import { ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { modalOpen, modalItem, closeModal } from '../composables/useModal'
import { useDocLoader } from '../composables/useDocLoader'
import LoadingState from './LoadingState.vue'
import { bilibiliEmbed } from '../data/modal'

// 解构顶层 ref：模板中自动解包（注意：不可再整体包进对象后直接用于 v-html）
const { status, html, loadDoc, retry, cancel } = useDocLoader()
const closeBtn = ref(null)
const docRoot = ref(null)
const mediaState = ref('idle')
const mediaAttempt = ref(0)
let mediaTimer
let mediaDeadline
function clearMediaTimers() {
  clearTimeout(mediaTimer)
  clearTimeout(mediaDeadline)
}
function finishMedia(state, event) {
  if (event && Number(event.target.dataset.attempt) !== mediaAttempt.value) return
  clearMediaTimers()
  mediaState.value = state
}

function startMedia() {
  clearMediaTimers()
  const attempt = ++mediaAttempt.value
  mediaState.value = 'loading'
  mediaTimer = setTimeout(() => {
    if (attempt === mediaAttempt.value) mediaState.value = 'slow'
  }, 5500)
  if (modalItem.value?.type === 'image') {
    mediaDeadline = setTimeout(() => {
      if (attempt === mediaAttempt.value) finishMedia('error')
    }, 12000)
  }
}

watch([modalOpen, modalItem], async ([open, item]) => {
  cancel()
  ++mediaAttempt.value
  finishMedia('idle')
  if (!open || !item) return
  if (item.type === 'doc') loadDoc(item.doc)
  else startMedia()
  await nextTick()
  if (modalOpen.value && modalItem.value === item) closeBtn.value?.focus()
})

function settleDocImage(e) {
  const img = e.target
  if (!(img instanceof HTMLImageElement)) return
  if (e.type === 'error') {
    const raw = img.dataset.raw
    if (raw && img.src !== raw) {
      img.removeAttribute('data-raw')
      img.src = raw
      return
    }
    img.classList.add('img-broken')
  }
  img.parentElement?.classList.remove('pending')
}

watch(html, async (value) => {
  if (!value) return
  await nextTick()
  if (value !== html.value) return
  docRoot.value?.querySelectorAll('img').forEach(img => {
    if (img.complete) settleDocImage({target: img, type: img.naturalWidth > 0 ? 'load' : 'error'})
  })
})
function onKeydown(e) {
  if (e.key === 'Escape') closeModal()
}
onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  cancel()
  clearMediaTimers()
})
</script>

<template>
  <div class="modal" id="modal" :class="{ open: modalOpen }" :aria-hidden="String(!modalOpen)" role="dialog" aria-modal="true" aria-labelledby="modal-title">
    <div class="modal-backdrop" @click="closeModal()"></div>
    <div class="modal-content">
      <div class="modal-head">
        <div class="modal-title" id="modal-title">{{ modalItem ? modalItem.title : '' }}</div>
        <button ref="closeBtn" class="modal-close" aria-label="关闭" @click="closeModal()">×</button>
      </div>
      <div class="modal-body" id="modal-body">
        <template v-if="modalItem">
          <template v-if="modalItem.type === 'video'">
            <div class="video" :aria-busy="mediaState === 'loading'">
              <iframe :key="mediaAttempt" :data-attempt="mediaAttempt" :src="bilibiliEmbed(modalItem.bvid)"
                :title="modalItem.title" allow="autoplay; fullscreen" allowfullscreen frameborder="0"
                @load="finishMedia('frame-loaded', $event)"></iframe>
              <div v-if="mediaState === 'loading'" class="modal-media-overlay">
                <LoadingState label="正在连接 B 站播放器…" />
              </div>
            </div>
            <div class="modal-media-actions">
              <span v-if="mediaState === 'slow'" role="status">播放器响应较慢</span>
              <button v-if="mediaState === 'slow' || mediaState === 'frame-loaded'" class="btn-outline" type="button" @click="startMedia">重试</button>
              <a class="btn-outline" :href="'https://www.bilibili.com/video/' + modalItem.bvid" target="_blank" rel="noopener">到 B 站观看</a>
            </div>
          </template>

          <template v-else-if="modalItem.type === 'image'">
            <div class="img-wrap modal-preview-image" :aria-busy="mediaState === 'loading' || mediaState === 'slow'">
              <img v-if="mediaState !== 'error'" :key="mediaAttempt" :data-attempt="mediaAttempt"
                :src="modalItem.image.src" :alt="modalItem.image.alt"
                @load="finishMedia('ready', $event)" @error="finishMedia('error', $event)">
              <div v-if="mediaState !== 'ready'" class="modal-media-overlay">
                <LoadingState :state="mediaState" :label="mediaState === 'error' ? '图片暂时无法加载' : mediaState === 'slow' ? '图片加载较慢' : '正在加载演示图片…'">
                  <button v-if="mediaState === 'error' || mediaState === 'slow'" class="btn-outline" type="button" @click="startMedia">重试</button>
                </LoadingState>
              </div>
            </div>
            <div class="caption">{{ modalItem.image.caption }}</div>
          </template>

          <div v-else-if="modalItem.type === 'doc'" class="doc-viewer" ref="docRoot" @load.capture="settleDocImage" @error.capture="settleDocImage">
            <div v-if="status === 'loading' || status === 'slow'" class="doc-status">
              <div class="doc-spinner" aria-hidden="true"></div>
              <p class="doc-status-text">{{ status === 'slow' ? modalItem.doc.slowHint || '当前网络可能较慢，正在尝试备用镜像…' : '正在加载文档…' }}</p>
            </div>
            <div v-else-if="status === 'fallback'" class="doc-fallback">
              <div class="placeholder-icon">Z</div>
              <h5>暂时无法加载演示内容</h5>
              <p>可能是当前网络无法访问 GitHub 资源。你仍然可以通过下方链接直接打开原文。</p>
              <div class="doc-fallback-actions">
                <a class="btn-outline" :href="modalItem.doc.fallbackHref" target="_blank" rel="noopener">{{ modalItem.doc.fallbackText }}</a>
                <button class="btn-outline" type="button" @click="retry()">重试</button>
              </div>
            </div>
            <article v-else-if="status === 'ready'" class="doc-markdown" v-html="html"></article>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>
