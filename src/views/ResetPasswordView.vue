<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useSupabase } from '@/composables/useSupabase'
import { mapAuthError, signOut, updatePassword } from '@/services/authServices'

const router = useRouter()
const { supabase } = useSupabase()

const password = ref('')
const confirmPassword = ref('')
const showPassword = ref(false)
const showConfirmPassword = ref(false)
const loading = ref(false)
const checkedSession = ref(false)
const hasRecoverySession = ref(false)
const success = ref(false)
const error = ref('')

const passwordsMatch = computed(() =>
  confirmPassword.value ? password.value === confirmPassword.value : null,
)

let unsubscribe: (() => void) | undefined

onMounted(async () => {
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY' && session) hasRecoverySession.value = true
    if (!session && event === 'SIGNED_OUT') hasRecoverySession.value = false
  })
  unsubscribe = data.subscription.unsubscribe

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
  if (sessionError) error.value = mapAuthError(sessionError.message)
  hasRecoverySession.value ||= Boolean(sessionData.session)
  checkedSession.value = true
})

onBeforeUnmount(() => unsubscribe?.())

async function submit() {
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
    const result = await updatePassword(password.value)
    if (result.error) {
      error.value = result.error
      return
    }

    success.value = true
    await signOut()
    window.setTimeout(() => router.replace('/auth'), 1400)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="min-h-screen bg-[#ecfdf5] flex items-center justify-center p-4">
    <section class="w-full max-w-[440px] rounded-[20px] bg-white p-8 sm:p-10 shadow-[0_30px_70px_rgba(5,150,105,0.16)]">
      <template v-if="success">
        <div class="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12" /></svg>
        </div>
        <h1 class="text-center text-2xl font-extrabold tracking-tight text-zinc-900">Пароль обновлён</h1>
        <p class="mt-2 text-center text-sm leading-6 text-zinc-500">Перенаправляем на страницу входа…</p>
      </template>

      <template v-else-if="!checkedSession">
        <div class="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
        <p class="mt-4 text-center text-sm text-zinc-500">Проверяем ссылку для восстановления…</p>
      </template>

      <template v-else-if="!hasRecoverySession">
        <div class="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-500">
          <svg width="27" height="27" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
        </div>
        <h1 class="text-center text-2xl font-extrabold tracking-tight text-zinc-900">Ссылка недействительна</h1>
        <p class="mt-2 text-center text-sm leading-6 text-zinc-500">Ссылка могла истечь или уже была использована. Запросите восстановление ещё раз.</p>
        <RouterLink to="/auth" class="mt-7 block w-full rounded-xl bg-emerald-600 px-4 py-3 text-center text-sm font-bold text-white transition hover:bg-emerald-700">Вернуться ко входу</RouterLink>
      </template>

      <form v-else @submit.prevent="submit">
        <div class="mb-7">
          <p class="text-sm font-bold text-emerald-600">Альвиб – Онлайн Витрина</p>
          <h1 class="mt-3 text-2xl font-extrabold tracking-tight text-zinc-900">Создайте новый пароль</h1>
          <p class="mt-2 text-sm leading-6 text-zinc-500">Введите новый пароль для вашего аккаунта.</p>
        </div>

        <p v-if="error" class="mb-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{{ error }}</p>

        <label class="mb-5 block text-sm font-semibold text-zinc-700">
          Новый пароль
          <div class="relative mt-2">
            <input v-model="password" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" placeholder="Минимум 6 символов" class="w-full rounded-xl border border-zinc-200 px-4 py-3 pr-12 text-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100" @input="error = ''" />
            <button type="button" class="absolute inset-y-0 right-0 px-4 text-xs font-semibold text-zinc-500" @click="showPassword = !showPassword">{{ showPassword ? 'Скрыть' : 'Показать' }}</button>
          </div>
        </label>

        <label class="block text-sm font-semibold text-zinc-700">
          Повторите пароль
          <div class="relative mt-2">
            <input v-model="confirmPassword" :type="showConfirmPassword ? 'text' : 'password'" autocomplete="new-password" placeholder="Повторите пароль" :class="['w-full rounded-xl border px-4 py-3 pr-12 text-sm outline-none transition focus:ring-4', passwordsMatch === false ? 'border-red-400 focus:border-red-400 focus:ring-red-100' : 'border-zinc-200 focus:border-emerald-500 focus:ring-emerald-100']" @input="error = ''" />
            <button type="button" class="absolute inset-y-0 right-0 px-4 text-xs font-semibold text-zinc-500" @click="showConfirmPassword = !showConfirmPassword">{{ showConfirmPassword ? 'Скрыть' : 'Показать' }}</button>
          </div>
          <span v-if="passwordsMatch !== null" :class="['mt-2 block text-xs', passwordsMatch ? 'text-emerald-600' : 'text-red-500']">{{ passwordsMatch ? 'Пароли совпадают' : 'Пароли не совпадают' }}</span>
        </label>

        <button :disabled="loading" type="submit" class="mt-7 w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-[0_4px_16px_rgba(16,185,129,0.3)] transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60">{{ loading ? 'Сохраняем…' : 'Сохранить новый пароль' }}</button>
      </form>
    </section>
  </main>
</template>
