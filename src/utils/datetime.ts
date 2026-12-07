const dateFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

const dayShortFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
})

const dateTimeFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

const relativeFormatter = new Intl.RelativeTimeFormat('ru', { numeric: 'auto' })

function parse(value: string | null | undefined): Date | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatDate(value: string | null | undefined): string {
  const date = parse(value)
  return date ? dateFormatter.format(date) : '—'
}

export function formatDayShort(value: string | null | undefined): string {
  const date = parse(value)
  return date ? dayShortFormatter.format(date) : ''
}

export function formatDateTime(value: string | null | undefined): string {
  const date = parse(value)
  return date ? dateTimeFormatter.format(date) : '—'
}

export function formatRelative(value: string | null | undefined): string {
  const date = parse(value)
  if (!date) return '—'

  const diffMs = Date.now() - date.getTime()
  const minutes = Math.round(diffMs / 60_000)

  if (minutes < 1) return 'только что'
  if (minutes < 60) return relativeFormatter.format(-minutes, 'minute')

  const hours = Math.round(minutes / 60)
  if (hours < 24) return relativeFormatter.format(-hours, 'hour')

  const days = Math.round(hours / 24)
  if (days < 30) return relativeFormatter.format(-days, 'day')

  return formatDate(value)
}

export function formatNumber(value: number | null | undefined): string {
  return new Intl.NumberFormat('ru-RU').format(Number(value ?? 0))
}
