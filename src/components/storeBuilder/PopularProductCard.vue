<script setup lang="ts">
import { computed } from 'vue'
import { tv } from 'tailwind-variants'
import type { Product } from '@/types/types'
import { calcDiscount, formatRub } from '@/composables/useImageToBase64'
import CartQuantityControl from '@/components/storeBuilder/CartQuantityControl.vue'
import ProductPhotoGallery from '@/components/storeBuilder/ProductPhotoGallery.vue'

const props = defineProps<{ product: Product; quantity: number }>()
const emit = defineEmits<{
  click: [product: Product]
  increment: [productId: string]
  decrement: [productId: string]
}>()

const styles = tv({
  slots: {
    root: 'relative flex h-full w-full min-h-[176px] overflow-hidden rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--surface)] shadow-[var(--card-shadow)] transition-[transform,box-shadow] duration-200 hover:scale-[1.01] hover:shadow-[var(--card-shadow-hover)] cursor-pointer',
    media: 'relative h-full w-[38%] min-w-[132px] shrink-0 overflow-hidden bg-[var(--surface-alt)] sm:w-[30%]',
    body: 'flex min-w-0 flex-1 flex-col justify-between gap-3 p-4 sm:p-5',
    tags: 'flex flex-wrap gap-1',
    tag: 'inline-flex rounded-full bg-[rgba(var(--accent-rgb),_0.1)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent)]',
    name: 'line-clamp-2 text-[16px] font-bold leading-snug text-[var(--text)] sm:text-[18px]',
    desc: 'line-clamp-2 text-[12px] leading-relaxed text-[var(--text-sub)] sm:text-[13px]',
    footer: 'flex flex-wrap items-center justify-between gap-2',
    price: 'font-bold text-[15px] text-[var(--text)] sm:text-[17px]',
    sale: 'font-bold text-[15px] text-[var(--accent)] sm:text-[17px]',
    original: 'ml-1 text-[11px] text-[var(--text-sub)] line-through sm:text-[13px]',
    badge: 'absolute right-2.5 top-2.5 z-10 rounded-full bg-[#E85D47] px-2 py-0.5 text-[10px] font-bold text-white',
    cart: 'absolute left-2.5 top-2.5 z-10',
    view: 'rounded-[var(--btn-radius)] bg-[rgba(var(--accent-rgb),_0.1)] px-3 py-2 text-xs font-bold whitespace-nowrap text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-white',
  },
})
const s = styles()
const discount = computed(() => calcDiscount(props.product.price, props.product.salePrice))
const visibleTags = computed(() => props.product.tags.slice(0, 2))
</script>

<template>
  <article :class="s.root()" @click="emit('click', product)">
    <div :class="s.media()">
      <ProductPhotoGallery :photos="product.photos" :name="product.name" variant="card" />
      <CartQuantityControl :quantity="quantity" size="sm" floating :class="s.cart()" @increment="emit('increment', product.id)" @decrement="emit('decrement', product.id)" />
      <span v-if="discount > 0" :class="s.badge()">−{{ discount }}%</span>
    </div>
    <div :class="s.body()">
      <div class="flex flex-col gap-1.5">
        <div v-if="visibleTags.length" :class="s.tags()">
          <span v-for="tag in visibleTags" :key="tag" :class="s.tag()">{{ tag }}</span>
        </div>
        <div :class="s.name()">{{ product.name }}</div>
        <div :class="s.desc()">{{ product.description }}</div>
      </div>
      <div :class="s.footer()">
        <div>
          <template v-if="product.salePrice">
            <span :class="s.sale()">{{ formatRub(product.salePrice) }}</span>
            <span :class="s.original()">{{ formatRub(product.price) }}</span>
          </template>
          <span v-else :class="s.price()">{{ formatRub(product.price) }}</span>
        </div>
        <button type="button" :class="s.view()" @click.stop="emit('click', product)">Посмотреть</button>
      </div>
    </div>
  </article>
</template>
