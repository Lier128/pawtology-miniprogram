import Taro from '@tarojs/taro'

// 每次发版时更新：版本号 + 本次更新说明
export const APP_VERSION = '1.1.0'
export const RELEASE_NOTES = [
  '新增「萌小圈」：创建邀请制熟人圈子，圈内动态仅成员可见',
  '动态支持点赞、评论与 #话题#，发布内容自动安全检测',
  '新增「宠物大事」时间线：记录毛孩子的每个重要瞬间（支持配图）',
  '每周营养报告 + 手动记饭，自动生成毛孩子的喂养周报',
  '疫苗/驱虫/体检提醒，到期自动提示，不再错过',
  '全面提速：页面秒开、骨架屏加载、切换更流畅'
]

const KEY_SEEN = 'pawtology.release_seen'
let um = null
let updateReady = false

// 冷启动时初始化更新管理器：新版本会自动下载，下载完成后标记 ready
export function checkUpdate () {
  try {
    const wxApi = typeof wx !== 'undefined' ? wx : Taro
    if (typeof wxApi.getUpdateManager !== 'function') return
    um = wxApi.getUpdateManager()
    um.onUpdateReady(() => { updateReady = true })
    um.onUpdateFailed(() => {})
  } catch (e) {}
}

export function hasPendingUpdate () {
  return updateReady
}

export function applyUpdate () {
  try {
    if (um) um.applyUpdate()
  } catch (e) {}
}

// 每位用户每个版本只弹一次更新说明
export function shouldShowReleaseNotes () {
  try {
    return Taro.getStorageSync(KEY_SEEN) !== APP_VERSION
  } catch (e) {
    return true
  }
}

export function markReleaseSeen () {
  try {
    Taro.setStorageSync(KEY_SEEN, APP_VERSION)
  } catch (e) {}
}
