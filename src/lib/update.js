import Taro from '@tarojs/taro'

// 每次发版时更新：版本号 + 本次更新说明
export const APP_VERSION = '1.2.0'
export const RELEASE_NOTES = [
  '不用建档也能查：首页直接用「通用狗狗 / 通用猫咪」查食物、拍照片，30 秒补档案即可把结果存下来',
  '新增「拍配料表」：对着包装背面的配料表拍一张，AI 帮你扫木糖醇、洋葱粉、高钠这些隐形雷区',
  '结果页直接给份量参考，还能一键把某项设成毛孩子的专属忌口，下次安检直接标红',
  '食物库没有的也能查：输入名字直接安检，不用等收录',
  '红牌新增「已经误食了？」应急指引，可一键复制就医信息卡，方便直接发给宠物医院',
  '健康提醒支持「✓ 打卡」，打完自动算下次到期，疫苗/体检还能顺手记到宠物大事',
  '本周营养报告可一键分享到萌小圈'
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
