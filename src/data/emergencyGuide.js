// 误食应急指引：确定性本地知识库（评审 v1.2.5 M5）
// 原则：这里只写「行前参考」级别的通用应急动作，宁可保守，也不给任何具体剂量或自行用药建议。
// 红线：严禁由 AI 生成急救内容；严禁出现「自行催吐」这类需要兽医判断的操作建议。

export const EMERGENCY_GUIDE = {
  葡萄: {
    riskLevel: 'high',
    mechanism: '可能引发急性肾损伤，而且中毒剂量个体差异极大，没有公认的安全量。',
    dos: [
      '保留吃剩的葡萄或包装，拍照记录',
      '记下大概吃了几颗、什么时间吃的、当前体重',
      '尽快联系附近的 24 小时宠物医院，说明是葡萄误食',
      '按医嘱让它安静休息，少量多次给水'
    ],
    donts: [
      '不要自行喂双氧水、盐水或肥皂水催吐',
      '不要因为暂时没有症状就等着观察',
      '不要给它吃人类的止吐药或止痛药'
    ],
    symptoms: ['24 小时内可能出现呕吐、腹泻、精神萎靡、食欲不振、尿量明显减少或无尿']
  },
  葡萄干: {
    riskLevel: 'high',
    mechanism: '脱水后毒素更集中，可引发急性肾损伤，风险可能比等量鲜葡萄更高。',
    dos: [
      '保留包装与剩余葡萄干，记录大概数量和时间',
      '尽快联系 24 小时宠物医院',
      '记录体重，方便医生评估'
    ],
    donts: ['不要自行催吐', '不要等出现症状再就医'],
    symptoms: ['呕吐、腹泻、嗜睡、食欲废绝、少尿或无尿']
  },
  巧克力: {
    riskLevel: 'high',
    mechanism: '含可可碱与咖啡因，狗代谢很慢，可引起心跳过快、震颤甚至抽搐。',
    dos: [
      '保留巧克力包装，看清可可含量与大概吃下的量',
      '记录误食时间与体重',
      '尽快联系宠物医院或宠物中毒咨询电话'
    ],
    donts: ['不要自行催吐', '不要让狗剧烈活动', '不要喂牛奶、油或盐水「稀释」'],
    symptoms: ['呕吐、腹泻、坐立不安、心跳加快、喘、肌肉震颤、抽搐']
  },
  黑巧克力: {
    riskLevel: 'high',
    mechanism: '可可含量高，同样重量下的可可碱剂量远高于牛奶巧克力。',
    dos: ['看清包装上的可可百分比并拍照', '记录吃下的克数与时间', '尽快联系宠物医院'],
    donts: ['不要自行催吐', '不要等待症状出现'],
    symptoms: ['烦躁、心跳过快、呕吐、震颤、抽搐']
  },
  可可粉: {
    riskLevel: 'high',
    mechanism: '可可碱浓度高，可引发心血管与神经系统中毒。',
    dos: ['保留包装并估算用量', '尽快联系宠物医院'],
    donts: ['不要自行催吐'],
    symptoms: ['呕吐、心跳加快、震颤、抽搐']
  },
  咖啡: {
    riskLevel: 'high',
    mechanism: '咖啡因中毒，可引起心跳过快、血压升高、震颤与体温升高。',
    dos: ['记录喝下的量（浓缩还是美式、大概几口）与时间', '尽快联系宠物医院'],
    donts: ['不要自行催吐', '不要再喂任何含咖啡因的饮料'],
    symptoms: ['坐立不安、喘、心跳快、肌肉震颤、呕吐']
  },
  浓茶: {
    riskLevel: 'high',
    mechanism: '含咖啡因与茶碱，同样可能引起心率与神经兴奋性异常。',
    dos: ['记录大概喝下的量与时间', '尽快联系宠物医院'],
    donts: ['不要自行催吐'],
    symptoms: ['兴奋、心跳快、震颤、呕吐、排尿增多']
  },
  酒精: {
    riskLevel: 'high',
    mechanism: '可迅速抑制中枢神经，并引起低血糖、代谢性酸中毒与体温下降。',
    dos: ['立刻联系宠物医院，说明酒精种类与大概量', '保持环境安静，注意保暖', '观察呼吸是否平稳'],
    donts: ['不要自行催吐（误吸风险高）', '不要用冷水冲淋', '不要再喂任何含酒精的东西'],
    symptoms: ['走路不稳、精神萎靡、呕吐、体温下降、呼吸变慢、抽搐']
  },
  木糖醇: {
    riskLevel: 'high',
    mechanism: '对狗可快速引起低血糖，随后可能造成肝损伤；少量口香糖就可能达到危险剂量。',
    dos: ['保留口香糖/食品包装，看清木糖醇含量与大概吃了几粒', '尽快联系宠物医院，说明是木糖醇误食', '留意是否出现站不稳、发呆等低血糖表现'],
    donts: ['不要自行催吐', '不要因为当下精神正常就放心'],
    symptoms: ['30 分钟到数小时内出现站不稳、虚弱、呕吐、抽搐，或后期出现精神沉郁、黄疸']
  },
  木糖醇口香糖: {
    riskLevel: 'high',
    mechanism: '口香糖里木糖醇浓度高，且常被整瓶吞下，低血糖与肝损伤风险高。',
    dos: ['数清大概吃了几粒，拍照记录包装与配料表', '立刻联系宠物医院'],
    donts: ['不要自行催吐', '不要把无症状当作安全'],
    symptoms: ['虚弱、步态不稳、呕吐、抽搐、精神沉郁']
  },
  洋葱: {
    riskLevel: 'high',
    mechanism: '会破坏红细胞，引起溶血性贫血；猫比狗更敏感，症状常延迟出现。',
    dos: ['记录吃的是生洋葱、熟洋葱还是洋葱粉，以及大概量', '尽快联系宠物医院', '记录当前精神状态与牙龈颜色'],
    donts: ['不要自行催吐', '不要继续喂含洋葱的剩菜'],
    symptoms: ['1–3 天后出现精神萎靡、牙龈发白、呼吸急促、尿液颜色变深']
  },
  大蒜: {
    riskLevel: 'high',
    mechanism: '与洋葱同属葱属，同样可致溶血性贫血，且毒性相对更强。',
    dos: ['记录大蒜形式（生蒜、蒜粉、蒜蓉）与大概量', '尽快联系宠物医院'],
    donts: ['不要自行催吐', '不要继续喂含蒜的零食或调味料'],
    symptoms: ['精神差、牙龈苍白、呼吸急、尿色深']
  },
  香葱: {
    riskLevel: 'high',
    mechanism: '葱属植物，可引起红细胞氧化损伤与溶血。',
    dos: ['记录大概吃下的量与时间', '尽快联系宠物医院'],
    donts: ['不要自行催吐', '不要继续喂含葱的饭菜'],
    symptoms: ['呕吐、精神沉郁、牙龈苍白、尿色变深']
  },
  韭菜: {
    riskLevel: 'high',
    mechanism: '葱属植物，同样存在溶血风险，且常出现在饺子、馅料里被整块吃下。',
    dos: ['记录大概吃下的量', '尽快联系宠物医院'],
    donts: ['不要自行催吐'],
    symptoms: ['呕吐、腹泻、精神萎靡、牙龈苍白']
  },
  夏威夷果: {
    riskLevel: 'watch',
    mechanism: '狗可能出现短暂的无力和震颤，多数在 24–48 小时缓解；仍需联系兽医确认。',
    dos: ['记录大概吃了几颗与时间', '联系宠物医院咨询是否需要处理', '让它在安静环境休息，提供饮水'],
    donts: ['不要自行催吐', '不要再喂任何坚果'],
    symptoms: ['后腿无力、站不稳、震颤、呕吐、精神差']
  },
  牛油果: {
    riskLevel: 'watch',
    mechanism: '果肉含 persin，主要引起胃肠道不适；果核很大，有吞咽梗阻风险。',
    dos: ['确认吞下的是果肉、果皮还是整颗果核', '联系宠物医院评估，必要时说明果核大小', '观察是否出现呕吐或干呕'],
    donts: ['不要自行催吐', '不要继续喂牛油果或相关零食'],
    symptoms: ['呕吐、腹泻、精神差；吞咽果核时可能干呕、流口水、拒食']
  },
  发酵面团: {
    riskLevel: 'high',
    mechanism: '面团会在胃里继续膨胀导致胃扩张，同时发酵产生乙醇，引起酒精中毒与低血糖。',
    dos: ['记录吃下的面团大概体积与时间', '尽快联系宠物医院，说明是发酵面团', '观察腹部是否明显胀大、是否干呕'],
    donts: ['不要自行催吐（膨胀风险）', '不要按摩或挤压肚子'],
    symptoms: ['腹部胀大、干呕不吐、精神差、走路不稳、呼吸急促']
  },
  野生蘑菇: {
    riskLevel: 'high',
    mechanism: '野生蘑菇毒素复杂，可造成肝、肾或神经损伤，外观无法判断是否安全。',
    dos: ['尽量拍下蘑菇的照片或保留残渣', '立刻联系宠物医院，说明可能误食野生蘑菇', '记录误食时间与大概数量'],
    donts: ['不要自行催吐', '不要靠「以前吃过没事」判断安全'],
    symptoms: ['呕吐、腹泻、流口水、走路不稳、抽搐，或数天后出现精神沉郁、黄疸']
  },
  default: {
    riskLevel: 'watch',
    mechanism: '这一项不在本地高危清单里，但个体差异和加工方式都可能带来风险，建议让兽医判断。',
    dos: [
      '记录误食物、大概量与误食时间',
      '保留包装或残渣，方便医生判断',
      '联系宠物医院，说明宠物品种、体重与基础病'
    ],
    donts: ['不要自行催吐', '不要自行喂药、喂牛奶或喂油', '不要因为暂时无症状就完全放心'],
    symptoms: ['观察呕吐、腹泻、精神萎靡、走路不稳、呼吸异常等变化']
  }
}

// 摄入量/时间选项（EmergencySheet 用）
export const AMOUNT_OPTIONS = ['舔了一口', '少量', '较多或不确定']
export const TIME_OPTIONS = ['30分钟内', '2小时内', '超过2小时或不确定']

const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, '').toLowerCase()

// 按名字找最贴近的应急规则：先精确匹配，再双向子串匹配，最后兜底 default
export function findEmergencyGuide (nameOrText) {
  const n = norm(nameOrText)
  if (!n) return { key: 'default', ...EMERGENCY_GUIDE.default }
  const keys = Object.keys(EMERGENCY_GUIDE).filter((k) => k !== 'default')
  const exact = keys.find((k) => norm(k) === n)
  if (exact) return { key: exact, ...EMERGENCY_GUIDE[exact] }
  const fuzzy = keys.find((k) => {
    const kk = norm(k)
    return kk && (n.includes(kk) || kk.includes(n))
  })
  if (fuzzy) return { key: fuzzy, ...EMERGENCY_GUIDE[fuzzy] }
  return { key: 'default', ...EMERGENCY_GUIDE.default }
}

// 一键复制的标准化就医信息卡（复制给宠物医院或照着打电话）
export function buildMedicalCard ({ pet, foodName, amount, time, state = '待观察' }) {
  const p = pet || {}
  const type = p.type || '未填写'
  const breed = p.breed && !p.isQuick ? '（' + p.breed + '）' : ''
  const weight = p.weight ? p.weight + 'kg' : '未填写'
  const age = p.age || '未填写'
  const diseases = (Array.isArray(p.diseases) ? p.diseases : []).filter((d) => d && d !== '健康没毛病')
  return [
    '【宠物误食求助】',
    '物种：' + type + breed,
    '体重：' + weight,
    '年龄：' + age,
    '基础病：' + (diseases.length ? diseases.join('、') : '无'),
    '误食物：' + (foodName || '未填写'),
    '预估量：' + (amount || '未填写'),
    '误食时间：' + (time || '未填写'),
    '目前状态：' + (state || '待观察')
  ].join('｜').replace('【宠物误食求助】｜', '【宠物误食求助】')
}
