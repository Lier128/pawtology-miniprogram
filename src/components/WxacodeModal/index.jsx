import { useEffect, useState } from 'react'
import { View, Text, Image } from '@tarojs/components'
import Taro from '@tarojs/taro'
import './index.scss'

export default function WxacodeModal ({ visible = false, onClose }) {
  const [src, setSrc] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    setSrc('')
    try {
      const res = await Taro.cloud.callFunction({ name: 'wxacode' })
      const r = res && res.result
      if (!r || !r.ok) throw new Error((r && r.error) || '生成失败，请稍后再试')
      const fs = Taro.getFileSystemManager()
      const base = (typeof wx !== 'undefined' && wx.env) ? wx.env.USER_DATA_PATH : Taro.env.USER_DATA_PATH
      const path = base + '/wxacode-share.png'
      fs.writeFileSync(path, r.data.base64, 'base64')
      setSrc(path)
    } catch (e) {
      setError((e && e.message) || '生成失败，请稍后再试')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (visible) load()
  }, [visible]) // eslint-disable-line

  if (!visible) return null

  const save = () => {
    if (!src) return
    const wxApi = typeof wx !== 'undefined' ? wx : Taro
    wxApi.saveImageToPhotosAlbum({
      filePath: src,
      success: () => Taro.showToast({ title: '已保存到相册', icon: 'success' }),
      fail: (e) => {
        const msg = (e && (e.errMsg || e.message)) || ''
        if (/auth|deny|authorize|privacy/i.test(msg)) {
          Taro.showModal({
            title: '需要相册权限',
            content: '保存小程序码需要相册写入权限，请在微信设置中允许后再试。',
            confirmText: '知道了',
            showCancel: false
          })
        } else {
          Taro.showToast({ title: '保存失败，请重试', icon: 'none' })
        }
      }
    })
  }

  return (
    <View className='wm-mask'>
      <View className='wm-card'>
        <View className='wm-title'>它食日记 · 小程序码</View>
        {loading && (
          <View className='wm-loading'>
            <View className='wm-spin' />
            <Text className='wm-loading-text'>正在生成小程序码…</Text>
          </View>
        )}
        {error && !loading && (
          <View className='wm-error'>
            <View className='wm-error-text'>{error}</View>
            <View className='wm-retry' onClick={load}>重试</View>
          </View>
        )}
        {src && !loading && (
          <View className='wm-img-wrap'>
            <Image className='wm-img' src={src} mode='aspectFit' />
            <View className='wm-tip'>微信扫一扫，直达它食日记</View>
          </View>
        )}
        <View className='wm-actions'>
          {src && <View className='wm-btn primary' onClick={save}>保存到相册</View>}
          <View className='wm-btn' onClick={onClose}>关闭</View>
        </View>
      </View>
    </View>
  )
}
