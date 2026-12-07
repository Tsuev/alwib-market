<script setup lang="ts">
import { computed } from 'vue'
import { tv } from 'tailwind-variants'
import { formatDayShort, formatNumber } from '@/utils/datetime'
import type { AdminSeriesPoint } from '@/services/adminService'

const props = withDefaults(
  defineProps<{
    points: AdminSeriesPoint[]
    color?: string
    height?: number
  }>(),
  { color: '#2f855a', height: 120 },
)

const styles = tv({
  slots: {
    root: 'w-full',
    chart: 'block w-full',
    footer: 'mt-2 flex items-center justify-between text-[11px] text-[#98a2b3]',
  },
})

const { root, chart, footer } = styles()

const WIDTH = 100
const HEIGHT = 40
const PADDING = 2

const values = computed(() => props.points.map((point) => point.value))
const max = computed(() => Math.max(1, ...values.value))
const total = computed(() => values.value.reduce((sum, value) => sum + value, 0))

const coords = computed(() => {
  const count = Math.max(1, props.points.length - 1)
  return props.points.map((point, index) => {
    const x = PADDING + (index / count) * (WIDTH - PADDING * 2)
    const y = HEIGHT - PADDING - (point.value / max.value) * (HEIGHT - PADDING * 2)
    return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) }
  })
})

const linePath = computed(() =>
  coords.value.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`).join(' '),
)

const areaPath = computed(() => {
  if (!coords.value.length) return ''
  const first = coords.value[0]
  const last = coords.value[coords.value.length - 1]
  return `${linePath.value} L${last.x},${HEIGHT} L${first.x},${HEIGHT} Z`
})

const gradientId = computed(() => `line-gradient-${props.color.replace('#', '')}`)

const firstDay = computed(() => props.points[0]?.day ?? null)
const lastDay = computed(() => props.points[props.points.length - 1]?.day ?? null)
</script>

<template>
  <div :class="root()">
    <svg
      :class="chart()"
      :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
      :style="{ height: `${height}px` }"
      preserveAspectRatio="none"
      role="img"
      aria-hidden="true"
    >
      <defs>
        <linearGradient :id="gradientId" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" :stop-color="color" stop-opacity="0.22" />
          <stop offset="100%" :stop-color="color" stop-opacity="0" />
        </linearGradient>
      </defs>
      <path :d="areaPath" :fill="`url(#${gradientId})`" />
      <path
        :d="linePath"
        fill="none"
        :stroke="color"
        stroke-width="1.5"
        stroke-linejoin="round"
        stroke-linecap="round"
        vector-effect="non-scaling-stroke"
      />
    </svg>
    <div :class="footer()">
      <span>{{ firstDay ? formatDayShort(firstDay) : '' }}</span>
      <span>всего {{ formatNumber(total) }}</span>
      <span>{{ lastDay ? formatDayShort(lastDay) : '' }}</span>
    </div>
  </div>
</template>
