<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { tv } from 'tailwind-variants'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Tabs from 'primevue/tabs'
import TabList from 'primevue/tablist'
import Tab from 'primevue/tab'
import TabPanels from 'primevue/tabpanels'
import TabPanel from 'primevue/tabpanel'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import TrendChart from '@/components/admin/TrendChart.vue'
import BarChart from '@/components/admin/BarChart.vue'
import ThemeToggle from '@/components/ThemeToggle.vue'
import {
  createPasswordResetLink,
  deleteAdminStore,
  loadAdminStats,
  loadAdminStores,
  loadAdminUsers,
  setStoreHidden,
  type AdminStats,
  type AdminStore,
  type AdminUser,
} from '@/services/adminService'
import { formatDate, formatDateTime, formatNumber, formatRelative } from '@/utils/datetime'

const toast = useToast()
const confirm = useConfirm()

const tab = ref('overview')
const stats = ref<AdminStats | null>(null)
const stores = ref<AdminStore[]>([])
const users = ref<AdminUser[]>([])

const loading = ref({ stats: true, stores: true, users: true })
const busyId = ref<string | null>(null)

const resetLink = ref('')
const resetLinkDialog = ref(false)

const styles = tv({
  slots: {
    page: 'min-h-screen bg-app text-ink',
    container: 'mx-auto max-w-7xl px-4 py-8 sm:px-8 sm:py-12',
    topbar: 'mb-8 flex flex-wrap items-center justify-between gap-4',
    brand: 'flex items-center gap-3',
    brandMark: 'size-10 rounded-xl bg-primary p-2 text-primary-contrast',
    brandLabel: 'text-sm font-extrabold uppercase tracking-[0.14em] text-primary',
    title: 'mt-1 text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl',
    topbarActions: 'flex items-center gap-3',
    ghostLink:
      'rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink shadow-[var(--app-shadow)] transition hover:border-primary hover:text-primary-ink',
    kpiGrid: 'mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4',
    kpiCard: 'rounded-2xl border border-line bg-surface p-4 shadow-[var(--app-shadow)]',
    kpiLabel: 'text-xs font-semibold uppercase tracking-[0.08em] text-faint',
    kpiValue: 'mt-2 text-2xl font-extrabold tracking-tight',
    kpiHint: 'mt-1 text-xs text-muted',
    chartGrid: 'mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2',
    panelCard: 'rounded-2xl border border-line bg-surface p-4 shadow-[var(--app-shadow)] sm:p-5',
    panelTitle: 'text-sm font-extrabold',
    panelHint: 'mt-1 text-xs text-faint',
    panelBody: 'mt-4',
    tableCard: 'rounded-2xl border border-line bg-surface shadow-[var(--app-shadow)]',
    cellTitle: 'font-semibold text-ink',
    cellMuted: 'text-xs text-faint',
    actions: 'flex items-center justify-end gap-1',
    iconBtn:
      'inline-flex size-8 items-center justify-center rounded-lg border border-line bg-surface text-muted transition hover:border-primary hover:text-primary-ink disabled:pointer-events-none disabled:opacity-50',
    iconBtnDanger:
      'inline-flex size-8 items-center justify-center rounded-lg border border-line bg-surface text-muted transition hover:border-danger hover:bg-danger-soft hover:text-danger disabled:pointer-events-none disabled:opacity-50',
    icon: 'size-4',
    badge: 'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold',
    linkMuted: 'text-primary hover:underline',
    dialogBody: 'break-all rounded-lg bg-surface-alt p-3 text-xs text-ink',
  },
  variants: {
    state: {
      published: { badge: 'bg-primary-soft text-primary-ink' },
      hidden: { badge: 'bg-danger-soft text-danger' },
      draft: { badge: 'bg-surface-alt text-muted' },
      pro: { badge: 'bg-primary-soft text-primary-ink' },
      free: { badge: 'bg-surface-alt text-muted' },
      active: { badge: 'bg-primary-soft text-primary-ink' },
      stale: { badge: 'bg-surface-alt text-muted' },
    },
  },
})

const s = styles()

const kpis = computed(() => {
  const totals = stats.value?.totals
  if (!totals) return []

  return [
    {
      label: 'Пользователи',
      value: formatNumber(totals.users),
      hint: `${formatNumber(totals.confirmedUsers)} подтвердили email`,
    },
    {
      label: 'Магазины',
      value: formatNumber(totals.publishedStores),
      hint: `${formatNumber(totals.hiddenStores)} скрыто из каталога`,
    },
    {
      label: 'Товары',
      value: formatNumber(totals.products),
      hint: `в среднем ${(totals.products / Math.max(1, totals.stores)).toFixed(1)} на магазин`,
    },
    {
      label: 'Просмотры',
      value: formatNumber(totals.views),
      hint: `${formatNumber(totals.storeViews)} магазинов, ${formatNumber(totals.productViews)} товаров`,
    },
  ]
})

const activityKpis = computed(() => {
  const active = stats.value?.active
  if (!active) return []

  return [
    { label: 'Активны сегодня', value: formatNumber(active.dau) },
    { label: 'За 7 дней', value: formatNumber(active.wau) },
    { label: 'За 30 дней', value: formatNumber(active.mau) },
    { label: 'Pro-подписки', value: formatNumber(stats.value?.subscriptions.active ?? 0) },
  ]
})

function notify(severity: 'success' | 'error', detail: string) {
  toast.add({
    severity,
    summary: severity === 'success' ? 'Готово' : 'Ошибка',
    detail,
    life: 3500,
  })
}

async function loadStats() {
  loading.value.stats = true
  try {
    stats.value = await loadAdminStats(30)
  } catch (error) {
    notify('error', error instanceof Error ? error.message : 'Не удалось загрузить статистику')
  } finally {
    loading.value.stats = false
  }
}

async function loadStores() {
  loading.value.stores = true
  try {
    stores.value = await loadAdminStores()
  } catch (error) {
    notify('error', error instanceof Error ? error.message : 'Не удалось загрузить магазины')
  } finally {
    loading.value.stores = false
  }
}

async function loadUsers() {
  loading.value.users = true
  try {
    users.value = await loadAdminUsers()
  } catch (error) {
    notify('error', error instanceof Error ? error.message : 'Не удалось загрузить пользователей')
  } finally {
    loading.value.users = false
  }
}

async function toggleHidden(store: AdminStore) {
  busyId.value = store.id
  try {
    await setStoreHidden(store.id, !store.hidden)
    store.hidden = !store.hidden
    notify('success', store.hidden ? 'Магазин скрыт из каталога' : 'Магазин снова виден в каталоге')
    void loadStats()
  } catch (error) {
    notify('error', error instanceof Error ? error.message : 'Не удалось изменить видимость')
  } finally {
    busyId.value = null
  }
}

function askDelete(store: AdminStore) {
  const label = store.name || store.slug || 'без названия'

  confirm.require({
    header: 'Удалить магазин?',
    message: `Магазин «${label}» и все его товары будут удалены безвозвратно.`,
    icon: undefined,
    acceptLabel: 'Удалить',
    rejectLabel: 'Отмена',
    acceptClass: 'p-button-danger',
    accept: async () => {
      busyId.value = store.id
      try {
        await deleteAdminStore(store.id)
        stores.value = stores.value.filter((item) => item.id !== store.id)
        notify('success', 'Магазин удалён')
        void loadStats()
      } catch (error) {
        notify('error', error instanceof Error ? error.message : 'Не удалось удалить магазин')
      } finally {
        busyId.value = null
      }
    },
  })
}

async function issueResetLink(user: AdminUser) {
  busyId.value = user.id
  try {
    const result = await createPasswordResetLink(user.id)
    resetLink.value = result.link
    resetLinkDialog.value = true
  } catch (error) {
    notify('error', error instanceof Error ? error.message : 'Не удалось создать ссылку')
  } finally {
    busyId.value = null
  }
}

async function copyResetLink() {
  try {
    await navigator.clipboard.writeText(resetLink.value)
    notify('success', 'Ссылка скопирована')
  } catch {
    notify('error', 'Не удалось скопировать ссылку')
  }
}

function isRecentlyActive(user: AdminUser): boolean {
  if (!user.lastActivityAt) return false
  return Date.now() - new Date(user.lastActivityAt).getTime() < 7 * 24 * 60 * 60 * 1000
}

onMounted(() => {
  void loadStats()
  void loadStores()
  void loadUsers()
})
</script>

<template>
  <main :class="s.page()">
    <div :class="s.container()">
      <header :class="s.topbar()">
        <div :class="s.brand()">
          <img src="/logo.png" alt="Alwib" :class="s.brandMark()" >
          <div>
            <div :class="s.brandLabel()">Онлайн витрина · админ</div>
            <h1 :class="s.title()">Админ-панель</h1>
          </div>
        </div>
        <div :class="s.topbarActions()">
          <ThemeToggle size="sm" />
          <RouterLink to="/" :class="s.ghostLink()">На сайт</RouterLink>
        </div>
      </header>

      <Tabs v-model:value="tab">
        <TabList>
          <Tab value="overview">Обзор</Tab>
          <Tab value="stores">Магазины</Tab>
          <Tab value="users">Пользователи</Tab>
        </TabList>

        <TabPanels>
          <TabPanel value="overview">
            <div :class="s.kpiGrid()">
              <div v-for="kpi in kpis" :key="kpi.label" :class="s.kpiCard()">
                <div :class="s.kpiLabel()">{{ kpi.label }}</div>
                <div :class="s.kpiValue()">{{ kpi.value }}</div>
                <div :class="s.kpiHint()">{{ kpi.hint }}</div>
              </div>
            </div>

            <div :class="s.kpiGrid()">
              <div v-for="kpi in activityKpis" :key="kpi.label" :class="s.kpiCard()">
                <div :class="s.kpiLabel()">{{ kpi.label }}</div>
                <div :class="s.kpiValue()">{{ kpi.value }}</div>
              </div>
            </div>

            <div :class="s.chartGrid()">
              <section :class="s.panelCard()">
                <h2 :class="s.panelTitle()">Новые пользователи</h2>
                <p :class="s.panelHint()">Регистрации за последние 30 дней</p>
                <div :class="s.panelBody()">
                  <TrendChart :points="stats?.series.signups ?? []" color="var(--app-primary)" />
                </div>
              </section>

              <section :class="s.panelCard()">
                <h2 :class="s.panelTitle()">Просмотры страниц</h2>
                <p :class="s.panelHint()">Открытия магазинов и карточек товаров</p>
                <div :class="s.panelBody()">
                  <BarChart :points="stats?.series.views ?? []" color="#3b82f6" />
                </div>
              </section>

              <section :class="s.panelCard()">
                <h2 :class="s.panelTitle()">Активные пользователи</h2>
                <p :class="s.panelHint()">Уникальные визиты по дням</p>
                <div :class="s.panelBody()">
                  <TrendChart :points="stats?.series.activeUsers ?? []" color="#8b5cf6" />
                </div>
              </section>

              <section :class="s.panelCard()">
                <h2 :class="s.panelTitle()">Новые магазины</h2>
                <p :class="s.panelHint()">Создано витрин за 30 дней</p>
                <div :class="s.panelBody()">
                  <BarChart :points="stats?.series.stores ?? []" color="#f59e0b" />
                </div>
              </section>
            </div>

            <section :class="s.panelCard()">
              <h2 :class="s.panelTitle()">Топ магазинов по просмотрам</h2>
              <p :class="s.panelHint()">Всего {{ formatNumber(stats?.totals.stores ?? 0) }} магазинов</p>
              <ul :class="s.panelBody()" class="space-y-2">
                <li
                  v-for="store in stats?.topStores ?? []"
                  :key="store.id"
                  class="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2 last:border-0 last:pb-0"
                >
                  <div>
                    <div :class="s.cellTitle()">{{ store.name || 'Без названия' }}</div>
                    <div :class="s.cellMuted()">
                      {{ store.slug ? `/${store.slug}` : 'slug не задан' }} · {{ store.ownerEmail || 'нет владельца' }}
                    </div>
                  </div>
                  <span :class="[s.badge({ state: store.hidden ? 'hidden' : 'published' })]">
                    {{ formatNumber(store.views) }} просм.
                  </span>
                </li>
              </ul>
            </section>
          </TabPanel>

          <TabPanel value="stores">
            <div :class="s.tableCard()">
              <DataTable
                :value="stores"
                :loading="loading.stores"
                data-key="id"
                scrollable
                paginator
                :rows="12"
                :rows-per-page-options="[12, 25, 50]"
                sort-mode="single"
                removable-sort
                :pt="{ root: { class: 'text-sm' } }"
              >
                <Column header="Магазин" field="name" sortable>
                  <template #body="{ data }">
                    <div :class="s.cellTitle()">{{ data.name || 'Без названия' }}</div>
                    <div :class="s.cellMuted()">
                      {{ data.slug ? `/${data.slug}` : 'slug не задан' }} · {{ formatDate(data.createdAt) }}
                    </div>
                  </template>
                </Column>

                <Column header="Владелец" field="ownerEmail" sortable>
                  <template #body="{ data }">
                    <span class="text-ink">{{ data.ownerEmail || '—' }}</span>
                  </template>
                </Column>

                <Column header="Просмотры" field="views" sortable style="width: 110px">
                  <template #body="{ data }">{{ formatNumber(data.views) }}</template>
                </Column>

                <Column header="Товары" field="productsCount" sortable style="width: 100px">
                  <template #body="{ data }">{{ formatNumber(data.productsCount) }}</template>
                </Column>

                <Column header="Статус" style="width: 130px">
                  <template #body="{ data }">
                    <span
                      :class="s.badge({ state: data.hidden ? 'hidden' : data.slug ? 'published' : 'draft' })"
                    >
                      {{ data.hidden ? 'Скрыт' : data.slug ? 'Опубликован' : 'Черновик' }}
                    </span>
                  </template>
                </Column>

                <Column header="" style="width: 130px; min-width: 130px">
                  <template #body="{ data }">
                    <div :class="s.actions()">
                      <a
                        v-if="data.slug"
                        :href="`/${data.slug}`"
                        target="_blank"
                        rel="noopener"
                        :class="s.iconBtn()"
                        :title="`Открыть /${data.slug}`"
                        :aria-label="`Открыть /${data.slug}`"
                      >
                        <svg :class="s.icon()" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="M14 3h7v7M21 3l-9 9M10 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5" />
                        </svg>
                      </a>
                      <button
                        type="button"
                        :class="s.iconBtn()"
                        :title="data.hidden ? 'Показать в каталоге' : 'Скрыть из каталога'"
                        :aria-label="data.hidden ? 'Показать в каталоге' : 'Скрыть из каталога'"
                        :disabled="busyId === data.id"
                        @click="toggleHidden(data)"
                      >
                        <svg v-if="data.hidden" :class="s.icon()" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                        <svg v-else :class="s.icon()" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="M3 3l18 18M10.6 10.6a3 3 0 0 0 4.2 4.2M9.9 5.2A10.9 10.9 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.6 8.6 2 12 2 12s3.5 6 10 6a10.9 10.9 0 0 0 4.1-.8" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        :class="s.iconBtnDanger()"
                        title="Удалить магазин"
                        aria-label="Удалить магазин"
                        :disabled="busyId === data.id"
                        @click="askDelete(data)"
                      >
                        <svg :class="s.icon()" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6" />
                        </svg>
                      </button>
                    </div>
                  </template>
                </Column>
              </DataTable>
            </div>
          </TabPanel>

          <TabPanel value="users">
            <div :class="s.tableCard()">
              <DataTable
                :value="users"
                :loading="loading.users"
                data-key="id"
                scrollable
                paginator
                :rows="15"
                :rows-per-page-options="[15, 30, 60]"
                sort-mode="single"
                removable-sort
                :pt="{ root: { class: 'text-sm' } }"
              >
                <Column header="Пользователь" field="email" sortable>
                  <template #body="{ data }">
                    <div :class="s.cellTitle()">{{ data.email }}</div>
                    <div :class="s.cellMuted()">
                      {{ data.emailConfirmed ? 'email подтверждён' : 'email не подтверждён' }}
                    </div>
                  </template>
                </Column>

                <Column header="Магазины" field="storesCount" sortable style="width: 110px">
                  <template #body="{ data }">{{ formatNumber(data.storesCount) }}</template>
                </Column>

                <Column header="Регистрация" field="createdAt" sortable style="width: 130px">
                  <template #body="{ data }">
                    <span :class="s.cellMuted()">{{ formatDate(data.createdAt) }}</span>
                  </template>
                </Column>

                <Column header="Последняя активность" field="lastActivityAt" sortable>
                  <template #body="{ data }">
                    <div class="flex flex-col gap-0.5">
                      <span
                        :class="s.badge({ state: isRecentlyActive(data) ? 'active' : 'stale' })"
                        class="w-fit"
                      >
                        {{ formatRelative(data.lastActivityAt) }}
                      </span>
                      <span :class="s.cellMuted()">{{ formatDateTime(data.lastActivityAt) }}</span>
                    </div>
                  </template>
                </Column>

                <Column header="Последний вход" field="lastSignInAt" sortable style="width: 170px">
                  <template #body="{ data }">
                    <span :class="s.cellMuted()">{{ formatDateTime(data.lastSignInAt) }}</span>
                  </template>
                </Column>

                <Column header="" style="width: 170px">
                  <template #body="{ data }">
                    <div :class="s.actions()">
                      <Button
                        label="Сброс пароля"
                        size="small"
                        text
                        :loading="busyId === data.id"
                        @click="issueResetLink(data)"
                      />
                    </div>
                  </template>
                </Column>
              </DataTable>
            </div>
          </TabPanel>
        </TabPanels>
      </Tabs>

      <Dialog
        v-model:visible="resetLinkDialog"
        header="Ссылка для сброса пароля"
        modal
        :style="{ width: '34rem', maxWidth: '92vw' }"
      >
        <p class="mb-3 text-sm text-muted">
          Ссылка действует 60 минут. Передайте её пользователю — письмо уходит автоматически, если настроен SMTP.
        </p>
        <div :class="s.dialogBody()">{{ resetLink }}</div>
        <template #footer>
          <Button label="Копировать" size="small" @click="copyResetLink" />
        </template>
      </Dialog>
    </div>
  </main>
</template>
