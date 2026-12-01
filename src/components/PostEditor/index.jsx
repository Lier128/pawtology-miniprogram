import { useEffect, useState } from 'react'
import { View, Text, Textarea, Image, Canvas } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { createPost } from '../../lib/api'
import { ensurePrivacyAuthorized, showPrivacyGuide } from '../../lib/privacy'
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../config/env'
import './index.scss'

// 微信 imgSecCheck 同步接口要求 ≤1MB 且 ≤750x1334：发布前用离屏 Canvas 等比压缩
const MAX_IMG_W = 750
const MAX_IMG_H = 1334

const compressForCheck = (tempPath) => new Promise((resolve, reject) => {
  Taro.getImageInfo({ src: tempPath })
    .then((info) => {
      const iw = info.width || MAX_IMG_W
      const ih = info.height || MAX_IMG_H
      const scale = Math.min(MAX_IMG_W / iw, MAX_IMG_H / ih, 1)
      const w = Math.max(1, Math.round(iw * scale))
      const h = Math.max(1, Math.round(ih * scale))
      const ctx = Taro.createCanvasContext('postCompressCanvas')
      ctx.setFillStyle('#FFFFFF')
      ctx.fillRect(0, 0, w, h)
      ctx.drawImage(tempPath, 0, 0, w, h)
      ctx.draw(false, () => {
        Taro.canvasToTempFilePath({
          canvasId: 'postCompressCanvas',
          x: 0,
          y: 0,
          width: w,
          height: h,
          destWidth: w,
          destHeight: h,
          fileType: 'jpg',
          quality: 0.8
        }).then((res) => {
          if (res && res.tempFilePath) resolve(res.tempFilePath)
          else reject(new Error('压缩失败'))
        }).catch(reject)
      })
    })
    .catch(reject)
})

// 上传图片：云存储（fileID 展示 + 临时公网 URL 检测）→ 回退 Supabase storage（公网 URL）
const uploadImage = async (tempPath) => {
  if (Taro.cloud) {
    try {
      const cloudPath = 'posts/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg'
      const up = await Taro.cloud.uploadFile({ cloudPath, filePath: tempPath })
      if (up && up.fileID) {
        try {
          const tmp = await Taro.cloud.getTempFileURL({ fileList: [up.fileID] })
          const url = tmp && tmp.fileList && tmp.fileList[0] && tmp.fileList[0].tempFileURL
          if (url) return { display: up.fileID, check: url }
        } catch (e) {}
      }
    } catch (e) {}
  }
  try {
    const path = 'posts/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg'
    const up = await Taro.uploadFile({
      url: SUPABASE_URL + '/storage/v1/object/pet-images/' + path,
      filePath: tempPath,
      name: 'file',
      header: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: 'Bearer ' + SUPABASE_ANON_KEY,
        'x-upsert': 'true'
      }
    })
    if (up.statusCode >= 200 && up.statusCode < 300) {
      const url = SUPABASE_URL + '/storage/v1/object/public/pet-images/' + path
      return { display: url, check: url }
    }
  } catch (e) {}
  return null
}

export default function PostEditor ({ visible = false, circleId = '', placeholder = '', initialContent = '', onClose, onSuccess }) {
  const [content, setContent] = useState('')
  const [tempPath, setTempPath] = useState('')
  const [picked, setPicked] = useState(null)
  const [publishing, setPublishing] = useState(false)

  useEffect(() => {
    if (visible) {
      // v1.3 M7：每次打开都按 initialContent 初始化正文（用户清空后关闭重开也会重新带回）
      setContent(initialContent || '')
      setTempPath('')
      setPicked(null)
    }
  }, [visible])

  if (!visible) return null

  const pickImage = async () => {
    try {
      await ensurePrivacyAuthorized()
      const res = await Taro.chooseMedia({
        count: 1,
        mediaType: ['image'],
        sourceType: ['album', 'camera'],
        sizeType: ['compressed']
      })
      const file = res.tempFiles && res.tempFiles[0]
      if (file && file.tempFilePath) {
        setTempPath(file.tempFilePath)
        setPicked(null)
      }
    } catch (e) {
      const msg = (e && (e.errMsg || e.message)) || ''
      if (/privacy|隐私|authorize/i.test(msg)) {
        Taro.showModal({
          title: '需要先同意隐私保护指引',
          content: '发布图片需要使用相册/相机权限，请先阅读并同意《用户隐私保护指引》后再试。',
          confirmText: '去同意',
          cancelText: '查看指引',
          success: async (r) => {
            if (r.confirm) {
              try {
                await ensurePrivacyAuthorized()
                await pickImage()
              } catch (e2) {
                showPrivacyGuide()
              }
            } else {
              showPrivacyGuide()
            }
          }
        })
      } else {
        Taro.showToast({ title: msg ? msg.slice(0, 40) : '无法打开相册/相机', icon: 'none' })
      }
    }
  }

  const onPublish = async () => {
    const text = content.trim()
    if (!text && !tempPath) {
      Taro.showToast({ title: '写点什么或选张图吧', icon: 'none' })
      return
    }
    setPublishing(true)
    try {
      let imageUrl = ''
      if (tempPath) {
        let srcPath = tempPath
        if (!picked) {
          try {
            const compressed = await compressForCheck(tempPath)
            if (compressed) srcPath = compressed
          } catch (e) {}
        }
        const up = picked || (await uploadImage(srcPath))
        if (!up) {
          Taro.showToast({ title: '图片上传失败，请重试', icon: 'none' })
          return
        }
        setPicked(up)
        imageUrl = up.check
      }
      // 文本与图片安检在云函数内强制执行，通过后才入库
      await createPost(text, imageUrl, circleId || undefined)
      Taro.showToast({ title: '发布成功', icon: 'success' })
      setContent('')
      setTempPath('')
      setPicked(null)
      onClose()
      if (onSuccess) onSuccess()
    } catch (e) {
      Taro.showToast({ title: ((e && e.message) || '发布失败').slice(0, 40), icon: 'none' })
    } finally {
      setPublishing(false)
    }
  }

  return (
    <View className='pe-mask' onClick={onClose}>
      <View className='pe-sheet' onClick={(e) => e.stopPropagation()}>
        <View className='pe-head'>
          <Text className='pe-title'>{circleId ? '发到圈里' : '分享毛孩子日常'}</Text>
          <Text className='pe-sub'>发布前自动安全检测</Text>
        </View>
        <Textarea
          className='pe-input'
          placeholder={placeholder || (circleId ? '和圈友分享点什么…' : '今天毛孩子有什么新鲜事？')}
          maxlength={500}
          value={content}
          focus
          onInput={(e) => setContent(e.detail.value)}
        />
        {tempPath && (
          <View className='pe-preview'>
            <Image className='pe-img' src={tempPath} mode='aspectFill' />
            <View className='pe-del' onClick={() => { setTempPath(''); setPicked(null) }}>✕</View>
          </View>
        )}
        <View className='pe-bar'>
          <View className='pe-add tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={pickImage}>
            <Text className='pe-add-icon'>🖼</Text>
            <Text>{tempPath ? '换一张' : '加张图'}</Text>
          </View>
          <View
            className={'pe-btn tap-scale' + (publishing ? ' loading' : '')}
            hoverClass='tap-scale-active'
            hoverStayTime={80}
            onClick={onPublish}
          >
            {publishing ? '发布中…' : '发布'}
          </View>
        </View>
      </View>
      <Canvas canvasId='postCompressCanvas' className='pe-compress-canvas' />
    </View>
  )
}
