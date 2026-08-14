const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const { analyzeImage } = require('./lib/vision')
const {
  MEAL_VISION_PROMPT,
  MEAL_SYSTEM_PROMPT,
  buildMealPrompt,
  parseRecognized,
  parseMealReport
} = require('./lib/meal')
const { filterBlacklist } = require('./lib/blacklist')

const MAX_IMAGE_BYTES = 1.5 * 1024 * 1024
const DEEPSEEK_URL = 'https://api.deepseek.com/v1/chat/completions'
const DEEPSEEK_TIMEOUT_MS = 15000
const MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-chat'

function base64Bytes (dataUrl) {
  const m = String(dataUrl).match(/^data:[^;]+;base64,(.*)$/)
  if (!m) return String(dataUrl).length
  const b64 = m[1]
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding)
}

function fallbackReport (recognized, red) {
  const redNames = new Set(red.map((r) => r.name))
  const remaining = recognized.filter((n) => !redNames.has(n))
  return {
    recognized: recognized.map((name) => ({ name })),
    red,
    yellow: remaining.map((name) => ({ name, reason: '这条我没把握，建议先人工查证再喂' })),
    green: [],
    nutrition: ['这次没能完成营养分析，换个角度或光线好一点再试一次。'],
    suggestions: ['拿不准的食物先别喂，查证清楚再给。'],
    summary: red.length > 0 ? '这顿有 ' + red.length + ' 项不能喂，先挑出来。' : '这顿暂时没看出明确风险，但还是建议先查证再喂。',
    disclaimer: 'AI 识别与建议仅供参考，拿不准的食物请先查证再喂。'
  }
}

async function callDeepSeek (petProfile, recognized) {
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
          { role: 'system', content: MEAL_SYSTEM_PROMPT },
          { role: 'user', content: buildMealPrompt(petProfile, recognized) }
        ],
        stream: false,
        temperature: 0.3
      }),
      signal: controller.signal
    })
    const data = await r.json()
    const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content
    if (!content) throw new Error('DeepSeek 返回为空')
    return parseMealReport(content)
  } finally {
    clearTimeout(timer)
  }
}

exports.main = async (event = {}) => {
  const { petProfile, fileID } = event
  if (!petProfile || !fileID) return { ok: false, error: '参数不完整' }
  try {
    const { fileContent } = await cloud.downloadFile({ fileID })
    const image = 'data:image/jpeg;base64,' + Buffer.from(fileContent).toString('base64')
    if (base64Bytes(image) > MAX_IMAGE_BYTES) {
      return { ok: false, error: '图片太大，请压缩到 1.5MB 以内' }
    }

    const visionText = await analyzeImage({ dataUrl: image, prompt: MEAL_VISION_PROMPT })
    const recognized = parseRecognized(visionText)
    if (recognized.length === 0) {
      return {
        ok: true,
        data: {
          recognized: [],
          note: '没看清盘子里的东西，换个角度或光线好一点再拍一张',
          disclaimer: 'AI 识别与建议仅供参考，拿不准的食物请先查证再喂。'
        }
      }
    }

    const { red } = filterBlacklist(petProfile, recognized)
    let report
    try {
      report = await callDeepSeek(petProfile, recognized)
    } catch (e) {
      report = fallbackReport(recognized, red)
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
        disclaimer: report.disclaimer || 'AI 识别与建议仅供参考，拿不准的食物请先查证再喂。'
      }
    }
  } catch (e) {
    return { ok: false, error: e.message || 'internal error' }
  }
}