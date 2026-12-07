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
    bars: 'flex w-full items-end gap-[3px]',
    bar: 'min-h-[2px] flex-1 rounded-t-[3px] transition-[height]',
    footer: 'mt-2 flex items-center justify-between text-[11px] text-[#98a2b3]',
  },
})

const { root, bars, bar, footer } = styles()

const max = computed(() => Math.max(1, ...props.points.map((point) => point.value)))
const total = computed(() => props.points.reduce((sum, point) => sum + point.value, 0))

function barHeight(value: number): string {
  const percent = Math.max(2, Math.round((value / max.value) * 100))
  return `${percent}%`
}

const firstDay = computed(() => props.points[0]?.day ?? null)
const lastDay = computed(() => props.points[props.points.length - 1]?.day ?? null)
</script>

<template>
  <div :class="root()">
    <div :class="bars()" :style="{ height: `${height}px` }">
      <div
        v-for="point in points"
        :key="point.day"
        :class="bar()"
        :style="{ height: barHeight(point.value), backgroundColor: color }"
        :title="`${formatDayShort(point.day)}: ${formatNumber(point.value)}`"
      />
    </div>
    <div :class="footer()">
      <span>{{ firstDay ? formatDayShort(firstDay) : '' }}</span>
      <span>всего {{ formatNumber(total) }}</span>
      <span>{{ lastDay ? formatDayShort(lastDay) : '' }}</span>
    </div>
  </div>
</template>
