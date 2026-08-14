function parseR1Response (text) {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('no json found')
  }
  const obj = JSON.parse(text.slice(start, end + 1))
  return {
    red: Array.isArray(obj.red) ? obj.red : [],
    yellow: Array.isArray(obj.yellow) ? obj.yellow : [],
    green: Array.isArray(obj.green) ? obj.green : []
  }
}

function toFallbackYellow (foodList) {
  return {
    red: [],
    yellow: foodList.map((name) => ({ name, reason: '这条我没把握，建议先人工查证再喂' })),
    green: []
  }
}

module.exports = { parseR1Response, toFallbackYellow }