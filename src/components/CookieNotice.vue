<script setup lang="ts">
import { ref } from 'vue'

const STORAGE_KEY = 'alwib-cookie-notice-seen'
const visible = ref(localStorage.getItem(STORAGE_KEY) !== '1')

function acknowledge() {
  localStorage.setItem(STORAGE_KEY, '1')
  visible.value = false
}
</script>

<template>
  <Transition name="cookie-notice">
    <aside
      v-if="visible"
      class="fixed bottom-4 left-4 right-4 z-[100] mx-auto flex max-w-xl items-center gap-3 rounded-2xl border border-line bg-surface/95 px-4 py-3 text-ink shadow-[var(--app-shadow-lg)] backdrop-blur sm:bottom-6 sm:left-auto sm:right-6 sm:px-5"
      aria-label="Уведомление об использовании cookie"
    >
      <p class="min-w-0 flex-1 text-xs leading-5 text-muted sm:text-sm">
        Мы используем cookie, чтобы сайт работал корректно и становился удобнее.
        <RouterLink to="/documents/cookies" class="font-semibold text-primary-ink hover:text-primary">
          Подробнее
        </RouterLink>
      </p>
      <button
        type="button"
        class="shrink-0 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-primary-contrast transition-colors hover:bg-primary-hover sm:text-sm"
        @click="acknowledge"
      >
        Понятно
      </button>
    </aside>
  </Transition>
</template>

<style scoped>
.cookie-notice-enter-active,
.cookie-notice-leave-active {
  transition: opacity 180ms ease, transform 180ms ease;
}

.cookie-notice-enter-from,
.cookie-notice-leave-to {
  opacity: 0;
  transform: translateY(12px);
}
</style>
