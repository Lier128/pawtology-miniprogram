import { useCallback, useEffect, useState } from 'react'
import { View, Text, Image } from '@tarojs/components'
import Taro, { useShareAppMessage } from '@tarojs/taro'
import { getPostsByTag } from '../../lib/api'
import BrandLoading from '../../components/BrandLoading'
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

export default function Topic () {
  const router = Taro.getCurrentInstance().router
  const tag = (router && router.params && router.params.tag) || ''
  const [posts, setPosts] = useState([])
  // 缓存命中（5 分钟内）直接显示，不闪加载转圈
  const [loading, setLoading] = useState(() => {
    try { return !Taro.getStorageSync('cache.topic.' + tag) } catch (e) { return true }
  })
  const [error, setError] = useState('')

  useShareAppMessage(() => ({
    title: '#' + tag + '# 的萌友动态，看看大家都在分享什么',
    path: '/pages/topic/index?tag=' + encodeURIComponent(tag)
  }))

  const load = useCallback(async () => {
    setError('')
    try {
      const list = await getPostsByTag(tag)
      setPosts(Array.isArray(list) ? list : [])
    } catch {
      setError('加载失败，请检查网络后重试')
    } finally {
      setLoading(false)
    }
  }, [tag])

  useEffect(() => { load() }, [load])

  return (
    <View className='tp-page'>
      <View className='tp-hero'>
        <Text className='tp-hero-tag'>#{tag || '话题'}</Text>
        <Text className='tp-hero-sub'>{loading ? '…' : posts.length + ' 条动态'}</Text>
      </View>

      {loading && <BrandLoading text='正在加载话题动态…' />}
      {error && <View className='tp-tip'>{error}</View>}

      {!loading && !error && posts.length === 0 && (
        <View className='tp-empty'>
          <Text className='tp-empty-paw'>🏷️</Text>
          <Text className='tp-empty-title'>这个话题还没有动态</Text>
          <Text className='tp-empty-desc'>发一条带 #{tag}# 的动态，成为第一个分享的人</Text>
        </View>
      )}

      {posts.map((p) => (
        <View key={p.id} className='tp-card'>
          <View className='tp-card-head'>
            <View className='tp-card-avatar'>{(EMOJIS[(p.nickname || '毛孩子家长').length % EMOJIS.length])}</View>
            <View className='tp-card-meta'>
              <Text className='tp-card-name'>{p.nickname || '毛孩子家长'}</Text>
              <Text className='tp-card-time'>{timeText(p.created_at)}</Text>
            </View>
          </View>
          {p.content && <Text className='tp-card-content'>{p.content}</Text>}
          {p.image_url && <Image className='tp-card-img' src={p.image_url} mode='aspectFill' />}
        </View>
      ))}
    </View>
  )
}
