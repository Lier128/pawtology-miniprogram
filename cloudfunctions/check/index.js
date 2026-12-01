const { filterBlacklist } = require('./lib/blacklist')
const { SYSTEM_PROMPT, buildUserPrompt } = require('./lib/prompt')
const { parseR1Response, toFallbackYellow } = require('./lib/parse')

// 云函数出口偶发 IPv6 不可达：优先 IPv4，避免 fetch failed
try { require('dns').setDefaultResultOrder('ipv4first') } catch (e) {}

const DEEPSEEK_URL = 'https://api.deepseek.com/v1/chat/completions'
const TIMEOUT_MS = 15000
const MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-reasoner'

exports.main = async (event = {}) => {
  const { petProfile, foodList = [], allergies = [] } = event
  // 兼容页面传 is_quick_mode（约定字段）；老调用方不传时按普通模式
  const isQuickMode = !!(event.is_quick_mode || event.isQuickMode)
  const allergyList = Array.isArray(allergies) ? allergies.filter(Boolean) : []
  if (!petProfile || !Array.isArray(foodList) || foodList.length === 0) {
    return { ok: false, error: '参数不完整' }
  }
  try {
    const { red, rest } = filterBlacklist(petProfile, foodList, allergyList)
    let yellow = []
    let green = []
    if (rest.length > 0) {
      if (!process.env.DEEPSEEK_API_KEY) return { ok: false, error: 'DEEPSEEK_API_KEY 未配置' }
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
      try {
        const r = await fetch(DEEPSEEK_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + process.env.DEEPSEEK_API_KEY
          },
          body: JSON.stringify({
            model: MODEL,
            messages: [
              { role: 'system', content: SYSTEM_PROMPT },
              {
                role: 'user',
                content: buildUserPrompt(petProfile, rest, {
                  allergies: allergyList,
                  isQuickMode
                })
              }
            ],
            stream: false,
            temperature: 0.3
          }),
          signal: controller.signal
        })
        const data = await r.json()
        const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content
        if (content) {
          // 保留 AI 返回的可选字段（portion 等），解析规则见 lib/parse.js
          const parsed = parseR1Response(content)
          yellow = parsed.yellow
          green = parsed.green
        } else {
          yellow = toFallbackYellow(rest).yellow
        }
      } catch (e) {
        yellow = toFallbackYellow(rest).yellow
      } finally {
        clearTimeout(timer)
      }
    }
    return { ok: true, data: { red, yellow, green, checkedAt: new Date().toISOString() } }
  } catch (e) {
    return { ok: false, error: e.message || 'internal error' }
  }
}
