const BLACKLIST = [
  '葡萄', '葡萄干', '巧克力', '黑巧克力', '可可粉', '咖啡', '浓茶',
  '酒精', '木糖醇', '木糖醇口香糖', '洋葱', '大蒜', '香葱', '韭菜',
  '夏威夷果', '牛油果', '发酵面团', '野生蘑菇'
]

const COLLIE_KEYWORDS = ['柯利', '边牧', '澳牧', '边境牧羊犬', '澳洲牧羊犬']

function filterBlacklist (petProfile, foodList) {
  const red = []
  const rest = []
  const seen = new Set()
  for (const name of foodList) {
    const isBlack = BLACKLIST.includes(name)
    const isCollieDrug =
      COLLIE_KEYWORDS.some((k) => petProfile && petProfile.breed && String(petProfile.breed).includes(k)) &&
      ['驱虫药', '伊维菌素'].includes(name)
    if (isBlack || isCollieDrug) {
      if (!seen.has(name)) {
        seen.add(name)
        red.push({ name, reason: '硬编码黑名单拦截：对猫狗有明确毒性，不能喂' })
      }
    } else {
      rest.push(name)
    }
  }
  return { red, rest }
}

module.exports = { BLACKLIST, COLLIE_KEYWORDS, filterBlacklist }