import { useCallback, useEffect, useState } from 'react'
import { View, Text, Textarea, Image, Button } from '@tarojs/components'
import Taro, { useShareAppMessage } from '@tarojs/taro'
import { createPost, getPosts } from '../../lib/api'
import { ensurePrivacyAuthorized, showPrivacyGuide } from '../../lib/privacy'
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../config/env'
import { shareOf } from '../../lib/share'
import './index.scss'

const pad = (n) => (n < 10 ? '0' + n : '' + n)

const timeText = (iso) => {
  const d = new Date(iso)
  const now = new Date()
  const diff = Math.floor((now - d) / 1000)
  if (diff < 60) return '刚刚'
  if (diff < 3600) return Math.floor(diff / 60) + ' 分钟前'
  if (diff < 86400 && d.toDateString() === now.toDateString()) return Math.floor(diff / 3600) + ' 小时前'
  const hm = pad(d.getHours()) + ':' + pad(d.getMinutes())
  if (d.toDateString() === now.toDateString()) return '今天 ' + hm
  if (d.getFullYear() === now.getFullYear()) return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm
  return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日'
}

const EMOJIS = ['🐶', '🐱', '🐰', '🦜', '🐹', '🐢']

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

export default function Moments () {
  const [content, setContent] = useState('')
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tempPath, setTempPath] = useState('')
  const [picked, setPicked] = useState(null)
  const [publishing, setPublishing] = useState(false)

  useShareAppMessage(() => shareOf('它食日记：看看毛孩子们的今日动态', '/pages/moments/index'))

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const list = await getPosts()
      setPosts(Array.isArray(list) ? list : [])
    } catch {
      setError('加载失败，请检查网络后重试')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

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
        const up = picked || (await uploadImage(tempPath))
        if (!up) {
          Taro.showToast({ title: '图片上传失败，请重试', icon: 'none' })
          return
        }
        setPicked(up)
        imageUrl = up.check
      }
      // 文本与图片安检在云函数内强制执行，通过后才入库
      await createPost(text, imageUrl)
      Taro.showToast({ title: '发布成功', icon: 'success' })
      setContent('')
      setTempPath('')
      setPicked(null)
      load()
    } catch (e) {
      Taro.showToast({ title: ((e && e.message) || '发布失败').slice(0, 40), icon: 'none' })
    } finally {
      setPublishing(false)
    }
  }

  return (
    <View className='mm-page'>
      <View className='mm-pub'>
        <View className='mm-pub-head'>
          <Text className='mm-pub-emoji'>📝</Text>
          <View className='mm-pub-head-txt'>
            <Text className='mm-pub-title'>分享毛孩子日常</Text>
            <Text className='mm-pub-sub'>发布内容前会自动进行安全检测</Text>
          </View>
        </View>
        <Textarea
          className='mm-pub-input'
          placeholder='今天毛孩子吃了什么？有什么有趣的事？'
          maxlength={500}
          value={content}
          onInput={(e) => setContent(e.detail.value)}
        />
        {tempPath && (
          <View className='mm-pub-preview'>
            <Image className='mm-pub-img' src={tempPath} mode='aspectFill' />
            <View className='mm-pub-del' onClick={() => { setTempPath(''); setPicked(null) }}>✕</View>
          </View>
        )}
        <View className='mm-pub-bar'>
          <View className='mm-pub-add' onClick={pickImage}>
            <Text className='mm-pub-add-icon'>🖼</Text>
            <Text>{tempPath ? '换一张' : '加张图'}</Text>
          </View>
          <Button className='mm-pub-btn' disabled={publishing} loading={publishing} onClick={onPublish}>
            {publishing ? '检测中…' : '发布'}
          </Button>
        </View>
      </View>

      <View className='mm-list-head'>
        <Text className='mm-section-title'>萌友动态</Text>
        <Text className='mm-list-count'>{posts.length} 条</Text>
      </View>

      {loading && <View className='mm-tip'>加载中…</View>}
      {error && <View className='mm-tip'>{error}</View>}

      {!loading && !error && posts.length === 0 && (
        <View className='mm-empty'>
          <Text className='mm-empty-paw'>🐾</Text>
          <Text className='mm-empty-title'>还没有动态</Text>
          <Text className='mm-empty-desc'>发布第一条，和大家分享毛孩子的今天吧</Text>
        </View>
      )}

      {posts.map((p) => (
        <View key={p.id} className='mm-card'>
          <View className='mm-card-head'>
            <View className='mm-card-avatar'>{(EMOJIS[(p.nickname || '毛孩子家长').length % EMOJIS.length])}</View>
            <View className='mm-card-meta'>
              <Text className='mm-card-name'>{p.nickname || '毛孩子家长'}</Text>
              <Text className='mm-card-time'>{timeText(p.created_at)}</Text>
            </View>
          </View>
          {p.content && <Text className='mm-card-content'>{p.content}</Text>}
          {p.image_url && <Image className='mm-card-img' src={p.image_url} mode='widthFix' />}
        </View>
      ))}
    </View>
  )
}
