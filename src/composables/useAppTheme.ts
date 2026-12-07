import { computed, ref } from 'vue'

export type AppThemeMode = 'light' | 'dark' | 'system'
type ResolvedTheme = 'light' | 'dark'

const STORAGE_KEY = 'alwib:app-theme'
const DARK_QUERY = '(prefers-color-scheme: dark)'

function readStoredMode(): AppThemeMode {
  if (typeof window === 'undefined') return 'system'
  const stored = window.localStorage.getItem(STORAGE_KEY)
  return stored === 'light' || stored === 'dark' ? stored : 'system'
}

const mode = ref<AppThemeMode>(readStoredMode())
const systemDark = ref(
  typeof window !== 'undefined' ? window.matchMedia(DARK_QUERY).matches : false,
)

const resolved = computed<ResolvedTheme>(() =>
  mode.value === 'system' ? (systemDark.value ? 'dark' : 'light') : mode.value,
)

let initialized = false

function paint(theme: ResolvedTheme) {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.appTheme = theme

  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0b1210' : '#f8fafc')
}

export function applyAppTheme(next: AppThemeMode = mode.value) {
  mode.value = next
  if (typeof window !== 'undefined') {
    if (next === 'system') window.localStorage.removeItem(STORAGE_KEY)
    else window.localStorage.setItem(STORAGE_KEY, next)
  }
  paint(resolved.value)
}

export function toggleAppTheme() {
  applyAppTheme(resolved.value === 'dark' ? 'light' : 'dark')
}

export function initAppTheme() {
  if (initialized || typeof window === 'undefined') {
    paint(resolved.value)
    return
  }
  initialized = true

  const media = window.matchMedia(DARK_QUERY)
  systemDark.value = media.matches
  media.addEventListener('change', (event) => {
    systemDark.value = event.matches
    if (mode.value === 'system') paint(resolved.value)
  })

  paint(resolved.value)
}

export function useAppTheme() {
  return {
    mode,
    resolved,
    isDark: computed(() => resolved.value === 'dark'),
    setMode: applyAppTheme,
    toggle: toggleAppTheme,
  }
}
