<script setup lang="ts">
import { computed } from 'vue'
import { tv } from 'tailwind-variants'
import { useAppTheme } from '@/composables/useAppTheme'

const props = withDefaults(defineProps<{ size?: 'sm' | 'md' }>(), { size: 'md' })

const { isDark, toggle } = useAppTheme()

const styles = tv({
  slots: {
    root: 'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full border transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-ring)]',
    icon: 'transition-transform duration-300',
  },
  variants: {
    size: {
      sm: { root: 'size-8', icon: 'size-4' },
      md: { root: 'size-10', icon: 'size-[18px]' },
    },
  },
  defaultVariants: { size: 'md' },
})

const { root, icon } = styles({ size: props.size })

const label = computed(() => (isDark.value ? 'Включить светлую тему' : 'Включить тёмную тему'))
</script>

<template>
  <button
    type="button"
    :class="root()"
    class="border-line bg-surface text-muted hover:border-primary hover:text-primary"
    :aria-label="label"
    :title="label"
    :aria-pressed="isDark"
    @click="toggle"
  >
    <svg
      v-if="isDark"
      :class="icon()"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
    <svg
      v-else
      :class="icon()"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.5 6.5 0 0 0 9.8 9.8Z" />
    </svg>
  </button>
</template>
