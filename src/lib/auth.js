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

// 当前与线上 H5 一致为游客模式（共享档案库，数据走云函数）。
// 微信账号体系（wx.login 静默登录）已就绪，后续启用时恢复调用 login 云函数即可。
export async function ensureLogin () {
  return null
}