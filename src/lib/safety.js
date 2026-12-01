// 本地的「确定性安全闸门」：不依赖 AI，也不依赖后端。
// 背景：v1.2 M2/M3 —— 拍配料表 / 拍照识别出来的名字，以及用户自选的食物，
// 在展示结论前必须再过一遍本地黑名单与「专属忌口」，确保 100% 不漏报高危项。
// 约定：AI 返回的 red/yellow/green 只是初稿，前端展示前一律调用 enforceSafety()。

import { BLACKLIST } from './constants'

const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, '').toLowerCase()

export function petAllergies (pet) {
  if (!pet || !Array.isArray(pet.allergies)) return []
  return pet.allergies.map((x) => String(x == null ? '' : x).trim()).filter(Boolean)
}

// 关键词子串命中：AI 常返回「木糖醇口香糖」「巧克力碎」这类组合词，用双向包含更稳
export function matchByKeyword (name, keywords) {
  const n = norm(name)
  if (!n) return ''
  for (const k of keywords || []) {
    const kk = norm(k)
    if (!kk) continue
    if (n.includes(kk) || kk.includes(n)) return String(k)
  }
  return ''
}

// 顺序子串判断：「鸡肉」要能命中「鸡胸肉」，纯 includes 做不到（中间夹字）
function isSubsequence (q, target) {
  let i = 0
  for (const ch of target) {
    if (ch === q[i]) i++
    if (i === q.length) return true
  }
  return i === q.length
}

// 忌口匹配比黑名单更宽松：连续子串命中 → 双向包含 → 关键词按顺序出现在名字里
// 例：「鸡肉」命中「鸡胸肉」「鸡肉松」；「牛肉」不会误伤「牛油果」（肉字不在）。
export function matchAllergy (name, allergies) {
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

export function allergyReason (pet) {
  const name = (pet && pet.name) || '毛孩子'
  return '已列入「' + name + '」的专属忌口清单'
}

const BLACKLIST_REASON = '硬编码黑名单拦截：对猫狗有明确毒性，不能喂'

// results 里除 red/yellow/green 之外的字段（recognized / nutrition / suggestions / summary …）原样保留
export function enforceSafety (results, pet, options = {}) {
  const r = results || {}
  const blacklist = Array.isArray(options.blacklist) ? options.blacklist : BLACKLIST
  const allergies = petAllergies(pet)
  const levels = ['red', 'yellow', 'green']

  const out = { red: [], yellow: [], green: [] }
  const seen = new Set()

  // 先保留 AI/后端已经判红的项（保持原有 reason 与 portion）
  for (const level of levels) {
    const list = Array.isArray(r[level]) ? r[level] : []
    for (const raw of list) {
      const item = raw && typeof raw === 'object' ? raw : { name: String(raw == null ? '' : raw) }
      const name = String(item.name == null ? '' : item.name).trim()
      if (!name || seen.has(name)) continue
      seen.add(name)

      const allergyHit = matchAllergy(name, allergies)
      if (allergyHit) {
        out.red.push({ ...item, level: 'red', reason: allergyReason(pet) })
        continue
      }
      const blackHit = matchByKeyword(name, blacklist)
      if (blackHit) {
        out.red.push({ ...item, level: 'red', reason: level === 'red' && item.reason ? item.reason : BLACKLIST_REASON })
        continue
      }
      const target = level === 'red' ? 'red' : level === 'yellow' ? 'yellow' : 'green'
      out[target].push({ ...item, level: target })
    }
  }

  return { ...r, ...out }
}

// 给 UI 用：某项是否命中当前宠物的专属忌口
export function isAllergyHit (name, pet) {
  return !!matchAllergy(name, petAllergies(pet))
}
