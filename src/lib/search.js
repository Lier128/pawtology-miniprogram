const norm = (s) => String(s ?? '').toLowerCase().trim()

function isSubsequence (q, target) {
  let i = 0
  for (const ch of target) {
    if (ch === q[i]) i++
    if (i === q.length) return true
  }
  return i === q.length
}

export function searchFoods (foods, query) {
  const q = norm(query)
  if (!q) return foods
  return foods.filter((f) => {
    const initial = norm(f.pinyin_initial)
    return (
      norm(f.name).includes(q) ||
      norm(f.pinyin).includes(q) ||
      (q.length <= initial.length && isSubsequence(q, initial))
    )
  })
}