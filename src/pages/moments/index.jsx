import { useCallback, useEffect, useRef, useState } from 'react'
import { View, Text, Button, ScrollView } from '@tarojs/components'
import Taro, { useDidShow, useShareAppMessage } from '@tarojs/taro'
import { createCircle, getMyCircles, joinCircle } from '../../lib/api'
import { shareOf } from '../../lib/share'
import SkeletonList from '../../components/SkeletonList'
import BrandModal from '../../components/BrandModal'
import './index.scss'

// 萌小圈：仅保留邀请制圈子交流，公共动态/话题已下线
export default function Moments () {
  const [circles, setCircles] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [showCreate, setShowCreate] = useState(false)
  const [showJoin, setShowJoin] = useState(false)
  const loadedRef = useRef(false)

  useShareAppMessage(() => shareOf('它食日记：和好友一起加入萌小圈，分享毛孩子日常', '/pages/moments/index'))

  const load = useCallback(async (force) => {
    if (!loadedRef.current) {
      setLoading(true)
      setError('')
    }
    try {
      const list = await getMyCircles(force)
      setCircles(Array.isArray(list) ? list : [])
    } catch {
      if (!loadedRef.current) setError('加载失败，请检查网络后重试')
    } finally {
      loadedRef.current = true
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])
  useDidShow(() => { load() })

  // 首次加载失败后重试：重置已加载标记，重新走一次加载态
  const onRetry = () => {
    setError('')
    loadedRef.current = false
    load()
  }

  const onCreateCircle = () => setShowCreate(true)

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
      load()
      Taro.navigateTo({ url: '/pages/circle/index?id=' + c.id + '&name=' + encodeURIComponent(c.name) })
    } catch (e) {
      Taro.showToast({ title: ((e && e.message) || '创建失败').slice(0, 40), icon: 'none' })
    } finally {
      setBusy(false)
    }
  }

  const onJoinCircle = () => setShowJoin(true)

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
      load()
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

  const onRefresh = async () => {
    if (refreshing) return
    setRefreshing(true)
    try {
      await load(true)
    } catch (e) {
      Taro.showToast({ title: '刷新失败，请检查网络后重试', icon: 'none' })
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <View className='mm-root'>
      <ScrollView
        className='mm-scroll'
        scrollY
        showScrollbar={false}
        refresherEnabled
        refresherTriggered={refreshing}
        onRefresherRefresh={onRefresh}
        refresherBackground='#F5F9F9'
      >
        <View className='mm-page'>
          <View className='mm-top'>
            <View className='mm-title'>
              <Text className='mm-title-main'>我的萌小圈</Text>
              <Text className='mm-title-sub'>{circles.length} 个圈子 · 圈内动态仅成员可见</Text>
            </View>
            <View className={'mm-refresh tap-scale' + (refreshing ? ' spinning' : '')} hoverClass='tap-scale-active' hoverStayTime={80} onClick={onRefresh}>
              <Text className='mm-refresh-icon'>⟳</Text>
            </View>
          </View>

          {loading && <SkeletonList rows={2} avatar={false} />}
          {error && (
            <View className='mm-tip'>
              <Text>{error}</Text>
              <Button className='mm-retry tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={onRetry}>重试</Button>
            </View>
          )}

          {!loading && !error && circles.length === 0 && (
            <View className='mm-empty'>
              <Text className='mm-empty-paw'>🐾</Text>
              <Text className='mm-empty-title'>还没有加入萌小圈</Text>
              <Text className='mm-empty-desc'>创建一个小圈，邀请熟人一起分享毛孩子日常</Text>
              <View className='mm-circle-actions'>
                <Button className='mm-btn-primary tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} disabled={busy} loading={busy} onClick={onCreateCircle}>＋ 创建圈子</Button>
                <Button className='mm-btn-ghost tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} disabled={busy} onClick={onJoinCircle}>输入邀请码加入</Button>
              </View>
            </View>
          )}

          {circles.map((c) => (
            <View key={c.id} className='mm-circle-card tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={() => goCircle(c)}>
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
              <Button className='mm-btn-ghost tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} disabled={busy} loading={busy} onClick={onCreateCircle}>＋ 再建一个</Button>
              <Button className='mm-btn-ghost tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} disabled={busy} onClick={onJoinCircle}>邀请码加入</Button>
            </View>
          )}
        </View>
      </ScrollView>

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
