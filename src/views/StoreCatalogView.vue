<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { tv } from 'tailwind-variants'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import ThemeToggle from '@/components/ThemeToggle.vue'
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
    page: 'min-h-screen bg-app text-ink',
    header: 'sticky top-0 z-30 border-b border-line bg-app/85 backdrop-blur-xl',
    headerInner: 'mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-8',
    brand: 'flex items-center gap-3',
    brandMark: 'size-9 rounded-xl object-contain',
    brandText: 'flex flex-col leading-tight',
    brandName: 'text-sm font-extrabold tracking-[-0.01em] text-ink',
    brandLabel: 'text-[10px] font-bold uppercase tracking-[0.18em] text-primary',
    headerActions: 'flex items-center gap-2',
    hero: 'relative overflow-hidden border-b border-line',
    heroGlow:
      'pointer-events-none absolute -right-24 -top-32 size-[28rem] rounded-full bg-[radial-gradient(circle_at_center,var(--app-grid),transparent_70%)]',
    heroInner: 'relative mx-auto max-w-7xl px-4 pb-10 pt-12 sm:px-8 sm:pb-14 sm:pt-16',
    eyebrow:
      'inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-primary',
    title: 'mt-5 max-w-3xl text-3xl font-extrabold tracking-[-0.04em] sm:text-5xl',
    subtitle: 'mt-4 max-w-2xl text-base leading-7 text-muted sm:text-lg',
    body: 'mx-auto max-w-7xl px-4 py-8 sm:px-8 sm:py-10',
    toolbar:
      'mb-6 flex flex-col gap-3 sm:mb-8 sm:flex-row sm:items-center sm:justify-between',
    searchWrap: 'relative w-full sm:max-w-sm',
    searchIcon: 'pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-faint',
    searchInput:
      'w-full !border-line !bg-surface !pl-9 !pr-3 !py-2.5 !text-sm !text-ink !shadow-[var(--app-shadow)] placeholder:!text-faint focus:!border-primary',
    sortRoot:
      'inline-flex w-full items-center gap-2 !border !border-line !bg-surface !px-3 !py-2.5 !text-sm !text-ink !shadow-[var(--app-shadow)] sm:w-72',
    sortLabel: 'min-w-0 flex-1 truncate text-left text-sm text-ink',
    sortDropdown: 'size-4 text-faint',
    sortPanel: 'mt-1 rounded-xl border border-line bg-surface shadow-[var(--app-shadow-lg)]',
    sortOption: 'px-3 py-2 text-sm text-ink',
    sortOptionSelected: 'bg-primary-soft font-semibold text-primary-ink',
    grid: 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3',
    card: 'group relative flex min-h-80 flex-col rounded-2xl border border-line bg-surface p-5 shadow-[var(--app-shadow)] transition duration-300 hover:-translate-y-1 hover:border-primary/40',
    views:
      'absolute right-5 top-5 inline-flex items-center gap-1 text-xs font-medium text-faint',
    viewsIcon: 'size-3.5',
    logo: 'mb-5 flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-line bg-surface-alt p-2 text-2xl font-extrabold text-primary',
    name: 'line-clamp-2 pr-16 text-lg font-extrabold leading-6 tracking-[-0.01em]',
    description: 'mt-3 line-clamp-4 text-sm leading-6 text-muted',
    cta: 'mt-auto inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-contrast transition hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-ring)]',
    ctaArrow: 'size-4 transition-transform duration-200 group-hover:translate-x-0.5',
    skeleton: 'h-64 animate-pulse rounded-2xl border border-line bg-surface-alt',
    stateBox: 'rounded-2xl border border-line bg-surface p-10 text-center text-muted',
    stateError: 'rounded-2xl border border-line bg-danger-soft p-8 text-center',
    loadMore:
      'rounded-xl border border-line bg-surface px-5 py-3 text-sm font-bold text-primary-ink shadow-[var(--app-shadow)] transition hover:border-primary disabled:cursor-wait disabled:opacity-60',
  },
})

const {
  page,
  header,
  headerInner,
  brand,
  brandMark,
  brandText,
  brandName,
  brandLabel,
  headerActions,
  hero,
  heroGlow,
  heroInner,
  eyebrow,
  title,
  subtitle,
  body,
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
  grid,
  card,
  views,
  viewsIcon,
  logo,
  name,
  description,
  cta,
  ctaArrow,
  skeleton,
  stateBox,
  stateError,
  loadMore,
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
    const pageData = await loadStoreCatalogPage(loadMore ? stores.value.length : 0, {
      search: searchTerm.value,
      sort: sort.value,
    })
    if (id !== requestId) return

    stores.value = loadMore ? [...stores.value, ...pageData.stores] : pageData.stores
    hasMore.value = pageData.hasMore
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
  <main :class="page()">
    <header :class="header()">
      <div :class="headerInner()">
        <RouterLink to="/" :class="brand()">
          <img src="/logo.png" alt="Alwib" :class="brandMark()" >
          <span :class="brandText()">
            <span :class="brandName()">Онлайн Витрина</span>
            <span :class="brandLabel()">каталог магазинов</span>
          </span>
        </RouterLink>
        <div :class="headerActions()">
          <ThemeToggle size="sm" />
        </div>
      </div>
    </header>

    <section :class="hero()">
      <div :class="heroGlow()" />
      <div :class="heroInner()">
        <span :class="eyebrow()">Каталог</span>
        <h1 :class="title()">Магазины, которые уже работают на Alwib</h1>
        <p :class="subtitle()">
          Находите интересные товары у независимых продавцов: выбирайте витрину, смотрите
          ассортимент и переходите к покупкам.
        </p>
      </div>
    </section>

    <section :class="body()">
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

      <div v-if="loading" :class="grid()">
        <div v-for="item in 6" :key="item" :class="skeleton()" />
      </div>

      <div v-else-if="errorMessage" :class="stateError()">
        <p class="text-danger">{{ errorMessage }}</p>
        <button
          type="button"
          :class="[cta(), 'mt-5 w-auto px-4']"
          @click="loadPage()"
        >
          Повторить
        </button>
      </div>

      <div v-else-if="empty" :class="stateBox()">
        {{ emptyMessage }}
      </div>

      <template v-else>
        <div :class="grid()">
          <article v-for="store in stores" :key="store.id" :class="card()">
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

            <div :class="logo()">
              <img
                v-if="store.logoUrl"
                :src="store.logoUrl"
                :alt="`Логотип ${store.name}`"
                class="size-full rounded-xl object-cover"
              >
              <span v-else>{{ logoFallback(store) }}</span>
            </div>

            <h2 :class="name()">{{ store.name }}</h2>
            <p :class="description()">{{ store.description }}</p>

            <RouterLink
              :to="{ name: 'storefront', params: { slug: store.slug } }"
              :class="[cta(), 'mt-5']"
            >
              Посмотреть
              <svg
                :class="ctaArrow()"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </RouterLink>
          </article>
        </div>

        <div v-if="hasMore" class="mt-8 flex justify-center">
          <button
            type="button"
            :disabled="loadingMore"
            :class="loadMore()"
            @click="loadPage(true)"
          >
            {{ loadingMore ? 'Загружаем…' : 'Показать ещё' }}
          </button>
        </div>
      </template>
    </section>
  </main>
</template>
