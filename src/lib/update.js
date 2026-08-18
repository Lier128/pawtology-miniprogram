import Taro from '@tarojs/taro'

// 每次发版时更新：版本号 + 本次更新说明
export const APP_VERSION = '1.0.0'
export const RELEASE_NOTES = [
  '新增宠物档案快捷编辑入口，改档案不用重新建档',
  '新增分析进度提示，安检与拍照等待更安心',
  '食物库扩充：宠物主粮、宠物零食、配料表避雷指南',
  '支持转发分享给好友，附专属小程序码'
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
