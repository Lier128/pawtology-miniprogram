import { useCallback, useEffect, useMemo, useState } from 'react'
import { View, Text, Textarea, Image, Button } from '@tarojs/components'
import Taro, { useShareAppMessage } from '@tarojs/taro'
import { createPost, getCirclePosts, getMyCircles, joinCircle, leaveCircle } from '../../lib/api'
import { currentUserId } from '../../lib/auth'
import { ensurePrivacyAuthorized, showPrivacyGuide } from '../../lib/privacy'
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../config/env'
import BrandLoading from '../../components/BrandLoading'
import BrandModal from '../../components/BrandModal'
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

export default function Circle () {
  const router = Taro.getCurrentInstance().router
  const circleId = (router && router.params && router.params.id) || ''
  const routeName = router && router.params && router.params.name ? decodeURIComponent(router.params.name) : ''
  const invite = (router && router.params && router.params.invite) || ''

  const [circle, setCircle] = useState({ id: circleId, name: routeName || '萌小圈', member_count: 0 })
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [content, setContent] = useState('')
  const [tempPath, setTempPath] = useState('')
  const [picked, setPicked] = useState(null)
  const [publishing, setPublishing] = useState(false)
  const [inviteCode, setInviteCode] = useState('')
  const [showInvite, setShowInvite] = useState(false)
  const [showLeave, setShowLeave] = useState(false)
  const [leaving, setLeaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const list = await getMyCircles()
      const c = (list || []).find((x) => x.id === circleId)
      if (c) {
        setCircle(c)
        setInviteCode(c.invite_code || '')
      }
      const listPosts = await getCirclePosts(circleId)
      setPosts(Array.isArray(listPosts) ? listPosts : [])
    } catch (e) {
      setError(((e && e.message) || '加载失败，请检查网络后重试').slice(0, 80))
    } finally {
      setLoading(false)
    }
  }, [circleId])

  useEffect(() => {
    const boot = async () => {
      if (invite) {
        try {
          await joinCircle(invite)
        } catch (e) {}
      }
      load()
    }
    boot()
  }, [invite, load])

  const sharePath = useMemo(() => {
    const name = circle.name || routeName || '萌小圈'
    return '/pages/circle/index?id=' + circleId + '&invite=' + (inviteCode || '') + '&name=' + encodeURIComponent(name)
  }, [circle.name, routeName, circleId, inviteCode])

  useShareAppMessage(() => ({
    title: '加入我的萌小圈「' + (circle.name || routeName || '萌小圈') + '」，一起分享毛孩子日常',
    path: sharePath
  }))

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
      // 文本与图片安检在云函数内强制执行，通过后才写入圈子
      await createPost(text, imageUrl, circleId)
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

  const onCopy = () => {
    if (!inviteCode) return
    Taro.setClipboardData({
      data: inviteCode,
      success: () => Taro.showToast({ title: '邀请码已复制', icon: 'success' })
    })
  }

  const onLeave = async () => {
    setLeaving(true)
    try {
      await leaveCircle(circleId)
      Taro.showToast({ title: '已退出', icon: 'success' })
      setTimeout(() => Taro.navigateBack(), 500)
    } catch (e) {
      Taro.showToast({ title: ((e && e.message) || '退出失败').slice(0, 40), icon: 'none' })
    } finally {
      setLeaving(false)
      setShowLeave(false)
    }
  }

  const isOwner = circle.owner_id && circle.owner_id === currentUserId()

  return (
    <View className='ci-page'>
      <View className='ci-head'>
        <View className='ci-head-avatar'>🐾</View>
        <View className='ci-head-main'>
          <Text className='ci-head-name'>{circle.name || routeName || '萌小圈'}</Text>
          <Text className='ci-head-sub'>{circle.member_count > 0 ? circle.member_count + ' 位成员' : ''} · 圈内动态仅成员可见</Text>
        </View>
        <View className='ci-head-invite' onClick={() => setShowInvite(true)}>邀请</View>
      </View>

      <View className='ci-pub'>
        <View className='ci-pub-head'>
          <Text className='ci-pub-title'>发到圈里</Text>
          <Text className='ci-pub-sub'>内容发布前自动安全检测</Text>
        </View>
        <Textarea
          className='ci-pub-input'
          placeholder={'分享给「' + (circle.name || routeName || '圈友') + '」的日常…'}
          maxlength={500}
          value={content}
          onInput={(e) => setContent(e.detail.value)}
        />
        {tempPath && (
          <View className='ci-pub-preview'>
            <Image className='ci-pub-img' src={tempPath} mode='aspectFill' />
            <View className='ci-pub-del' onClick={() => { setTempPath(''); setPicked(null) }}>✕</View>
          </View>
        )}
        <View className='ci-pub-bar'>
          <View className='ci-pub-add' onClick={pickImage}>
            <Text className='ci-pub-add-icon'>🖼</Text>
            <Text>{tempPath ? '换一张' : '加张图'}</Text>
          </View>
          <Button className='ci-pub-btn' disabled={publishing} loading={publishing} onClick={onPublish}>
            {publishing ? '检测中…' : '发布'}
          </Button>
        </View>
      </View>

      <View className='ci-list-head'>
        <Text className='ci-section-title'>圈内动态</Text>
        <Text className='ci-list-count'>{posts.length} 条</Text>
      </View>

      {loading && <BrandLoading text='正在加载圈内动态…' />}
      {error && (
        <View className='ci-tip'>
          <Text>{error}</Text>
          {!inviteCode && <Button className='ci-retry' onClick={load}>重试</Button>}
        </View>
      )}

      {!loading && !error && posts.length === 0 && (
        <View className='ci-empty'>
          <Text className='ci-empty-paw'>🏡</Text>
          <Text className='ci-empty-title'>圈里还没有动态</Text>
          <Text className='ci-empty-desc'>发第一条，和圈友们分享毛孩子的今天吧</Text>
        </View>
      )}

      {posts.map((p) => (
        <View key={p.id} className='ci-card'>
          <View className='ci-card-head'>
            <View className='ci-card-avatar'>{(EMOJIS[(p.nickname || '毛孩子家长').length % EMOJIS.length])}</View>
            <View className='ci-card-meta'>
              <Text className='ci-card-name'>{p.nickname || '毛孩子家长'}</Text>
              <Text className='ci-card-time'>{timeText(p.created_at)}</Text>
            </View>
          </View>
          {p.content && <Text className='ci-card-content'>{p.content}</Text>}
          {p.image_url && <Image className='ci-card-img' src={p.image_url} mode='widthFix' />}
        </View>
      ))}

      {!isOwner && !loading && !error && (
        <View className='ci-leave' onClick={() => setShowLeave(true)}>退出圈子</View>
      )}

      {showInvite && (
        <View className='ci-mask' onClick={() => setShowInvite(false)}>
          <View className='ci-sheet' onClick={(e) => e.stopPropagation()}>
            <Text className='ci-sheet-title'>邀请好友加入</Text>
            <Text className='ci-sheet-desc'>把邀请码告诉朋友，或直接分享小程序卡片</Text>
            <View className='ci-code'>
              <Text className='ci-code-text'>{inviteCode || '------'}</Text>
              <Button className='ci-copy-btn' onClick={onCopy}>复制</Button>
            </View>
            <Button className='ci-share-btn' openType='share'>分享给朋友</Button>
            <View className='ci-close' onClick={() => setShowInvite(false)}>关闭</View>
          </View>
        </View>
      )}
      <BrandModal
        visible={showLeave}
        icon='👋'
        title='退出圈子'
        content={'退出后将看不到「' + (circle.name || '该圈子') + '」的动态，确定退出吗？'}
        confirmText='退出'
        tone='danger'
        loading={leaving}
        onConfirm={onLeave}
        onCancel={() => setShowLeave(false)}
      />
    </View>
  )
}
