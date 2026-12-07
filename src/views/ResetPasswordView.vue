<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { resetPasswordWithToken } from '@/services/authServices'

const router = useRouter()
const route = useRoute()

const token = computed(() => {
  const raw = route.query.token
  return typeof raw === 'string' ? raw : ''
})

const password = ref('')
const confirmPassword = ref('')
const showPassword = ref(false)
const showConfirmPassword = ref(false)
const loading = ref(false)
const success = ref(false)
const error = ref('')

const passwordsMatch = computed(() =>
  confirmPassword.value ? password.value === confirmPassword.value : null,
)

async function submit() {
  if (!token.value) {
    error.value = 'Ссылка недействительна'
    return
  }
  if (password.value.length < 6) {
    error.value = 'Пароль должен содержать минимум 6 символов'
    return
  }
  if (password.value !== confirmPassword.value) {
    error.value = 'Пароли не совпадают'
    return
  }

  error.value = ''
  loading.value = true
  try {
    const result = await resetPasswordWithToken(token.value, password.value)
    if (result.error) {
      error.value = result.error
      return
    }

    success.value = true
    window.setTimeout(() => router.replace('/auth'), 1400)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="min-h-screen bg-app flex items-center justify-center p-4">
    <section class="w-full max-w-[440px] rounded-3xl border border-line bg-surface p-8 sm:p-10 shadow-[var(--app-shadow-lg)]">
      <template v-if="success">
        <div class="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-primary-soft text-primary">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12" /></svg>
        </div>
        <h1 class="text-center text-2xl font-extrabold tracking-tight text-ink">Пароль обновлён</h1>
        <p class="mt-2 text-center text-sm leading-6 text-muted">Перенаправляем на страницу входа…</p>
      </template>

      <template v-else-if="!token">
        <div class="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-danger-soft text-danger">
          <svg width="27" height="27" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
        </div>
        <h1 class="text-center text-2xl font-extrabold tracking-tight text-ink">Ссылка недействительна</h1>
        <p class="mt-2 text-center text-sm leading-6 text-muted">Ссылка могла истечь или уже была использована. Запросите восстановление ещё раз.</p>
        <RouterLink to="/auth" class="mt-7 block w-full rounded-xl bg-primary px-4 py-3 text-center text-sm font-bold text-primary-contrast transition hover:bg-primary-hover">Вернуться ко входу</RouterLink>
      </template>

      <form v-else @submit.prevent="submit">
        <div class="mb-7">
          <p class="text-sm font-bold text-primary">Альвиб – Онлайн Витрина</p>
          <h1 class="mt-3 text-2xl font-extrabold tracking-tight text-ink">Создайте новый пароль</h1>
          <p class="mt-2 text-sm leading-6 text-muted">Введите новый пароль для вашего аккаунта.</p>
        </div>

        <p v-if="error" class="mb-5 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ error }}</p>

        <label class="mb-5 block text-sm font-semibold text-ink">
          Новый пароль
          <div class="relative mt-2">
            <input v-model="password" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" placeholder="Минимум 6 символов" class="w-full rounded-xl border border-line bg-surface px-4 py-3 pr-12 text-sm text-ink outline-none transition placeholder:text-faint focus:border-primary focus:ring-4 focus:ring-[var(--app-ring)]" @input="error = ''" />
            <button type="button" class="absolute inset-y-0 right-0 px-4 text-xs font-semibold text-muted" @click="showPassword = !showPassword">{{ showPassword ? 'Скрыть' : 'Показать' }}</button>
          </div>
        </label>

        <label class="block text-sm font-semibold text-ink">
          Повторите пароль
          <div class="relative mt-2">
            <input v-model="confirmPassword" :type="showConfirmPassword ? 'text' : 'password'" autocomplete="new-password" placeholder="Повторите пароль" :class="['w-full rounded-xl border px-4 py-3 pr-12 text-sm outline-none transition focus:ring-4', passwordsMatch === false ? 'border-danger focus:border-danger focus:ring-[var(--app-ring)]' : 'border-line focus:border-primary focus:ring-[var(--app-ring)]']" @input="error = ''" />
            <button type="button" class="absolute inset-y-0 right-0 px-4 text-xs font-semibold text-muted" @click="showConfirmPassword = !showConfirmPassword">{{ showConfirmPassword ? 'Скрыть' : 'Показать' }}</button>
          </div>
          <span v-if="passwordsMatch !== null" :class="['mt-2 block text-xs', passwordsMatch ? 'text-primary' : 'text-danger']">{{ passwordsMatch ? 'Пароли совпадают' : 'Пароли не совпадают' }}</span>
        </label>

        <button :disabled="loading" type="submit" class="mt-7 w-full rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-contrast shadow-[var(--app-shadow)] transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60">{{ loading ? 'Сохраняем…' : 'Сохранить новый пароль' }}</button>
      </form>
    </section>
  </main>
</template>
