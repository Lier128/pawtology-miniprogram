const DAY = 86400000

const labelOf = (d, now) => {
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const diff = Math.round((today - day) / DAY)
  if (diff === 0) return '今天'
  if (diff === 1) return '昨天'
  return (d.getMonth() + 1) + '月' + d.getDate() + '日'
}

export function groupHistoryByDay (items, now = new Date()) {
  const map = new Map()
  for (const it of items) {
    const d = new Date(it.checked_at)
    const key = labelOf(d, now)
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(it)
  }
  return [...map.entries()].map(([label, its]) => ({ label, items: its }))
}

export function filterHistoryByRange (items, range, now = new Date()) {
  if (range === '全部') return items
  const days = range === '近7天' ? 7 : 30
  const cutoff = now.getTime() - days * DAY
  return items.filter((it) => new Date(it.checked_at).getTime() >= cutoff)
}