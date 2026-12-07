<script setup lang="ts">
import { computed, ref } from 'vue'
import { Carousel, Slide, Pagination, Navigation } from 'vue3-carousel'
import { placeholderSvg } from '@/composables/useImageToBase64'

const props = withDefaults(defineProps<{
  photos: string[]
  name: string
  variant: 'card' | 'gallery'
}>(), {
  photos: () => [],
})

const activeSlide = ref(0)
const images = computed(() =>
  props.photos.length ? props.photos : [placeholderSvg(props.name, 500, 500)],
)

const galleryConfig = {
  itemsToShow: 1,
  wrapAround: true,
  slideEffect: 'fade' as const,
  mouseDrag: false,
  touchDrag: false,
  height: '100%',
}

const thumbnailsConfig = {
  itemsToShow: 4,
  wrapAround: true,
  touchDrag: false,
  mouseDrag: false,
  gap: 8,
}

function slideTo(index: number) {
  activeSlide.value = index
}
</script>

<template>
  <div class="product-photo-gallery" :class="`product-photo-gallery--${variant}`">
    <Carousel
      v-if="variant === 'card'"
      v-model="activeSlide"
      :items-to-show="1"
      :wrap-around="images.length > 1"
      :mouse-drag="images.length > 1"
      :touch-drag="images.length > 1"
      :transition="260"
      :i18n="{
        ariaGallery: `Фотографии товара: ${name}`,
        ariaNavigateToSlide: 'Открыть фотографию {slideNumber}',
      }"
    >
      <Slide v-for="(image, index) in images" :key="image">
        <img :src="image" :alt="`${name}, фото ${index + 1}`" class="product-photo-gallery__image" loading="lazy" />
      </Slide>
      <template v-if="images.length > 1" #addons><Pagination /></template>
    </Carousel>

    <div v-else class="product-photo-gallery__gallery">
      <Carousel
        id="product-gallery"
        v-bind="galleryConfig"
        v-model="activeSlide"
        :wrap-around="images.length > 1"
        :i18n="{ ariaGallery: `Фотографии товара: ${name}` }"
      >
        <Slide v-for="(image, index) in images" :key="image">
          <img :src="image" :alt="`${name}, фото ${index + 1}`" class="product-photo-gallery__image" />
        </Slide>
      </Carousel>

      <Carousel
        v-if="images.length > 1"
        id="product-thumbnails"
        v-bind="thumbnailsConfig"
        v-model="activeSlide"
        class="product-photo-gallery__thumbnails"
        :wrap-around="images.length > thumbnailsConfig.itemsToShow"
        :i18n="{ ariaGallery: 'Миниатюры фотографий товара' }"
      >
        <Slide v-for="(image, index) in images" :key="image">
          <template #default="{ currentIndex, isActive }">
            <button
              type="button"
              class="product-photo-gallery__thumb"
              :class="{ 'product-photo-gallery__thumb--active': isActive }"
              :aria-label="`Открыть фотографию ${index + 1}`"
              @click="slideTo(currentIndex)"
            >
              <img :src="image" :alt="''" />
            </button>
          </template>
        </Slide>
        <template #addons><Navigation /></template>
      </Carousel>
    </div>
  </div>
</template>

<style scoped>
.product-photo-gallery { width: 100%; height: 100%; }
.product-photo-gallery--card :deep(.carousel), .product-photo-gallery--card :deep(.carousel__viewport), .product-photo-gallery--card :deep(.carousel__track), .product-photo-gallery--card :deep(.carousel__slide) { height: 100%; }
.product-photo-gallery__image { display: block; width: 100%; height: 100%; object-fit: contain; }
.product-photo-gallery--card :deep(.carousel__pagination) { position: absolute; z-index: 2; bottom: 7px; width: 100%; gap: 5px; }
.product-photo-gallery--card :deep(.carousel__pagination-button) { width: 6px; height: 6px; padding: 0; border-radius: 999px; background: rgba(255,255,255,.58); box-shadow: 0 1px 4px rgba(0,0,0,.3); }
.product-photo-gallery--card :deep(.carousel__pagination-button--active) { width: 18px; background: var(--app-primary); }
.product-photo-gallery__gallery { display: flex; height: 100%; flex-direction: column; background: var(--app-surface-alt); }
.product-photo-gallery__gallery > :first-child { min-height: 0; flex: 1; }
.product-photo-gallery__gallery > :first-child :deep(.carousel), .product-photo-gallery__gallery > :first-child :deep(.carousel__viewport), .product-photo-gallery__gallery > :first-child :deep(.carousel__track), .product-photo-gallery__gallery > :first-child :deep(.carousel__slide) { height: 100%; }
.product-photo-gallery__thumbnails { flex: 0 0 68px; padding: 8px 28px; background: var(--app-surface); }
.product-photo-gallery__thumb { display: block; width: 100%; height: 52px; overflow: hidden; border: 2px solid transparent; border-radius: calc(var(--app-radius) - 2px); opacity: .65; transition: opacity .18s, border-color .18s; }
.product-photo-gallery__thumb--active { border-color: var(--app-primary); opacity: 1; }
.product-photo-gallery__thumb img { width: 100%; height: 100%; object-fit: cover; }
.product-photo-gallery__thumbnails :deep(.carousel__prev), .product-photo-gallery__thumbnails :deep(.carousel__next) { width: 24px; color: var(--app-muted); }
</style>
