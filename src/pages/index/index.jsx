import { useEffect, useRef, useState } from 'react'
import { View, Text, Image } from '@tarojs/components'
import Taro, { useShareAppMessage } from '@tarojs/taro'
import homeLogo from '../../assets/home-logo.png'
import { shareOf } from '../../lib/share'
import { getFoods, getHistory, getPets } from '../../lib/api'
import { ensureLogin } from '../../lib/auth'
import './index.scss'

// 开屏最短展示时间：preload 再快也让 logo 露个脸，别一闪而过
const MIN_SHOW_MS = 800
// 兜底上限：preload 万一卡住（网络挂起、无回调），也不让开屏无限等
const MAX_SHOW_MS = 3000
const HOME_URL = '/pages/pets/index'

export default function Index () {
  const [count, setCount] = useState(1)
  const jumpedRef = useRef(false)
  const timersRef = useRef({ leave: null, tick: null, deadline: null })
  useShareAppMessage(() => shareOf('它食日记：给毛孩子的每顿饭把关', '/pages/index/index'))

  // 倒计时期间预加载核心数据：进入主页时缓存已就绪，秒开无等待
  const preload = async () => {
    try {
      await ensureLogin()
      const [pets, foods] = await Promise.all([
        getPets().catch(() => []),
        getFoods().catch(() => [])
      ])
      if (Array.isArray(pets) && pets.length > 0) {
        await Promise.all(pets.slice(0, 3).map((p) => getHistory(p.id, 10).catch(() => [])))
      }
    } catch (e) {}
  }

  // 唯一跳转出口：倒计时到点、preload 完成、点胶囊都走这里，并用 ref 防重入
  const jumpNow = () => {
    if (jumpedRef.current) return
    jumpedRef.current = true
    const timers = timersRef.current
    if (timers.leave) {
      clearTimeout(timers.leave)
      timers.leave = null
    }
    if (timers.tick) {
      clearInterval(timers.tick)
      timers.tick = null
    }
    if (timers.deadline) {
      clearTimeout(timers.deadline)
      timers.deadline = null
    }
    Taro.redirectTo({ url: HOME_URL }).catch(() => {})
  }

  useEffect(() => {
    const enteredAt = Date.now()
    const timers = timersRef.current

    // count 只当提示用：2s → 1s，不再固定等 3 秒
    timers.tick = setInterval(() => {
      setCount((c) => (c > 1 ? c - 1 : 1))
    }, 1000)

    // 兜底：preload 卡住时最多等 3 秒，到点照常进主页
    timers.deadline = setTimeout(jumpNow, MAX_SHOW_MS)

    // 满足「进入时间 + 800ms」就跳；preload 慢就一直等它，preload 失败也照常跳
    const finish = () => {
      if (jumpedRef.current) return
      const wait = Math.max(0, enteredAt + MIN_SHOW_MS - Date.now())
      if (wait === 0) jumpNow()
      else timers.leave = setTimeout(jumpNow, wait)
    }
    preload().catch(() => {}).then(finish)

    return () => {
      if (timers.leave) {
        clearTimeout(timers.leave)
        timers.leave = null
      }
      if (timers.tick) {
        clearInterval(timers.tick)
        timers.tick = null
      }
      if (timers.deadline) {
        clearTimeout(timers.deadline)
        timers.deadline = null
      }
    }
  }, [])

  return (
    <View className='stage'>
      <View className='logo-wrap'>
        <Image className='logo-icon' src={homeLogo} mode='aspectFit' />
        <View className='title'>它食日记</View>
      </View>

      <View className='slogan'>铲屎官，今天<Text className='hl'>喂什么</Text>？</View>

      <View className='jump-wrap'>
        <View className='jump-tip' hoverClass='jump-tip-hover' onClick={jumpNow}>跳过 {count}s</View>
      </View>

      <View className='footer-line' />
    </View>
  )
}
