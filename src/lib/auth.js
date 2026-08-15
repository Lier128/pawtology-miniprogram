import Taro from '@tarojs/taro'
import { FIXED_USER_ID } from './constants'

const KEY_USER = 'pawtology.user'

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
export async function ensureLogin () {
  const existing = getUser()
  if (existing && existing.user_id && existing.user_id !== FIXED_USER_ID) return existing
  try {
    if (!Taro.cloud) return null
    const res = await Taro.cloud.callFunction({ name: 'login' })
    const r = res && res.result
    if (r && r.ok && r.data && r.data.user_id) {
      setUser({ user_id: r.data.user_id, nickname: r.data.nickname || '毛孩子家长' })
      return r.data
    }
  } catch (e) {
    // 云函数未部署/网络异常时静默降级为游客模式
  }
  return null
}
