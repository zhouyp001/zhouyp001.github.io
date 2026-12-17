<script setup>
defineProps({state: {type: String, default: 'loading'}, label: {type: String, required: true}})
</script>

<template>
  <div class="loading-state">
    <p role="status"><span v-if="state !== 'error'" aria-hidden="true"></span>{{ label }}</p>
    <slot />
  </div>
</template>

<style scoped>
.loading-state{display:grid;justify-items:center;gap:.75rem;padding:1rem;color:var(--muted);text-align:center}
p{display:flex;align-items:center;gap:.65rem;margin:0}
span{width:1rem;height:1rem;border:2px solid var(--line);border-top-color:var(--blue);border-radius:50%;animation:local-spin .75s linear infinite}
@keyframes local-spin{to{transform:rotate(1turn)}}
@media(prefers-reduced-motion:reduce){span{animation:none}}
</style>
