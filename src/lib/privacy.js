import Taro from '@tarojs/taro'

// 微信隐私授权：已同意则直接通过；未同意则拉起微信官方授权弹窗
export const ensurePrivacyAuthorized = () => new Promise((resolve, reject) => {
  const wxApi = typeof wx !== 'undefined' ? wx : Taro
  if (typeof wxApi.requirePrivacyAuthorize !== 'function') {
    resolve()
    return
  }
  wxApi.requirePrivacyAuthorize({ success: resolve, fail: reject })
})

// 打开微信官方的《用户隐私保护指引》页面
export const showPrivacyGuide = () => {
  const wxApi = typeof wx !== 'undefined' ? wx : Taro
  if (typeof wxApi.openPrivacyContract === 'function') wxApi.openPrivacyContract({})
}
