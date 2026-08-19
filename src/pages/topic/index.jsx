import { useCallback, useEffect, useState } from 'react'
import { View, Text } from '@tarojs/components'
import Taro, { useShareAppMessage } from '@tarojs/taro'
import { getPostsByTag } from '../../lib/api'
import SkeletonList from '../../components/SkeletonList'
import PostCard from '../../components/PostCard'
import { shareOf } from '../../lib/share'
import './index.scss'

export default function Topic () {
  const router = Taro.getCurrentInstance().router
  const tag = (router && router.params && router.params.tag) || ''
  const [posts, setPosts] = useState([])
  // 缓存命中（5 分钟内）直接显示，不闪加载转圈
  const [loading, setLoading] = useState(() => {
    try { return !Taro.getStorageSync('cache.topic.' + tag) } catch (e) { return true }
  })
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)

  useShareAppMessage(() => ({
    title: '#' + tag + '# 的萌友动态，看看大家都在分享什么',
    path: '/pages/topic/index?tag=' + encodeURIComponent(tag)
  }))

  const load = useCallback(async (force) => {
    setError('')
    try {
      const list = await getPostsByTag(tag, force)
      setPosts(Array.isArray(list) ? list : [])
    } catch {
      setError('加载失败，请检查网络后重试')
    } finally {
      setLoading(false)
    }
  }, [tag])

  useEffect(() => { load() }, [load])

  const onRefresh = async () => {
    if (refreshing) return
    setRefreshing(true)
    try {
      await load(true)
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <View className='tp-page'>
      <View className='tp-hero'>
        <Text className='tp-hero-tag'>#{tag || '话题'}</Text>
        <View className='tp-hero-right'>
          <Text className='tp-hero-sub'>{loading ? '…' : posts.length + ' 条动态'}</Text>
          <View className={'tp-refresh' + (refreshing ? ' spinning' : '')} onClick={onRefresh}>
            <Text className='tp-refresh-icon'>⟳</Text>
          </View>
        </View>
      </View>

      {loading && <SkeletonList rows={3} />}
      {error && <View className='tp-tip'>{error}</View>}

      {!loading && !error && posts.length === 0 && (
        <View className='tp-empty'>
          <Text className='tp-empty-paw'>🏷️</Text>
          <Text className='tp-empty-title'>这个话题还没有动态</Text>
          <Text className='tp-empty-desc'>发一条带 #{tag}# 的动态，成为第一个分享的人</Text>
        </View>
      )}

      {posts.map((p) => (
        <PostCard key={p.id} post={p} onDeleted={load} />
      ))}
    </View>
  )
}
