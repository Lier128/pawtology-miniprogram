// 全站统一的「食物安检」结论词表与通用文案
// 背景：评审 P2-1 —— 各页面曾各自维护「禁止/谨慎/可吃」「不能吃/谨慎/可以吃」「安全/谨慎/禁食」等多套标签。
// 约定：任何页面的红黄绿标签、排序、免责声明都必须从这里取，新增页面也不得再自己写一套。

export const LEVEL_META = {
  red: { label: '🔴 不能吃', short: '不能吃', color: '#C42B2B', bg: '#FEF0EC' },
  yellow: { label: '🟡 要谨慎', short: '要谨慎', color: '#9A5B0C', bg: '#FFF7E8' },
  green: { label: '🟢 可以吃', short: '可以吃', color: '#177245', bg: '#EDF7F1' }
}

export const LEVEL_ORDER = { red: 0, yellow: 1, green: 2 }

// 遍历顺序固定：红 → 黄 → 绿
export const LEVEL_STEPS = ['red', 'yellow', 'green']

// 把 { red: [], yellow: [], green: [] } 摊平成 [{ ...item, level }]，按危险程度排序
export function flattenLevels (results) {
  const r = results || {}
  return LEVEL_STEPS
    .flatMap((level) => (Array.isArray(r[level]) ? r[level] : []).map((it) => ({ ...it, level })))
    .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level])
}

// 原因展开按钮的双向状态文案（评审 P1-3：提供展开与收起反馈）
export const REASON_TOGGLE_TEXT = { open: '收起', closed: '查看原因' }

// 全站统一免责声明（评审 P2-1 第五节对照表）
export const DISCLAIMER = 'AI 分析仅供参考，不能替代兽医诊断；拿不准的食物请先别喂。'
