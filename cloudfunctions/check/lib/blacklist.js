const BLACKLIST = [
  '葡萄', '葡萄干', '巧克力', '黑巧克力', '可可粉', '咖啡', '浓茶',
  '酒精', '木糖醇', '木糖醇口香糖', '洋葱', '大蒜', '香葱', '韭菜',
  '夏威夷果', '牛油果', '发酵面团', '野生蘑菇'
]

const COLLIE_KEYWORDS = ['柯利', '边牧', '澳牧', '边境牧羊犬', '澳洲牧羊犬']

const BLACKLIST_REASON = '硬编码黑名单拦截：对猫狗有明确毒性，不能喂'

const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, '').toLowerCase()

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
// 例：「鸡肉」命中「鸡胸肉」「鸡肉松」；「牛肉」不会误伤「牛油果」。
// 注意：硬黑名单 BLACKLIST 仍走精确匹配，不套用这套放宽规则。
function matchAllergy (name, allergies) {
  const n = norm(name)
  if (!n) return ''
  for (const a of allergies || []) {
    const aa = norm(a)
    if (!aa) continue
    if (n.includes(aa) || aa.includes(n)) return String(a)
    if (aa.length >= 2 && isSubsequence(aa, n)) return String(a)
  }
  return ''
}

function petAllergies (petProfile, allergies) {
  const list = []
  const push = (x) => {
    const s = String(x == null ? '' : x).trim()
    if (s && !list.includes(s)) list.push(s)
  }
  for (const a of Array.isArray(allergies) ? allergies : []) push(a)
  // 兜底：老客户端没传 allergies 时，仍尊重档案里已存的专属忌口
  if (petProfile && Array.isArray(petProfile.allergies)) {
    for (const a of petProfile.allergies) push(a)
  }
  return list
}

function allergyReason (petProfile) {
  const name = (petProfile && petProfile.name) || '毛孩子'
  return '已列入「' + name + '」的专属忌口清单'
}

function filterBlacklist (petProfile, foodList, allergies) {
  const allAllergies = petAllergies(petProfile, allergies)
  const red = []
  const rest = []
  const seen = new Set()
  for (const name of foodList) {
    const allergyHit = allAllergies.length > 0 ? matchAllergy(name, allAllergies) : ''
    const isBlack = BLACKLIST.includes(name)
    const isCollieDrug =
      COLLIE_KEYWORDS.some((k) => petProfile && petProfile.breed && String(petProfile.breed).includes(k)) &&
      ['驱虫药', '伊维菌素'].includes(name)
    if (allergyHit) {
      if (!seen.has(name)) {
        seen.add(name)
        red.push({ name, reason: allergyReason(petProfile) })
      }
    } else if (isBlack || isCollieDrug) {
      if (!seen.has(name)) {
        seen.add(name)
        red.push({ name, reason: BLACKLIST_REASON })
      }
    } else {
      rest.push(name)
    }
  }
  return { red, rest }
}

module.exports = { BLACKLIST, COLLIE_KEYWORDS, filterBlacklist }
