import { useCallback, useEffect, useRef, useState } from 'react'
import { View, Text, Button, ScrollView } from '@tarojs/components'
import Taro, { useDidShow, useShareAppMessage } from '@tarojs/taro'
import { createCircle, getHotTags, getMyCircles, getPosts, joinCircle } from '../../lib/api'
import { shareOf } from '../../lib/share'
import SkeletonList from '../../components/SkeletonList'
import BrandModal from '../../components/BrandModal'
import PostEditor from '../../components/PostEditor'
import PostCard from '../../components/PostCard'
import './index.scss'

export default function Moments () {
  const [tab, setTab] = useState('all')
  const [posts, setPosts] = useState([])
  const [circles, setCircles] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [showCreate, setShowCreate] = useState(false)
  const [showJoin, setShowJoin] = useState(false)
  const [hotTags, setHotTags] = useState([])
  const [showEditor, setShowEditor] = useState(false)
  const loadedAllRef = useRef(false)
  const loadedCirclesRef = useRef(false)

  useShareAppMessage(() => shareOf('它食日记：看看毛孩子们的今日动态', '/pages/moments/index'))

  const loadAll = useCallback(async () => {
    if (!loadedAllRef.current) {
      setLoading(true)
      setError('')
    }
    try {
      const list = await getPosts()
      setPosts(Array.isArray(list) ? list : [])
      getHotTags().then(setHotTags).catch(() => {})
    } catch {
      if (!loadedAllRef.current) setError('加载失败，请检查网络后重试')
    } finally {
      loadedAllRef.current = true
      setLoading(false)
    }
  }, [])

  const loadCircles = useCallback(async () => {
    if (!loadedCirclesRef.current) {
      setLoading(true)
      setError('')
    }
    try {
      const list = await getMyCircles()
      setCircles(Array.isArray(list) ? list : [])
    } catch {
      if (!loadedCirclesRef.current) setError('加载失败，请检查网络后重试')
    } finally {
      loadedCirclesRef.current = true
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

  // 手动/下拉刷新：强制绕过本地缓存，拉最新数据
  const onRefresh = async () => {
    if (refreshing) return
    setRefreshing(true)
    try {
      if (tab === 'all') {
        const list = await getPosts(true)
        setPosts(Array.isArray(list) ? list : [])
        getHotTags().then(setHotTags).catch(() => {})
      } else {
        const list = await getMyCircles(true)
        setCircles(Array.isArray(list) ? list : [])
      }
    } catch (e) {
      Taro.showToast({ title: '刷新失败，请检查网络后重试', icon: 'none' })
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <ScrollView
      className='mm-scroll'
      scrollY
      showScrollbar={false}
      refresherEnabled
      refresherTriggered={refreshing}
      onRefresherRefresh={onRefresh}
      refresherBackground='#F7FBFB'
    >
      <View className='mm-page'>
        <View className='mm-top'>
          <View className='mm-tabs'>
            <View className={'mm-tab' + (tab === 'all' ? ' on' : '')} onClick={() => setTab('all')}>全部动态</View>
            <View className={'mm-tab' + (tab === 'circles' ? ' on' : '')} onClick={() => setTab('circles')}>萌小圈</View>
          </View>
          <View className={'mm-refresh' + (refreshing ? ' spinning' : '')} onClick={onRefresh}>
            <Text className='mm-refresh-icon'>⟳</Text>
          </View>
        </View>

        {tab === 'all' && (
          <View>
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

            {loading && <SkeletonList rows={3} />}
            {error && <View className='mm-tip'>{error}</View>}

            {!loading && !error && posts.length === 0 && (
              <View className='mm-empty'>
                <Text className='mm-empty-paw'>🐾</Text>
                <Text className='mm-empty-title'>还没有动态</Text>
                <Text className='mm-empty-desc'>发布第一条，和大家分享毛孩子的今天吧</Text>
              </View>
            )}

            {posts.map((p) => (
              <PostCard key={p.id} post={p} goTag={goTag} onDeleted={loadAll} />
            ))}
          </View>
        )}

        {tab === 'circles' && (
          <View>
            {loading && <SkeletonList rows={2} avatar={false} />}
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
        <View className='mm-fab' onClick={() => setShowEditor(true)}>🖊️</View>
        <PostEditor
          visible={showEditor}
          onClose={() => setShowEditor(false)}
          onSuccess={loadAll}
        />
      </View>
    </ScrollView>
  )
}
