<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { loadStoreCatalogPage, type StoreCatalogItem } from '@/services/storeService'

const stores = ref<StoreCatalogItem[]>([])
const loading = ref(false)
const loadingMore = ref(false)
const hasMore = ref(false)
const errorMessage = ref('')

const empty = computed(() => !loading.value && !errorMessage.value && stores.value.length === 0)

async function loadPage(loadMore = false) {
  if (loadMore ? loadingMore.value || !hasMore.value : loading.value) return

  if (loadMore) loadingMore.value = true
  else errorMessage.value = ''

  try {
    const page = await loadStoreCatalogPage(loadMore ? stores.value.length : 0)
    stores.value = loadMore ? [...stores.value, ...page.stores] : page.stores
    hasMore.value = page.hasMore
  } catch {
    errorMessage.value = 'Не удалось загрузить каталог. Попробуйте ещё раз.'
  } finally {
    loading.value = false
    loadingMore.value = false
  }
}

function logoFallback(store: StoreCatalogItem) {
  return store.name.trim().charAt(0).toUpperCase() || 'М'
}

onMounted(() => {
  void loadPage()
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
        В каталоге пока нет магазинов.
      </div>

      <template v-else>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <article
            v-for="store in stores"
            :key="store.id"
            class="flex min-h-80 flex-col rounded-2xl border border-[#eaecf0] bg-white p-6 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-lg"
          >
            <div class="mb-6 flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#e5e7eb] p-2 text-3xl font-extrabold text-[#2f855a]">
              <img
                v-if="store.logoUrl"
                :src="store.logoUrl"
                :alt="`Логотип ${store.name}`"
                class="size-full rounded-full object-cover"
              >
              <span v-else>{{ logoFallback(store) }}</span>
            </div>
            <h2 class="line-clamp-2 text-xl font-extrabold leading-7">{{ store.name }}</h2>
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
