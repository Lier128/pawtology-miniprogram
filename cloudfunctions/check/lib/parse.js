// AI 可能给每项带可选字段（portion / additive_alerts / product_guess 等），
// 这里只做结构兜底，不丢字段——上面这些字段由页面按需展示。
function normalizeItems (list) {
  if (!Array.isArray(list)) return []
  return list.map((raw) => {
    if (raw && typeof raw === 'object') return { ...raw }
    return { name: String(raw == null ? '' : raw) }
  })
}

function parseR1Response (text) {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('no json found')
  }
  const obj = JSON.parse(text.slice(start, end + 1))
  return {
    red: normalizeItems(obj.red),
    yellow: normalizeItems(obj.yellow),
    green: normalizeItems(obj.green)
  }
}

function toFallbackYellow (foodList) {
  return {
    red: [],
    yellow: foodList.map((name) => ({ name, reason: '这条我没把握，建议先人工查证再喂', portion: '' })),
    green: []
  }
}

module.exports = { parseR1Response, toFallbackYellow }
