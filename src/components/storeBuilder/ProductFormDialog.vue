<script setup lang="ts">
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { tv } from 'tailwind-variants'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Textarea from 'primevue/textarea'
import InputChips from 'primevue/inputchips'
import type { Product } from '@/types/types'
import { calcDiscount } from '@/composables/useImageToBase64'
import { preparePhotoForUpload, uploadPhoto } from '@/composables/useStorageUpload'
import { getSession } from '@/services/authServices'
import { useStoreBuilderStore } from '@/stores/storeBuilder'
import { dedupeTagNames, normalizeTagName } from '@/services/tagService'

const props = defineProps<{ product: Product | null }>()
const emit = defineEmits<{ close: [] }>()

const store = useStoreBuilderStore()
const isEdit = computed(() => !!props.product)
const visible = ref(false)
const saving = ref(false)
const photoUploading = ref(false)
const photoPreparing = ref(false)
const saveError = ref('')
const errors = ref<{ name?: string; price?: string; salePrice?: string }>({})

interface PhotoItem {
  url?: string
  file?: File
  previewUrl?: string
}

const form = ref({
  name: props.product?.name ?? '',
  description: props.product?.description ?? '',
  price: props.product?.price?.toString() ?? '',
  salePrice: props.product?.salePrice?.toString() ?? '',
  tags: [...(props.product?.tags ?? [])] as string[],
})

const photoItems = ref<PhotoItem[]>(
  (props.product?.photos ?? (props.product?.photo ? [props.product.photo] : []))
    .slice(0, 3)
    .map((url) => ({ url })),
)
const draggingPhotoIndex = ref<number | null>(null)

onMounted(() => nextTick(() => { visible.value = true }))

onBeforeUnmount(() => {
  clearPhotoPreview()
})

const discount = computed(() => {
  const p = Number(form.value.price)
  const s = Number(form.value.salePrice)
  return p && s ? calcDiscount(p, s) : 0
})

const canAddPhoto = computed(() => photoItems.value.length < 3)
const suggestedTags = computed(() => {
  const selected = new Set(form.value.tags.map(normalizeTagName))
  return store.storeTags.filter((tag) => !selected.has(normalizeTagName(tag.name)))
})

const styles = tv({
  slots: {
    overlay: 'bg-black/50 p-2 sm:p-4 items-start sm:items-center',
    box: '!bg-[var(--app-surface)] rounded-[calc(var(--app-radius)+4px)] max-sm:rounded-[var(--app-radius)] w-full max-w-[680px] max-h-[calc(100dvh-1rem)] sm:max-h-[90vh] flex flex-col overflow-hidden shadow-[0_20px_60px_rgba(0,0,0,0.2)] transition-[background] duration-300',
    header: 'flex items-center justify-between px-4 sm:px-6 pt-4 sm:pt-5 pb-0 shrink-0',
    headerTitle: 'text-[17px] font-bold !text-[var(--app-text)]',
    closeBtn: 'w-8 h-8 flex items-center justify-center rounded-lg text-[var(--app-muted)] hover:bg-[var(--app-surface-alt)] transition-colors duration-[180ms]',
    content: 'flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5',
    cols: 'grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-4 sm:gap-6',
    photoZone: 'relative rounded-[var(--app-radius)] overflow-hidden border border-[var(--app-border)] transition-[border-color] duration-300',
    photoImg: 'w-full aspect-square object-cover',
    photoBtn: 'flex items-center justify-center gap-1.5 w-full py-[9px] text-xs font-semibold text-[var(--app-muted)] bg-[var(--app-surface-alt)] border-t border-[var(--app-border)] cursor-pointer transition-[background,color] duration-[180ms] hover:bg-[rgba(var(--app-primary-rgb),_0.08)] hover:text-[var(--app-primary)]',
    photoBtnDisabled: 'opacity-50 pointer-events-none',
    photoList: 'flex items-center gap-2 p-2.5 overflow-x-auto',
    photoSlot: 'group relative w-[76px] h-[76px] shrink-0 rounded-[calc(var(--app-radius)-3px)] overflow-hidden border border-[var(--app-border)] bg-[var(--app-surface-alt)] cursor-grab active:cursor-grabbing',
    mainPhoto: 'group relative mb-2 rounded-[var(--app-radius)] overflow-hidden border border-[var(--app-border)] bg-[var(--app-surface-alt)] aspect-square cursor-grab active:cursor-grabbing',
    photoSlotEmpty: 'w-[76px] h-[76px] shrink-0 flex flex-col items-center justify-center gap-1 rounded-[calc(var(--app-radius)-3px)] border border-dashed border-[var(--app-border)] text-[11px] text-[var(--app-muted)] cursor-pointer hover:text-[var(--app-primary)] hover:border-[var(--app-primary)] transition-[color,border-color] duration-180',
    photoNumber: 'absolute top-1.5 left-1.5 z-10 px-1.5 py-0.5 bg-black/55 rounded text-[10px] font-semibold text-white',
    photoRemove: 'absolute top-1 right-1 z-10 w-5 h-5 hidden group-hover:flex items-center justify-center rounded-full bg-black/55 text-white hover:bg-[#E85D47] transition-colors',
    photoReplace: 'absolute inset-x-0 bottom-0 z-10 hidden group-hover:flex justify-center py-1.5 bg-black/55 text-[10px] font-medium text-white cursor-pointer',
    photoEmpty: 'min-h-[176px] flex flex-col items-center justify-center gap-2.5 p-6 text-center text-[var(--app-muted)] cursor-pointer hover:bg-[rgba(var(--app-primary-rgb),_0.04)] hover:text-[var(--app-primary)] transition-[background,color] duration-180',
    formCol: 'flex flex-col',
    label: 'block text-[13px] sm:text-[14px] font-extrabold !text-[var(--app-text)] uppercase tracking-[.08em] mb-2.5',
    req: 'text-[var(--app-primary)]',
    input: 'w-full px-3.5 py-2.5 border border-[var(--app-border)] rounded-[var(--app-radius)] text-sm !text-[var(--app-text)] !bg-[var(--app-surface)] transition-[border-color,box-shadow] duration-[180ms] focus:border-[var(--app-primary)] focus:shadow-[0_0_0_3px_rgba(var(--app-primary-rgb),_0.12)] outline-none',
    inputInvalid: 'border-[#E85D47]',
    formGroup: 'mb-5',
    formRow2: 'grid grid-cols-1 sm:grid-cols-2 gap-4',
    fieldError: 'text-xs text-[#E85D47] mt-1 fade-in',
    fieldHint: 'text-xs text-[var(--app-muted)] mt-1',
    suggestedTagsWrap: 'mb-2.5',
    suggestedTagsHeader: 'flex items-center justify-between gap-2 mb-1.5',
    suggestedTagsTitle: 'text-[11px] font-semibold uppercase tracking-[.08em] text-[var(--app-muted)]',
    suggestedTagsCount: 'text-[11px] text-[var(--app-muted)]',
    suggestedTags: 'flex flex-wrap gap-1.5 max-h-[88px] overflow-y-auto pr-1',
    suggestedTag: 'inline-flex items-center px-2.5 py-[5px] bg-[var(--app-surface-alt)] text-[var(--app-muted)] rounded-full text-xs font-medium border border-[var(--app-border)] hover:border-[var(--app-primary)] hover:text-[var(--app-primary)] transition-colors duration-[180ms]',
    priceWrap: 'relative',
    discountBadge: 'absolute right-2.5 top-1/2 -translate-y-1/2 bg-[#E85D47] text-white text-[11px] font-bold px-[7px] py-[3px] rounded-full whitespace-nowrap fade-in pointer-events-none',
    saveErrBox: 'mx-4 sm:mx-6 mb-0 mt-3 px-3 py-2.5 bg-[rgba(232,93,71,0.08)] border border-[#E85D47]/30 rounded-[var(--app-radius)] text-xs text-[#E85D47]',
    footer: 'flex justify-end items-center gap-2.5 px-4 sm:px-6 py-3 sm:py-4 border-t border-[var(--app-border)] shrink-0 transition-[border-color] duration-300',
    cancelBtn: 'px-4 py-2.5 text-sm font-medium text-[var(--app-muted)] rounded-[var(--app-radius)] hover:bg-[var(--app-surface-alt)] hover:!text-[var(--app-text)] transition-[background,color] duration-[180ms]',
    saveBtn: 'inline-flex items-center justify-center gap-2 px-[22px] py-2.5 bg-[var(--app-primary)] text-[var(--app-primary-contrast)] rounded-[var(--app-radius)] text-sm font-semibold hover:opacity-85 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed transition-[opacity,transform] duration-[180ms]',
    spinner: 'w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin inline-block',
  },
})

const s = styles()

function validate() {
  const e: typeof errors.value = {}
  const price = Number(form.value.price)
  const salePrice = form.value.salePrice ? Number(form.value.salePrice) : null

  if (!form.value.name.trim()) e.name = 'Введите название товара'
  if (!form.value.price || isNaN(price) || price <= 0)
    e.price = 'Укажите корректную цену'
  if (form.value.salePrice) {
    if (salePrice === null || isNaN(salePrice) || salePrice <= 0) {
      e.salePrice = 'Укажите корректную цену со скидкой'
    } else if (!isNaN(price) && price > 0 && salePrice >= price) {
      e.salePrice = 'Цена со скидкой должна быть меньше обычной'
    }
  }
  return e
}

function clearPhotoPreview() {
  photoItems.value.forEach((item) => { if (item.previewUrl) URL.revokeObjectURL(item.previewUrl) })
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Не удалось прочитать изображение'))
    reader.readAsDataURL(file)
  })
}

function photoAt(index: number) {
  const item = photoItems.value[index]
  return item?.previewUrl || item?.url || null
}

function removePhoto(index: number) {
  const [item] = photoItems.value.splice(index, 1)
  if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl)
}

function movePhoto(toIndex: number) {
  const fromIndex = draggingPhotoIndex.value
  draggingPhotoIndex.value = null
  if (fromIndex === null || fromIndex === toIndex) return
  const [item] = photoItems.value.splice(fromIndex, 1)
  if (item) photoItems.value.splice(toIndex, 0, item)
}

function handleTagAdd(tagName: string) {
  form.value.tags = dedupeTagNames([...form.value.tags, tagName])
}

async function handleSave() {
  const e = validate()
  if (Object.keys(e).length) { errors.value = e; return }
  saveError.value = ''
  saving.value = true
  try {
    if (photoItems.value.some((item) => item.file)) {
      photoUploading.value = true
      const session = await getSession()
      const photos = await Promise.all(photoItems.value.map((item) =>
        item.file
          ? session
            ? uploadPhoto(item.file, session.user.id, 'product')
            : fileToDataUrl(item.file)
          : item.url,
      ))
      clearPhotoPreview()
      photoItems.value = photos.filter((photo): photo is string => Boolean(photo)).map((url) => ({ url }))
    }

    const photos = photoItems.value.map((item) => item.url).filter((photo): photo is string => Boolean(photo))

    await store.saveProduct({
      ...(props.product?.id ? { id: props.product.id } : {}),
      name: form.value.name,
      description: form.value.description,
      price: Number(form.value.price),
      salePrice: form.value.salePrice ? Number(form.value.salePrice) : null,
      tags: dedupeTagNames(form.value.tags),
      photos,
      photo: photos[0] ?? null,
    })
    handleClose()
  } catch (err) {
    saveError.value = err instanceof Error ? err.message : 'Ошибка при сохранении'
    saving.value = false
  } finally {
    photoUploading.value = false
  }
}

function handleClose() {
  visible.value = false
  setTimeout(() => emit('close'), 260)
}

async function handlePhotoUpload(e: Event, replaceIndex?: number) {
  const files = [...((e.target as HTMLInputElement).files ?? [])]
  ;(e.target as HTMLInputElement).value = ''
  if (!files.length) return

  saveError.value = ''
  photoPreparing.value = true

  try {
    const filesToAdd = files.slice(0, replaceIndex === undefined ? 3 - photoItems.value.length : 1)
    for (const file of filesToAdd) {
      const preparedFile = await preparePhotoForUpload(file)
      const item: PhotoItem = { file: preparedFile, previewUrl: URL.createObjectURL(preparedFile) }
      if (replaceIndex === undefined) {
        photoItems.value.push(item)
      } else {
        const previous = photoItems.value[replaceIndex]
        if (previous?.previewUrl) URL.revokeObjectURL(previous.previewUrl)
        photoItems.value.splice(replaceIndex, 1, item)
      }
    }
  } catch (err) {
    saveError.value = err instanceof Error ? err.message : 'Ошибка при обработке фото'
  } finally {
    photoPreparing.value = false
  }
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    :modal="true"
    :closable="false"
    :draggable="false"
    :dismissableMask="true"
    @hide="emit('close')"
    :pt="{
      mask: { class: s.overlay() },
      root: { class: s.box() },
      header: { class: 'hidden' },
      content: { class: 'p-0 flex-1 overflow-hidden flex flex-col' },
      footer: { class: 'hidden' },
    }"
  >
    <!-- Custom header -->
    <div :class="s.header()">
      <h3 :class="s.headerTitle()">{{ isEdit ? 'Редактировать товар' : 'Новый товар' }}</h3>
      <button :class="s.closeBtn()" @click="handleClose">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
    </div>

    <!-- Body -->
    <div :class="s.content()">
      <div :class="s.cols()">
        <!-- Photo column -->
        <div>
          <div
            v-if="photoItems.length"
            :class="s.mainPhoto()"
            draggable="true"
            @dragstart="draggingPhotoIndex = 0"
            @dragend="draggingPhotoIndex = null"
            @dragover.prevent
            @drop.prevent="movePhoto(0)"
          >
            <img :src="photoAt(0)!" alt="Главное фото товара" :class="s.photoImg()" />
            <span :class="s.photoNumber()">Главная</span>
            <button type="button" :class="s.photoRemove()" :disabled="photoUploading || photoPreparing" aria-label="Удалить главное фото" @click="removePhoto(0)">×</button>
            <label :class="[s.photoReplace(), (photoUploading || photoPreparing) && s.photoBtnDisabled()]">Заменить главное
              <input type="file" accept="image/*,.heic,.heif" class="hidden" :disabled="photoUploading || photoPreparing" @change="handlePhotoUpload($event, 0)" />
            </label>
          </div>
          <div :class="s.photoZone()" data-tour="product-photo">
            <label v-if="!photoItems.length" :class="[s.photoEmpty(), (photoUploading || photoPreparing) && s.photoBtnDisabled()]">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5v14M5 12h14" /></svg>
              <strong class="text-sm !text-[var(--app-text)]">Добавить фотографии</strong>
              <span class="text-xs">До 3 фото · первое станет главным</span>
              <input type="file" multiple accept="image/*,.heic,.heif" class="hidden" :disabled="photoUploading || photoPreparing" @change="handlePhotoUpload" />
            </label>
            <div v-else :class="s.photoList()">
              <div
                v-for="(_, index) in photoItems.slice(1)"
                :key="index + 1"
                :class="s.photoSlot()"
                draggable="true"
                @dragstart="draggingPhotoIndex = index + 1"
                @dragend="draggingPhotoIndex = null"
                @dragover.prevent
                @drop.prevent="movePhoto(index + 1)"
              >
                <img :src="photoAt(index + 1)!" :alt="`Фото товара ${index + 2}`" :class="s.photoImg()" />
                <button type="button" :class="s.photoRemove()" :disabled="photoUploading || photoPreparing" :aria-label="`Удалить фото ${index + 2}`" @click="removePhoto(index + 1)">×</button>
                <label :class="[s.photoReplace(), (photoUploading || photoPreparing) && s.photoBtnDisabled()]">Заменить
                  <input type="file" accept="image/*,.heic,.heif" class="hidden" :disabled="photoUploading || photoPreparing" @change="handlePhotoUpload($event, index + 1)" />
                </label>
              </div>
              <label v-if="canAddPhoto" :class="[s.photoSlotEmpty(), (photoUploading || photoPreparing) && s.photoBtnDisabled()]">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14" /></svg>
                Добавить
                <input type="file" multiple accept="image/*,.heic,.heif" class="hidden" :disabled="photoUploading || photoPreparing" @change="handlePhotoUpload" />
              </label>
            </div>
            <div v-if="photoUploading || photoPreparing" class="absolute inset-0 flex items-center justify-center bg-black/30 backdrop-blur-[2px]">
              <span class="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            </div>
          </div>
          <p v-if="photoItems.length > 1" class="mt-2 text-xs text-[var(--app-muted)]">Перетащите фото, чтобы выбрать главное.</p>
        </div>

        <!-- Form column -->
        <div :class="s.formCol()">
          <div :class="s.formGroup()" data-tour="product-name">
            <label :class="s.label()">Название <span :class="s.req()">*</span></label>
            <InputText
              v-model="form.name"
              placeholder="Например: Керамическая кружка"
              maxlength="80"
              :pt="{
                root: {
                  class: [s.input(), errors.name && s.inputInvalid()],
                  onInput: () => (errors.name = ''),
                },
              }"
            />
            <div v-if="errors.name" :class="s.fieldError()">{{ errors.name }}</div>
          </div>

          <div :class="s.formGroup()">
            <label :class="s.label()">Описание</label>
            <Textarea
              v-model="form.description"
              placeholder="Расскажите о товаре…"
              :rows="3"
              :pt="{ root: { class: s.input() + ' resize-none min-h-[80px]' } }"
            />
          </div>

          <div :class="s.formRow2()" data-tour="product-price">
            <div :class="s.formGroup()">
              <label :class="s.label()">Цена, ₽ <span :class="s.req()">*</span></label>
              <InputText
                v-model="form.price"
                type="number"
                min="0"
                placeholder="2 400"
                :pt="{
                  root: {
                    class: [s.input(), errors.price && s.inputInvalid()],
                    onInput: () => (errors.price = ''),
                  },
                }"
              />
              <div v-if="errors.price" :class="s.fieldError()">{{ errors.price }}</div>
            </div>

            <div :class="s.formGroup()">
              <label :class="s.label()">Цена со скидкой, ₽</label>
              <div :class="s.priceWrap()">
                <InputText
                  v-model="form.salePrice"
                  type="number"
                  min="0"
                  placeholder="1 800"
                  :pt="{
                    root: {
                      class:
                        s.input() +
                        ' pr-14' +
                        (form.salePrice ? ' text-[var(--app-primary)]' : '') +
                        (errors.salePrice ? ' ' + s.inputInvalid() : ''),
                      onInput: () => (errors.salePrice = ''),
                    },
                  }"
                />
                <span v-if="discount > 0" :class="s.discountBadge()">−{{ discount }}%</span>
              </div>
              <div v-if="errors.salePrice" :class="s.fieldError()">{{ errors.salePrice }}</div>
            </div>
          </div>

          <div :class="s.formGroup()" data-tour="product-tags">
            <label :class="s.label()">Теги</label>
            <div v-if="suggestedTags.length" :class="s.suggestedTagsWrap()">
              <div :class="s.suggestedTagsHeader()">
                <span :class="s.suggestedTagsTitle()">Теги магазина</span>
                <span :class="s.suggestedTagsCount()">+{{ suggestedTags.length }} доступно</span>
              </div>
              <div :class="s.suggestedTags()">
                <button
                  v-for="tag in suggestedTags"
                  :key="tag.id"
                  type="button"
                  :class="s.suggestedTag()"
                  @click="handleTagAdd(tag.name)"
                >
                  + {{ tag.name }}
                </button>
              </div>
            </div>
            <InputChips
              v-model="form.tags"
              placeholder="Добавить тег…"
              :max="5"
              separator=","
              :pt="{

                inputText: {
                  class:
                    'flex-1 min-w-[80px] border-none outline-none text-[13px] font-[inherit] bg-transparent !text-[var(--app-text)] placeholder:text-[var(--app-muted)]',
                },
                chip: {
                  class:
                    'inline-flex items-center gap-1.5 px-2.5 py-[3px] bg-[rgba(var(--app-primary-rgb),_0.1)] text-[var(--app-primary)] rounded-full text-xs font-medium',
                },
                chipIcon: {
                  class: 'w-4 h-4 rounded-full text-[var(--app-primary)] opacity-70 hover:opacity-100',
                },
              }"
            />
            <div :class="s.fieldHint()">
              Нажмите Enter чтобы добавить тег · максимум 5. Новые теги сохранятся в общем списке магазина вместе с товаром.
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Save error -->
    <div v-if="saveError" :class="s.saveErrBox()">{{ saveError }}</div>

    <!-- Custom footer -->
    <div :class="s.footer()">
      <button :class="s.cancelBtn()" @click="handleClose">Отмена</button>
      <button :class="s.saveBtn()" data-tour="product-save" :disabled="saving || photoUploading" @click="handleSave">
        <span v-if="saving" :class="s.spinner()" />
        <span v-else>Сохранить товар</span>
      </button>
    </div>
  </Dialog>
</template>

<style lang="scss" scoped>
/* Tailwind v4 doesn't pierce PrimeVue shadow DOM — use :deep for Dialog teleport overrides */
:deep(.p-dialog-mask) {
  align-items: center;
  justify-content: center;
}
</style>
