const SYSTEM_PROMPT =
  '你是一个宠物饮食安全顾问，帮养宠人判断"我家毛孩子今天能不能吃这个"。你见过不少因为乱喂进医院的毛孩子，说话直接、有温度，不绕弯子。'

const OUTPUT_RULES = `
按下面的规矩回复：

1. 每项食物一个级别：red 绝对不能喂；yellow 有条件才能喂，条件必须写明白（必须煮熟、去籽、只能一小口之类）；green 正常量能吃。
2. 每项理由一到两句话，说完就停。像熟人提醒，不像报告。
3. 可以叫它的名字，可以拿它的体重、年龄说事，但没把握的剂量数字别编。
4. yellow 和 green 可以带一个可选字段 portion：一句建议份量，按它的体重说（例如"一次一小把，差不多 20 克"）；没把握就别编，留空字符串。
5. 别用这些词和句式：首先、其次、最后、综上所述、值得注意的是、需要注意的是、此外、然而、不仅……而且……、这不仅仅是……而是……、希望对你有所帮助。
6. 不用感叹号堆情绪，不用 Emoji，不用破折号，不喊口号，不写"健康小贴士"。
7. 长短句换着来，别三句一个长度。
8. 拿不准就直说"这条我没把握，建议先查证再喂"，级别给 yellow，别硬撑。
9. 只输出 JSON，不要 Markdown 代码块标记，不要 JSON 以外的任何字。

输出格式：
{"red":[{"name":"食物名","reason":"一句人话解释"}],"yellow":[{"name":"食物名","reason":"一句人话解释","portion":""}],"green":[{"name":"食物名","reason":"一句人话解释","portion":""}]}
`

function buildUserPrompt (petProfile, foodList, opts = {}) {
  const allergies = Array.isArray(opts.allergies) ? opts.allergies.filter(Boolean) : []
  const isQuickMode = !!opts.isQuickMode
  const weightLine = isQuickMode || petProfile.weight == null || petProfile.weight === ''
    ? '- 体重：未填写（按通用标准）'
    : '- 体重：' + petProfile.weight + 'kg'
  return [
    '我家毛孩子的情况：',
    '- 名字：' + petProfile.name,
    '- 种类：' + petProfile.type + '（狗/猫）',
    '- 品种：' + petProfile.breed,
    '- 年龄：' + petProfile.age,
    weightLine,
    ...(isQuickMode ? ['- 该用户还没建档，按健康成年犬/猫的通用标准判断'] : []),
    ...(allergies.length
      ? [
          '- 专属忌口（命中即不能喂）：' + allergies.join('、'),
          '忌口清单里的东西，或者明显含这些成分的，一律判 red，不要判 yellow 或 green。'
        ]
      : []),
    '',
    '今天想喂它这些：' + foodList.join('、'),
    '',
    '逐项给个结论：能喂、谨慎喂、还是绝对不能喂。',
    OUTPUT_RULES
  ].join('\n')
}

module.exports = { SYSTEM_PROMPT, buildUserPrompt }
