import Taro from '@tarojs/taro'
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config/env'

const BASE = SUPABASE_URL

function commonHeader (extra = {}) {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: 'Bearer ' + SUPABASE_ANON_KEY,
    'Content-Type': 'application/json',
    ...extra
  }
}

// 支持两种调用方式：request('/rest/v1/pets?...') 与 request({ url, method, data, header })
export function request (options = {}) {
  const opts = typeof options === 'string' ? { url: options } : (options || {})
  const { url, method = 'GET', data, header = {} } = opts
  return new Promise((resolve, reject) => {
    Taro.request({
      url: /^https?:\/\//.test(url) ? url : BASE + url,
      method,
      data,
      header: commonHeader(header),
      success (res) {
        const { statusCode, data: body } = res
        if (statusCode >= 200 && statusCode < 300) {
          resolve(body)
        } else {
          const msg = (body && (body.message || body.error_description || body.msg)) || ('请求失败(' + statusCode + ')')
          reject(new Error(msg))
        }
      },
      fail (err) {
        reject(new Error((err && err.errMsg) || '网络异常，请稍后再试'))
      }
    })
  })
}
