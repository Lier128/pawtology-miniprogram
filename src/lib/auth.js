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

// 静默登录：云函数 login 用 OPENID 换取/创建用户，失败则保持游客模式
export async function ensureLogin () {
  if (!isGuest()) return getUser()
  if (!Taro.cloud) return null
  try {
    const res = await Taro.cloud.callFunction({ name: 'login' })
    const r = res && res.result
    if (r && r.ok && r.data && r.data.user_id) {
      setUser(r.data)
      return r.data
    }
  } catch (e) {
    // 云函数未部署或云开发未开通 → 保持游客模式
  }
  return null
}