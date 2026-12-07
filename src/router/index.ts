import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'
import { getCurrentUser, pingActivity } from '@/services/authServices'
import { trackPageView } from '@/services/yandexMetrika'
import { GUEST_STORE_KEY } from '@/stores/storeBuilder'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/auth',
      name: 'auth',
      component: () => import('../views/AuthView.vue'),
      meta: { public: true },
    },
    {
      path: '/reset-password',
      name: 'reset-password',
      component: () => import('../views/ResetPasswordView.vue'),
      meta: { public: true },
    },
    {
      path: '/documents/:slug(terms|privacy|offer|consent|cookies)',
      name: 'document',
      component: () => import('../views/DocumentsView.vue'),
      meta: { public: true },
    },
    {
      path: '/',
      name: 'home',
      component: HomeView,
      meta: { guest: true },
    },
    {
      path: '/preview',
      name: 'preview',
      component: () => import('../views/StorefrontView.vue'),
      meta: { guest: true },
    },
    {
      path: '/stores',
      name: 'stores',
      component: () => import('../views/StoreCatalogView.vue'),
      meta: { public: true },
    },
    {
      path: '/admin',
      name: 'admin',
      component: () => import('../views/AdminView.vue'),
      meta: { admin: true },
    },
    {
      path: '/:slug',
      name: 'storefront',
      component: () => import('../views/StorefrontView.vue'),
      meta: { public: true },
      props: true,
    },
  ],
})

router.beforeEach(async (to) => {
  const current = await getCurrentUser()
  const isPublic = to.meta.public === true
  const isGuest = to.meta.guest === true && typeof window !== 'undefined' &&
    window.localStorage.getItem(GUEST_STORE_KEY) !== null

  if (!current && !isPublic && !isGuest) return { name: 'auth' }
  if (current && to.name === 'auth') return { name: 'home' }
  if (to.meta.admin === true && !current?.isAdmin) return { name: 'home' }
})

router.afterEach((to, from) => {
  if (typeof window === 'undefined') {
    return
  }

  void pingActivity()

  const currentUrl = new URL(to.fullPath, window.location.origin).href
  const previousUrl = from.fullPath
    ? new URL(from.fullPath, window.location.origin).href
    : document.referrer

  trackPageView(currentUrl, previousUrl)
})

export default router
