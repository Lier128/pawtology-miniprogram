const MEAL_VISION_PROMPT =
  '这是一张宠物餐食照片。请识别照片里的食物或食材，只输出一个 JSON 字符串数组（中文名），例如 ["鸡胸肉","米饭"]。' +
  '认不出的内容用 "?" 表示，不要编造。不要输出 JSON 以外的任何文字。'

const MEAL_SYSTEM_PROMPT =
  '你是宠物餐食营养顾问，帮养宠人分析"这一顿饭"合不合适。你说话直接、有温度，像熟人在提醒，不像报告。'

const MEAL_OUTPUT_RULES = `
按下面的规矩回复：

1. 对照片里识别出的每一项食物给一个级别：red 绝对不能喂；yellow 有条件才能喂，条件写明白；green 正常量能吃。
2. 理由一到两句话，说完就停；可以拿毛孩子的体重、年龄说事，但没把握的剂量数字别编。
3. nutrition：用 2-3 条说这顿饭的营养构成（蛋白质/脂肪/碳水/纤维大概怎么样、缺什么）。
4. suggestions：用 2-3 条说后续建议（怎么喂、喂多少合适、要注意观察什么、下次可以加点什么）。
5. summary：一句话总结这顿能不能吃、最大的注意点是什么。
6. yellow 和 green 可以带一个可选字段 portion：一句建议份量，按它的体重说（例如"一次给一小把，差不多 20 克"）；没把握就别编，留空字符串。
7. 识别拿不准或信息不足时，直说"这条我没把握，建议先查证再喂"，级别给 yellow，别硬撑。
8. 别用这些词和句式：首先、其次、最后、综上所述、值得注意的是、需要注意的是、此外、然而、不仅……而且……、这不仅仅是……而是……、希望对你有所帮助。
9. 不用感叹号堆情绪，不用 Emoji，不用破折号，不喊口号，不写"健康小贴士"。
10. 只输出 JSON，不要 Markdown 代码块标记，不要 JSON 以外的任何字。

输出格式：
{"red":[{"name":"食物名","reason":"一句人话解释"}],"yellow":[{"name":"食物名","reason":"一句人话解释","portion":""}],"green":[{"name":"食物名","reason":"一句人话解释","portion":""}],"nutrition":["营养构成分析"],"suggestions":["后续建议"],"summary":"一句话总结"}
`

function buildMealPrompt (petProfile, recognized) {
  const diseases = Array.isArray(petProfile.diseases)
    ? petProfile.diseases.filter((d) => d && d !== '健康没毛病')
    : []
  const weightText = petProfile.weight ? petProfile.weight + 'kg' : '未填写（按通用标准）'
  const quickMode = !!(petProfile.isQuick) || !petProfile.weight
  return [
    '我家毛孩子的情况：',
    '- 名字：' + petProfile.name,
    '- 种类：' + petProfile.type + '（狗/猫）',
    '- 品种：' + petProfile.breed,
    '- 年龄：' + petProfile.age,
    '- 体重：' + weightText,
    ...(quickMode ? ['- 该用户还没建档，按健康成年犬/猫的通用标准判断'] : []),
    ...(diseases.length ? ['- 健康情况：' + diseases.join('、'), '分析时优先考虑这些健康情况带来的风险（比如泌尿问题避免高草酸食物、糖尿病注意碳水）。'] : []),
    '',
    '这顿饭的照片里识别到这些食物：' + recognized.join('、'),
    '',
    '请给这顿饭做整体分析：哪些不能吃、哪些谨慎、营养怎么样、后面怎么喂。',
    MEAL_OUTPUT_RULES
  ].join('\n')
}

function parseRecognized (text) {
  const t = String(text == null ? '' : text)
  const start = t.indexOf('[')
  const end = t.lastIndexOf(']')
  if (start === -1 || end === -1 || end <= start) return []
  try {
    const arr = JSON.parse(t.slice(start, end + 1))
    if (!Array.isArray(arr)) return []
    return arr
      .map((x) => String(x == null ? '' : x).trim())
      .filter((x) => x && x !== '?' && x !== '？')
  } catch (e) {
    return []
  }
}

function arrOf (value) {
  return Array.isArray(value) ? value : []
}

// 只做结构兜底，保留 AI 可能返回的可选字段（portion 等）
function normalizeItems (list) {
  return arrOf(list).map((raw) => {
    if (raw && typeof raw === 'object') return { ...raw }
    return { name: String(raw == null ? '' : raw) }
  })
}

function parseMealReport (text) {
  const t = String(text == null ? '' : text)
  const start = t.indexOf('{')
  const end = t.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) throw new Error('no json found')
  const obj = JSON.parse(t.slice(start, end + 1))
  return {
    recognized: arrOf(obj.recognized),
    red: normalizeItems(obj.red),
    yellow: normalizeItems(obj.yellow),
    green: normalizeItems(obj.green),
    nutrition: arrOf(obj.nutrition).map(String),
    suggestions: arrOf(obj.suggestions).map(String),
    summary: String(obj.summary == null ? '' : obj.summary),
    disclaimer: 'AI 识别与建议仅供参考，拿不准的食物请先查证再喂。'
  }
}

module.exports = { MEAL_VISION_PROMPT, MEAL_SYSTEM_PROMPT, buildMealPrompt, parseRecognized, parseMealReport }
