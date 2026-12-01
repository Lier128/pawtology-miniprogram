// v1.2 M2：拍配料表模式
// 流程：vision 逐行 OCR 配料名 → DeepSeek 按配料表给红黄绿 + 产品推测 + 添加剂提醒
const INGREDIENTS_VISION_PROMPT =
  '这是一张食品包装背面的配料表照片。请逐行 OCR 出配料表里的配料名称，只输出一个 JSON 字符串数组（中文名），例如 ["小麦粉","白砂糖","鸡胸肉"]。' +
  '不要输出生产日期、厂家地址、营养成分表这些配料表以外的内容；认不出的用 "?" 表示，不要编造。不要输出 JSON 以外的任何文字。'

const INGREDIENTS_SYSTEM_PROMPT =
  '你是宠物食品配料表分析顾问，帮养宠人看"这包东西的配料表里有没有雷"。你见过不少被零食、火腿肠、面包坑到的毛孩子，说话直接、有温度，像熟人在提醒，不像报告。'

const INGREDIENTS_OUTPUT_RULES = `
按下面的规矩回复：

1. 对配料表里识别到的每一种配料给一个级别：red 绝对不能喂；yellow 有条件才能喂，条件写明白；green 正常量能吃。
2. reason 一到两句话，说完就停；可以拿毛孩子的体重、年龄、健康情况说事，但没把握的剂量数字别编。
3. product_guess：根据包装上的文字，用一句话推测这是什么产品，例如"鸡肉风味肉松面包（推测）"；信息不够就留空字符串，别硬猜。
4. additive_alerts：只列配料表里确实出现、且对宠物有明确风险倾向的添加剂或成分（比如高钠、人工甜味剂、防腐剂、着色剂、增味剂），每条一句话，最多 3 条；没把握就给空数组 []。
5. yellow 和 green 可以带一个可选字段 portion：一句建议份量，按它的体重说（例如"一次一小块，差不多 10 克"）；没把握就别编，留空字符串。
6. 拿不准的配料直说"这条我没把握，建议先查证再喂"，级别给 yellow，别硬撑。
7. 别用这些词和句式：首先、其次、最后、综上所述、值得注意的是、需要注意的是、此外、然而、不仅……而且……、这不仅仅是……而是……、希望对你有所帮助。
8. 不用感叹号堆情绪，不用 Emoji，不用破折号，不喊口号，不写"健康小贴士"。
9. 只输出 JSON，不要 Markdown 代码块标记，不要 JSON 以外的任何字。

输出格式：
{"product_guess":"鸡肉风味肉松面包（推测）","red":[{"name":"配料名","reason":"一句人话解释"}],"yellow":[{"name":"配料名","reason":"一句人话解释","portion":""}],"green":[{"name":"配料名","reason":"一句人话解释","portion":""}],"additive_alerts":["含人工甜味剂风险"],"summary":"一句话总结"}
`

function buildIngredientsPrompt (petProfile, recognized, opts = {}) {
  const allergies = Array.isArray(opts.allergies) ? opts.allergies.filter(Boolean) : []
  const weightText = petProfile.weight ? petProfile.weight + 'kg' : '未填写（按通用标准）'
  const quickMode = !!(petProfile.isQuick) || !petProfile.weight
  const diseases = Array.isArray(petProfile.diseases)
    ? petProfile.diseases.filter((d) => d && d !== '健康没毛病')
    : []
  return [
    '我家毛孩子的情况：',
    '- 名字：' + petProfile.name,
    '- 种类：' + petProfile.type + '（狗/猫）',
    '- 品种：' + petProfile.breed,
    '- 年龄：' + petProfile.age,
    '- 体重：' + weightText,
    ...(quickMode ? ['- 该用户还没建档，按健康成年犬/猫的通用标准判断'] : []),
    ...(diseases.length ? ['- 健康情况：' + diseases.join('、'), '分析时优先考虑这些健康情况带来的风险（比如泌尿问题避免高草酸食物、糖尿病注意碳水）。'] : []),
    ...(allergies.length
      ? [
          '- 专属忌口（命中即不能喂）：' + allergies.join('、'),
          '配料表里含这些成分的，或者名字明显沾边的，一律判 red，不要判 yellow 或 green。'
        ]
      : []),
    '',
    '这张照片是食品包装背面的配料表，OCR 识别到的配料有：' + recognized.join('、'),
    '',
    '请像看配料表那样分析：这些配料里哪些它不能吃、哪些要谨慎、有没有添加剂风险，顺便猜一下这是什么产品。',
    INGREDIENTS_OUTPUT_RULES
  ].join('\n')
}

// 只做结构兜底，保留 AI 可能返回的可选字段（portion 等）
function normalizeItems (list) {
  if (!Array.isArray(list)) return []
  return list.map((raw) => {
    if (raw && typeof raw === 'object') return { ...raw }
    return { name: String(raw == null ? '' : raw) }
  })
}

function parseIngredientsReport (text) {
  const t = String(text == null ? '' : text)
  const start = t.indexOf('{')
  const end = t.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) throw new Error('no json found')
  const obj = JSON.parse(t.slice(start, end + 1))
  return {
    product_guess: String(obj.product_guess == null ? '' : obj.product_guess).trim(),
    red: normalizeItems(obj.red),
    yellow: normalizeItems(obj.yellow),
    green: normalizeItems(obj.green),
    additive_alerts: Array.isArray(obj.additive_alerts)
      ? obj.additive_alerts.map((x) => String(x == null ? '' : x).trim()).filter(Boolean).slice(0, 3)
      : [],
    summary: String(obj.summary == null ? '' : obj.summary),
    disclaimer: 'AI 识别与建议仅供参考，拿不准的食物请先查证再喂。'
  }
}

module.exports = {
  INGREDIENTS_VISION_PROMPT,
  INGREDIENTS_SYSTEM_PROMPT,
  buildIngredientsPrompt,
  parseIngredientsReport
}
