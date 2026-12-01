import Taro from '@tarojs/taro'

// 轻触反馈（评审《UI色彩动效与文案综合改造方案》三、3）
// - 红牌「不能吃」结论：medium
// - 选食物标签、萌小圈点赞等轻交互：light
// 部分机型 / 系统不支持震动，统一 try/catch + promise catch 兜底，失败静默，不影响主流程。
export function haptic (type = 'light') {
  try {
    const p = Taro.vibrateShort({ type })
    if (p && typeof p.catch === 'function') p.catch(() => {})
  } catch (e) {
    /* 忽略：当前环境不支持震动 */
  }
}

export const hapticLight = () => haptic('light')
export const hapticMedium = () => haptic('medium')
