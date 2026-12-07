<template>
  <RouterView />
  <CookieNotice />
  <Toast />
  <ConfirmDialog />
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { initAppTheme } from '@/composables/useAppTheme'
import { RouterView } from 'vue-router'
import Toast from 'primevue/toast'
import ConfirmDialog from 'primevue/confirmdialog'
import CookieNotice from '@/components/CookieNotice.vue'

initAppTheme()

onMounted(() => {
  // Скрываем inline прелоадер из index.html после монтирования Vue
  const preloader = document.getElementById('app-preloader')
  if (preloader) {
    preloader.classList.add('hidden')
    // Удаляем элемент из DOM после анимации
    setTimeout(() => preloader.remove(), 500)
  }
})
</script>
