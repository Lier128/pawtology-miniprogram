const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

// 云函数出口偶发 IPv6 不可达：优先 IPv4，避免 fetch failed
try { require('dns').setDefaultResultOrder('ipv4first') } catch (e) {}

const { analyzeImage } = require('./lib/vision')
const {
  MEAL_VISION_PROMPT,
  MEAL_SYSTEM_PROMPT,
  buildMealPrompt,
  parseRecognized,
  parseMealReport
} = require('./lib/meal')
const {
  INGREDIENTS_VISION_PROMPT,
  INGREDIENTS_SYSTEM_PROMPT,
  buildIngredientsPrompt,
  parseIngredientsReport
} = require('./lib/ingredients')
const { filterBlacklist } = require('./lib/blacklist')

const MAX_IMAGE_BYTES = 1.5 * 1024 * 1024
const DEEPSEEK_URL = 'https://api.deepseek.com/v1/chat/completions'
const DEEPSEEK_TIMEOUT_MS = 15000
const MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-chat'
const DISCLAIMER = 'AI 识别与建议仅供参考，拿不准的食物请先查证再喂。'

function base64Bytes (dataUrl) {
  const m = String(dataUrl).match(/^data:[^;]+;base64,(.*)$/)
  if (!m) return String(dataUrl).length
  const b64 = m[1]
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding)
}

const normName = (s) => String(s == null ? '' : s).replace(/\s+/g, '').toLowerCase()

// 顺序子串判断：「鸡肉」要能命中「鸡胸肉」，纯 includes 做不到（中间夹字）
function isSubsequence (q, target) {
  let i = 0
  for (const ch of target) {
    if (ch === q[i]) i++
    if (i === q.length) return true
  }
  return i === q.length
}

// 忌口匹配与前端 src/lib/safety.js 的 matchAllergy 保持一致：
// 连续子串命中 → 双向包含 → 关键词按顺序出现在名字里（长度 >= 2）
function matchAllergy (name, allergies) {
  const n = normName(name)
  if (!n) return ''
  for (const a of allergies || []) {
    const aa = normName(a)
    if (!aa) continue
    if (n.includes(aa) || aa.includes(n)) return String(a)
    if (aa.length >= 2 && isSubsequence(aa, n)) return String(a)
  }
  return ''
}

// 专属忌口兜底：lib/blacklist.js 只认硬黑名单，这里补忌口命中（命中一律 red）
function filterAllergies (petProfile, names, allergies) {
  const list = []
  const push = (x) => {
    const s = String(x == null ? '' : x).trim()
    if (s && !list.includes(s)) list.push(s)
  }
  for (const a of Array.isArray(allergies) ? allergies : []) push(a)
  if (petProfile && Array.isArray(petProfile.allergies)) {
    for (const a of petProfile.allergies) push(a)
  }
  if (list.length === 0) return []
  const red = []
  for (const name of names) {
    const n = normName(name)
    if (!n) continue
    if (matchAllergy(name, list)) {
      red.push({ name, reason: '已列入「' + ((petProfile && petProfile.name) || '毛孩子') + '」的专属忌口清单' })
    }
  }
  return red
}

// 本地确定性兜底：忌口优先于硬黑名单，合并后按名字去重
function localRedList (petProfile, recognized, allergies) {
  const allergyRed = filterAllergies(petProfile, recognized, allergies)
  const allergyNames = new Set(allergyRed.map((x) => x.name))
  const { red: blackRed } = filterBlacklist(petProfile, recognized)
  return [...allergyRed, ...blackRed.filter((x) => !allergyNames.has(x.name))]
}

function fallbackMealReport (recognized, red) {
  const redNames = new Set(red.map((r) => r.name))
  const remaining = recognized.filter((n) => !redNames.has(n))
  return {
    recognized: recognized.map((name) => ({ name })),
    red,
    yellow: remaining.map((name) => ({ name, reason: '这条我没把握，建议先人工查证再喂', portion: '' })),
    green: [],
    nutrition: ['这次没能完成营养分析，换个角度或光线好一点再试一次。'],
    suggestions: ['拿不准的食物先别喂，查证清楚再给。'],
    summary: red.length > 0 ? '这顿有 ' + red.length + ' 项不能喂，先挑出来。' : '这顿暂时没看出明确风险，但还是建议先查证再喂。',
    disclaimer: DISCLAIMER
  }
}

function fallbackIngredientsReport (recognized, red) {
  const redNames = new Set(red.map((r) => r.name))
  const remaining = recognized.filter((n) => !redNames.has(n))
  return {
    product_guess: '',
    red,
    yellow: remaining.map((name) => ({ name, reason: '这条我没把握，建议先人工查证再喂', portion: '' })),
    green: [],
    additive_alerts: [],
    summary: red.length > 0 ? '配料里有 ' + red.length + ' 项不能喂，先别给。' : '这份配料表暂时没看出明确风险，但还是建议先查证再喂。',
    disclaimer: DISCLAIMER
  }
}

async function callDeepSeek (systemPrompt, userPrompt) {
  if (!process.env.DEEPSEEK_API_KEY) throw new Error('DEEPSEEK_API_KEY 未配置')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), DEEPSEEK_TIMEOUT_MS)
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
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        stream: false,
        temperature: 0.3
      }),
      signal: controller.signal
    })
    const data = await r.json()
    const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content
    if (!content) throw new Error('DeepSeek 返回为空')
    return content
  } finally {
    clearTimeout(timer)
  }
}

exports.main = async (event = {}) => {
  const { petProfile, fileID, allergies = [] } = event
  const mode = event.mode === 'ingredients' ? 'ingredients' : 'meal'
  const allergyList = Array.isArray(allergies) ? allergies.filter(Boolean) : []
  if (!petProfile || !fileID) return { ok: false, error: '参数不完整' }
  try {
    const { fileContent } = await cloud.downloadFile({ fileID })
    const image = 'data:image/jpeg;base64,' + Buffer.from(fileContent).toString('base64')
    if (base64Bytes(image) > MAX_IMAGE_BYTES) {
      return { ok: false, error: '图片太大，请压缩到 1.5MB 以内' }
    }

    const visionPrompt = mode === 'ingredients' ? INGREDIENTS_VISION_PROMPT : MEAL_VISION_PROMPT
    const visionText = await analyzeImage({ dataUrl: image, prompt: visionPrompt })
    const recognized = parseRecognized(visionText)
    if (recognized.length === 0) {
      if (mode === 'ingredients') {
        return {
          ok: true,
          data: {
            recognized: [],
            note: '没看清配料表，换个角度或光线好一点再拍一张',
            product_guess: '',
            additive_alerts: [],
            disclaimer: DISCLAIMER
          }
        }
      }
      return {
        ok: true,
        data: {
          recognized: [],
          note: '没看清盘子里的东西，换个角度或光线好一点再拍一张',
          disclaimer: DISCLAIMER
        }
      }
    }

    const red = localRedList(petProfile, recognized, allergyList)

    let report
    if (mode === 'ingredients') {
      try {
        const content = await callDeepSeek(
          INGREDIENTS_SYSTEM_PROMPT,
          buildIngredientsPrompt(petProfile, recognized, { allergies: allergyList })
        )
        report = parseIngredientsReport(content)
      } catch (e) {
        report = fallbackIngredientsReport(recognized, red)
      }
    } else {
      try {
        const content = await callDeepSeek(MEAL_SYSTEM_PROMPT, buildMealPrompt(petProfile, recognized))
        report = parseMealReport(content)
      } catch (e) {
        report = fallbackMealReport(recognized, red)
      }
    }

    const redNames = new Set(red.map((r) => r.name))
    const mergedRed = [...red]
    for (const r of report.red || []) {
      if (!redNames.has(r.name)) {
        redNames.add(r.name)
        mergedRed.push(r)
      }
    }
    const yellow = (report.yellow || []).filter((x) => !redNames.has(x.name))
    const green = (report.green || []).filter((x) => !redNames.has(x.name))

    if (mode === 'ingredients') {
      return {
        ok: true,
        data: {
          recognized: report.recognized && report.recognized.length ? report.recognized : recognized.map((name) => ({ name })),
          red: mergedRed,
          yellow,
          green,
          product_guess: report.product_guess || '',
          additive_alerts: Array.isArray(report.additive_alerts) ? report.additive_alerts : [],
          summary: report.summary || '',
          disclaimer: report.disclaimer || DISCLAIMER
        }
      }
    }

    // meal 模式返回结构保持完全向后兼容（recognized/red/yellow/green/nutrition/suggestions/summary/disclaimer）
    return {
      ok: true,
      data: {
        recognized: report.recognized && report.recognized.length ? report.recognized : recognized.map((name) => ({ name })),
        red: mergedRed,
        yellow,
        green,
        nutrition: report.nutrition || [],
        suggestions: report.suggestions || [],
        summary: report.summary || '',
        disclaimer: report.disclaimer || DISCLAIMER
      }
    }
  } catch (e) {
    return { ok: false, error: e.message || 'internal error' }
  }
}
