<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { tv } from 'tailwind-variants'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import {
  loadStoreCatalogPage,
  type StoreCatalogItem,
  type StoreCatalogSort,
} from '@/services/storeService'

const stores = ref<StoreCatalogItem[]>([])
const loading = ref(false)
const loadingMore = ref(false)
const hasMore = ref(false)
const errorMessage = ref('')

const searchInput = ref('')
const searchTerm = ref('')
const sort = ref<StoreCatalogSort>('views-desc')

const sortOptions: { label: string; value: StoreCatalogSort }[] = [
  { label: 'Сначала популярные', value: 'views-desc' },
  { label: 'Сначала непопулярные', value: 'views-asc' },
]

const viewsFormatter = new Intl.NumberFormat('ru-RU')
const SEARCH_DEBOUNCE_MS = 300

let searchTimer: ReturnType<typeof setTimeout> | undefined
// Guards against a slow response overwriting the results of a newer request.
let requestId = 0

const styles = tv({
  slots: {
    name: 'line-clamp-2 text-xl font-extrabold leading-7',
    views:
      'absolute right-5 top-5 inline-flex items-center gap-1 text-xs font-medium text-[#98a2b3] whitespace-nowrap',
    viewsIcon: 'size-3.5',
    toolbar: 'mb-6 flex flex-col gap-3 sm:mb-8 sm:flex-row sm:items-center sm:justify-between',
    searchWrap: 'relative w-full sm:max-w-sm',
    searchIcon:
      'pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-[#98a2b3]',
    searchInput:
      'w-full !pl-9 rounded-xl border border-[#eaecf0] bg-white py-2.5 pr-3 text-sm text-[#172033] shadow-sm outline-none transition placeholder:text-[#98a2b3] focus:border-[#2f855a] focus:ring-2 focus:ring-[#2f855a]/20',
    sortRoot:
      'inline-flex w-full items-center gap-2 rounded-xl border border-[#eaecf0] bg-white px-3 py-2.5 text-sm text-[#172033] shadow-sm transition hover:border-[#b7e4c7] sm:w-72',
    sortLabel: 'min-w-0 flex-1 truncate text-left text-sm text-[#172033]',
    sortDropdown: 'size-4 text-[#98a2b3]',
    sortPanel: 'mt-1 rounded-xl border border-[#eaecf0] bg-white shadow-lg',
    sortOption: 'px-3 py-2 text-sm text-[#172033]',
    sortOptionSelected: 'bg-[#ecfdf3] text-[#276749] font-semibold',
  },
})

const {
  name,
  views,
  viewsIcon,
  toolbar,
  searchWrap,
  searchIcon,
  searchInput: searchInputClass,
  sortRoot,
  sortLabel,
  sortDropdown,
  sortPanel,
  sortOption,
  sortOptionSelected,
} = styles()

const empty = computed(() => !loading.value && !errorMessage.value && stores.value.length === 0)
const emptyMessage = computed(() =>
  searchTerm.value
    ? `По запросу «${searchTerm.value}» ничего не найдено.`
    : 'В каталоге пока нет магазинов.',
)

function onSearchInput() {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    searchTerm.value = searchInput.value.trim()
  }, SEARCH_DEBOUNCE_MS)
}

async function loadPage(loadMore = false) {
  if (loadMore && (loadingMore.value || !hasMore.value)) return

  const id = ++requestId

  if (loadMore) loadingMore.value = true
  else {
    loading.value = true
    errorMessage.value = ''
  }

  try {
    const page = await loadStoreCatalogPage(loadMore ? stores.value.length : 0, {
      search: searchTerm.value,
      sort: sort.value,
    })
    if (id !== requestId) return

    stores.value = loadMore ? [...stores.value, ...page.stores] : page.stores
    hasMore.value = page.hasMore
  } catch {
    if (id === requestId) errorMessage.value = 'Не удалось загрузить каталог. Попробуйте ещё раз.'
  } finally {
    if (id === requestId) {
      loading.value = false
      loadingMore.value = false
    }
  }
}

function logoFallback(store: StoreCatalogItem) {
  return store.name.trim().charAt(0).toUpperCase() || 'М'
}

function sortOptionPt({ context }: { context: { selected?: boolean } }) {
  return {
    class: context.selected ? [sortOption(), sortOptionSelected()] : [sortOption()],
  }
}

watch([searchTerm, sort], () => {
  hasMore.value = false
  void loadPage()
})

onMounted(() => {
  void loadPage()
})

onBeforeUnmount(() => {
  clearTimeout(searchTimer)
})
</script>

<template>
  <main class="min-h-full bg-[#f8fafc] text-[#172033]">
    <section class="mx-auto max-w-7xl px-4 py-10 sm:px-8 sm:py-16">
      <header class="mb-8 max-w-3xl sm:mb-12">
        <div class="mb-5 flex items-center gap-3">
          <img src="/logo.png" alt="Alwib" class="size-10 rounded-xl" >
          <span class="text-sm font-extrabold uppercase tracking-[0.14em] text-[#2f855a]">Онлайн витрина</span>
        </div>
        <h1 class="text-3xl font-extrabold tracking-[-0.04em] sm:text-5xl">Каталог магазинов</h1>
        <p class="mt-4 max-w-3xl text-base leading-7 text-[#667085] sm:text-lg">
          Находите интересные товары у независимых продавцов. Все витрины созданы и запущены на Alwib — выбирайте магазин и переходите к покупкам.
        </p>
      </header>

      <div :class="toolbar()">
        <div :class="searchWrap()">
          <svg
            :class="searchIcon()"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <InputText
            v-model="searchInput"
            type="search"
            placeholder="Поиск по магазинам"
            aria-label="Поиск по магазинам"
            :pt="{ root: { class: searchInputClass() } }"
            @input="onSearchInput"
          />
        </div>

        <Select
          v-model="sort"
          :options="sortOptions"
          option-label="label"
          option-value="value"
          aria-label="Сортировка магазинов"
          :pt="{
            root: { class: sortRoot() },
            label: { class: sortLabel() },
            dropdown: { class: sortDropdown() },
            overlay: { class: sortPanel() },
            option: sortOptionPt,
          }"
        />
      </div>

      <div v-if="loading" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div v-for="item in 6" :key="item" class="h-64 animate-pulse rounded-2xl bg-white" />
      </div>

      <div v-else-if="errorMessage" class="rounded-2xl border border-[#fecaca] bg-white p-8 text-center">
        <p class="text-[#b42318]">{{ errorMessage }}</p>
        <button
          type="button"
          class="mt-5 rounded-lg bg-[#2f855a] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#276749]"
          @click="loadPage()"
        >
          Повторить
        </button>
      </div>

      <div v-else-if="empty" class="rounded-2xl border border-dashed border-[#d0d5dd] bg-white p-10 text-center text-[#667085]">
        {{ emptyMessage }}
      </div>

      <template v-else>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <article
            v-for="store in stores"
            :key="store.id"
            class="relative flex min-h-80 flex-col rounded-2xl border border-[#eaecf0] bg-white p-6 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-lg"
          >
            <div
              :class="views()"
              :title="`Просмотров: ${viewsFormatter.format(store.views)}`"
            >
              <svg
                :class="viewsIcon()"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
              >
                <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
              <span class="sr-only">Просмотры:</span>
              <span>{{ viewsFormatter.format(store.views) }}</span>
            </div>
            <div class="mb-6 flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#e5e7eb] p-2 text-3xl font-extrabold text-[#2f855a]">
              <img
                v-if="store.logoUrl"
                :src="store.logoUrl"
                :alt="`Логотип ${store.name}`"
                class="size-full rounded-full object-cover"
              >
              <span v-else>{{ logoFallback(store) }}</span>
            </div>
            <h2 :class="name()">{{ store.name }}</h2>
            <p class="mt-3 line-clamp-4 text-[15px] leading-6 text-[#667085] py-3">{{ store.description }}</p>
            <RouterLink
              :to="{ name: 'storefront', params: { slug: store.slug } }"
              class="mt-auto inline-flex w-full items-center justify-center rounded-lg bg-[#2f855a] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#276749]"
            >
              Посмотреть
            </RouterLink>
          </article>
        </div>

        <div v-if="hasMore" class="mt-8 flex justify-center">
          <button
            type="button"
            :disabled="loadingMore"
            class="rounded-lg border border-[#b7e4c7] bg-white px-5 py-3 text-sm font-bold text-[#276749] transition hover:bg-[#ecfdf3] disabled:cursor-wait disabled:opacity-60"
            @click="loadPage(true)"
          >
            {{ loadingMore ? 'Загружаем…' : 'Показать ещё' }}
          </button>
        </div>
      </template>
    </section>
  </main>
</template>
