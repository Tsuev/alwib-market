import './assets/main.css'
import 'driver.js/dist/driver.css'
import 'tippy.js/dist/tippy.css'
import 'vue3-carousel/carousel.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import PrimeVue from 'primevue/config'
import Aura from '@primeuix/themes/aura'
import ToastService from 'primevue/toastservice'
import ConfirmationService from 'primevue/confirmationservice'

import App from './App.vue'
import router from './router'

const app = createApp(App)

app.use(createPinia())
app.use(router)

app.use(PrimeVue, {
  theme: {
    preset: Aura,
    options: {
      darkModeSelector: '[data-theme="darkminimal"], [data-theme="darkwarm"], [data-theme="pinkdark"], [data-theme="greendark"], [data-app-theme="dark"]',
    },
  },
})
app.use(ToastService)
app.use(ConfirmationService)

app.mount('#app')
