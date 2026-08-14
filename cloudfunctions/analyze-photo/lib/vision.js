const DEFAULT_TIMEOUT_MS = 40000

function pickVisionProvider (env) {
  const p = String((env && env.VISION_PROVIDER) || 'dashscope').toLowerCase()
  return p === 'openai' ? 'openai' : 'dashscope'
}

function chatBody ({ dataUrl, prompt }) {
  return {
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url: dataUrl } },
          { type: 'text', text: prompt }
        ]
      }
    ]
  }
}

async function analyzeImage ({ dataUrl, prompt }, env) {
  const e = env || process.env
  const provider = pickVisionProvider(e)
  const timeoutMs = Number(e.VISION_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    let url
    let model
    let key
    let body
    if (provider === 'openai') {
      key = e.OPENAI_API_KEY
      if (!key) throw new Error('缺少 OPENAI_API_KEY')
      url = 'https://api.openai.com/v1/chat/completions'
      model = e.OPENAI_VISION_MODEL || 'gpt-4o-mini'
      body = Object.assign({ model: model }, chatBody({ dataUrl, prompt }), { max_tokens: 512 })
    } else {
      key = e.DASHSCOPE_API_KEY
      if (!key) throw new Error('缺少 DASHSCOPE_API_KEY')
      const base = String(e.DASHSCOPE_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1').replace(/\/?$/, '')
      url = base + '/chat/completions'
      model = e.VISION_MODEL || 'qwen3-vl-flash'
      body = Object.assign({ model: model }, chatBody({ dataUrl, prompt }), { max_tokens: 512 })
    }
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify(body),
      signal: controller.signal
    })
    if (!res.ok) {
      const detail = await res.text().catch(() => '')
      throw new Error('视觉服务 HTTP ' + res.status + ' ' + detail.slice(0, 200))
    }
    const data = await res.json()
    const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content
    if (!content) throw new Error('视觉服务返回为空')
    return String(content)
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new Error('视觉识别超时（超过 ' + Math.round(timeoutMs / 1000) + ' 秒），请换一张更清晰的照片重试')
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

module.exports = { pickVisionProvider, analyzeImage }