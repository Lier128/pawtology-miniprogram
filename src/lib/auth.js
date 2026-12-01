import Taro from '@tarojs/taro'
import { FIXED_USER_ID } from './constants'

const KEY_USER = 'pawtology.user'
let loginAttempted = false

export function getUser () {
  try {
    const u = Taro.getStorageSync(KEY_USER)
    return u && u.user_id ? u : null
  } catch (e) {
    return null
  }
}

export function setUser (u) {
  try { Taro.setStorageSync(KEY_USER, u) } catch (e) {}
}

export function clearUser () {
  try { Taro.removeStorageSync(KEY_USER) } catch (e) {}
}

export function isGuest () {
  const u = getUser()
  return !u || u.user_id === FIXED_USER_ID
}

export function currentUserId () {
  const u = getUser()
  return u && u.user_id ? u.user_id : FIXED_USER_ID
}

// 微信账号体系：登录成功使用独立档案；失败/未开通云开发时保持游客模式（共享档案库）
// force: 用户主动点「点此微信登录」时传 true，跳过「一次会话只尝试一次」的短路，重新调一次云函数
export async function ensureLogin ({ force = false } = {}) {
  const existing = getUser()
  if (existing && existing.user_id && existing.user_id !== FIXED_USER_ID) return existing
  // 游客模式：一次会话内只自动尝试一次登录，避免每次进页面都触发云函数
  if (!force && loginAttempted) return getUser() || null
  // 每次真正发起尝试都重新标记，force 重试后仍回到「一次会话只自动尝试一次」的原逻辑
  loginAttempted = true
  try {
    if (!Taro.cloud) return null
    const res = await Taro.cloud.callFunction({ name: 'login' })
    const r = res && res.result
    if (r && r.ok && r.data && r.data.user_id) {
      // 云端没有昵称/头像时，保留本地已保存的值，避免被默认值覆盖
      setUser({
        user_id: r.data.user_id,
        nickname: r.data.nickname || (existing && existing.nickname) || '毛孩子家长',
        avatar: r.data.avatar_url || (existing && existing.avatar) || ''
      })
      return r.data
    }
  } catch (e) {
    // 云函数未部署/网络异常时静默降级为游客模式
  }
  return null
}
