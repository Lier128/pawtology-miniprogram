import { useCallback, useEffect, useState } from 'react'
import { View, Text, Textarea, Image, Button, ScrollView } from '@tarojs/components'
import Taro, { useDidShow, useShareAppMessage } from '@tarojs/taro'
import { createCircle, createPost, getHotTags, getMyCircles, getPosts, joinCircle } from '../../lib/api'
import { ensurePrivacyAuthorized, showPrivacyGuide } from '../../lib/privacy'
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../config/env'
import { shareOf } from '../../lib/share'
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

// 渲染正文中的 #话题#：高亮并支持点击跳转
const renderContent = (content, goTag) => {
  const parts = String(content || '').split(/(#[^#\s]{1,20}#)/g)
  return parts.map((part, i) => {
    if (/^#[^#\s]{1,20}#$/.test(part)) {
      const tag = part.slice(1, -1)
      return (
        <Text key={i} className='mm-hash' onClick={(e) => { e.stopPropagation(); goTag(tag) }}>{part}</Text>
      )
    }
    return <Text key={i}>{part}</Text>
  })
}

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
  const [tab, setTab] = useState('all')
  const [content, setContent] = useState('')
  const [posts, setPosts] = useState([])
  const [circles, setCircles] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tempPath, setTempPath] = useState('')
  const [picked, setPicked] = useState(null)
  const [publishing, setPublishing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [showCreate, setShowCreate] = useState(false)
  const [showJoin, setShowJoin] = useState(false)
  const [hotTags, setHotTags] = useState([])

  useShareAppMessage(() => shareOf('它食日记：看看毛孩子们的今日动态', '/pages/moments/index'))

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const list = await getPosts()
      setPosts(Array.isArray(list) ? list : [])
      getHotTags().then(setHotTags).catch(() => {})
    } catch {
      setError('加载失败，请检查网络后重试')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadCircles = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const list = await getMyCircles()
      setCircles(Array.isArray(list) ? list : [])
    } catch {
      setError('加载失败，请检查网络后重试')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (tab === 'all') loadAll()
    else loadCircles()
  }, [tab, loadAll, loadCircles])

  // 从圈子详情页返回时刷新列表
  useDidShow(() => {
    if (tab === 'all') loadAll()
    else loadCircles()
  })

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
      loadAll()
    } catch (e) {
      Taro.showToast({ title: ((e && e.message) || '发布失败').slice(0, 40), icon: 'none' })
    } finally {
      setPublishing(false)
    }
  }

  const onCreateCircle = async () => {
    setShowCreate(true)
  }

  const doCreate = async (name) => {
    const n = (name || '').trim()
    if (!n) {
      Taro.showToast({ title: '名字不能为空', icon: 'none' })
      return
    }
    setBusy(true)
    try {
      const c = await createCircle(n)
      Taro.showToast({ title: '创建成功', icon: 'success' })
      setShowCreate(false)
      loadCircles()
      Taro.navigateTo({ url: '/pages/circle/index?id=' + c.id + '&name=' + encodeURIComponent(c.name) })
    } catch (e) {
      Taro.showToast({ title: ((e && e.message) || '创建失败').slice(0, 40), icon: 'none' })
    } finally {
      setBusy(false)
    }
  }

  const onJoinCircle = async () => {
    setShowJoin(true)
  }

  const doJoin = async (code) => {
    const c0 = (code || '').trim().toUpperCase()
    if (!c0) {
      Taro.showToast({ title: '请输入邀请码', icon: 'none' })
      return
    }
    setBusy(true)
    try {
      const c = await joinCircle(c0)
      Taro.showToast({ title: c.already ? '已经在圈子里啦' : '加入成功', icon: 'success' })
      setShowJoin(false)
      loadCircles()
      Taro.navigateTo({ url: '/pages/circle/index?id=' + c.id + '&name=' + encodeURIComponent(c.name) })
    } catch (e) {
      Taro.showToast({ title: ((e && e.message) || '加入失败').slice(0, 40), icon: 'none' })
    } finally {
      setBusy(false)
    }
  }

  const goCircle = (c) => {
    Taro.navigateTo({ url: '/pages/circle/index?id=' + c.id + '&name=' + encodeURIComponent(c.name) })
  }

  const goTag = (tag) => {
    Taro.navigateTo({ url: '/pages/topic/index?tag=' + encodeURIComponent(tag) })
  }

  return (
    <View className='mm-page'>
      <View className='mm-tabs'>
        <View className={'mm-tab' + (tab === 'all' ? ' on' : '')} onClick={() => setTab('all')}>全部动态</View>
        <View className={'mm-tab' + (tab === 'circles' ? ' on' : '')} onClick={() => setTab('circles')}>萌小圈</View>
      </View>

      {tab === 'all' && (
        <View>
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

          {hotTags.length > 0 && (
            <ScrollView scrollX className='mm-hot' showScrollbar={false}>
              {hotTags.map((t) => (
                <Text key={t.tag} className='mm-hot-chip' onClick={() => goTag(t.tag)}>
                  #{t.tag} {t.count}
                </Text>
              ))}
            </ScrollView>
          )}

          {loading && <BrandLoading text='正在加载萌友动态…' />}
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
              {p.content && <Text className='mm-card-content'>{renderContent(p.content, goTag)}</Text>}
              {p.image_url && <Image className='mm-card-img' src={p.image_url} mode='widthFix' />}
            </View>
          ))}
        </View>
      )}

      {tab === 'circles' && (
        <View>
          {loading && <BrandLoading text='正在加载我的圈子…' />}
          {error && <View className='mm-tip'>{error}</View>}

          {!loading && !error && circles.length === 0 && (
            <View className='mm-empty'>
              <Text className='mm-empty-paw'>🐾</Text>
              <Text className='mm-empty-title'>还没有加入萌小圈</Text>
              <Text className='mm-empty-desc'>创建一个小圈，邀请熟人一起分享毛孩子日常</Text>
              <View className='mm-circle-actions'>
                <Button className='mm-btn-primary' disabled={busy} loading={busy} onClick={onCreateCircle}>＋ 创建圈子</Button>
                <Button className='mm-btn-ghost' disabled={busy} onClick={onJoinCircle}>输入邀请码加入</Button>
              </View>
            </View>
          )}

          {circles.map((c) => (
            <View key={c.id} className='mm-circle-card' onClick={() => goCircle(c)}>
              <View className='mm-circle-avatar'>🐾</View>
              <View className='mm-circle-main'>
                <Text className='mm-circle-name'>{c.name}</Text>
                <Text className='mm-circle-sub'>{c.member_count} 位成员 · 圈内动态只有成员可见</Text>
              </View>
              <Text className='mm-circle-arrow'>›</Text>
            </View>
          ))}

          {!loading && !error && circles.length > 0 && (
            <View className='mm-circle-actions-row'>
              <Button className='mm-btn-ghost' disabled={busy} loading={busy} onClick={onCreateCircle}>＋ 再建一个</Button>
              <Button className='mm-btn-ghost' disabled={busy} onClick={onJoinCircle}>邀请码加入</Button>
            </View>
          )}
        </View>
      )}

      <BrandModal
        visible={showCreate}
        icon='🏡'
        title='创建萌小圈'
        content='创建后你会得到 6 位邀请码，朋友输入即可加入'
        editable
        placeholderText='给圈子起个名字（20字以内）'
        maxlength={20}
        confirmText='创建'
        loading={busy}
        onConfirm={doCreate}
        onCancel={() => setShowCreate(false)}
      />
      <BrandModal
        visible={showJoin}
        icon='🔑'
        title='加入萌小圈'
        content='输入圈主分享给你的 6 位邀请码'
        editable
        placeholderText='例如：A7K2P9'
        maxlength={6}
        confirmText='加入'
        loading={busy}
        onConfirm={doJoin}
        onCancel={() => setShowJoin(false)}
      />
    </View>
  )
}
