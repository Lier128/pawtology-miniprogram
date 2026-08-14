import Taro from '@tarojs/taro'
import { API_BASE } from '../config/env'

async function cloudCall (name, data) {
  const res = await Taro.cloud.callFunction({ name, data })
  const r = res && res.result
  if (!r || r.ok === false) {
    throw new Error((r && r.error) || '云函数调用失败')
  }
  return r.data
}

async function httpPost (path, body) {
  const res = await Taro.request({
    url: API_BASE + path,
    method: 'POST',
    data: body,
    header: { 'Content-Type': 'application/json' },
    timeout: 70000
  })
  if (res.statusCode >= 200 && res.statusCode < 300) return res.data
  const msg = (res.data && (res.data.error || res.data.message)) || ('请求失败(' + res.statusCode + ')')
  throw new Error(msg)
}

// 选食物安检：优先云函数，未开通云开发时退回 HTTP（需配置 API_BASE）
export async function checkMeal (petProfile, foodList) {
  if (Taro.cloud) {
    try {
      return await cloudCall('check', { petProfile, foodList })
    } catch (e) {
      if (!API_BASE) throw e
    }
  }
  if (API_BASE) return httpPost('/api/check', { petProfile, foodList })
  throw new Error('后端未配置')
}

// 拍照分析：小程序传临时文件路径（走云存储+云函数），H5 传 dataUrl（走 HTTP）
export async function analyzePhoto (petProfile, image) {
  if (Taro.cloud) {
    try {
      const cloudPath = 'photos/' + Date.now() + '-' + Math.random().toString(36).slice(2, 10) + '.jpg'
      const upload = await Taro.cloud.uploadFile({ cloudPath, filePath: image })
      const data = await cloudCall('analyze-photo', { petProfile, fileID: upload.fileID })
      try { await Taro.cloud.deleteFile({ fileList: [upload.fileID] }) } catch (e) {}
      return data
    } catch (e) {
      if (!API_BASE) throw e
    }
  }
  if (API_BASE) return httpPost('/api/analyze-photo', { petProfile, image })
  throw new Error('后端未配置')
}