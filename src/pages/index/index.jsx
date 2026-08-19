import { useEffect, useState } from 'react'
import { View, Text, Image } from '@tarojs/components'
import Taro, { useShareAppMessage } from '@tarojs/taro'
import homeLogo from '../../assets/home-logo.png'
import { shareOf } from '../../lib/share'
import { getFoods, getHistory, getPets } from '../../lib/api'
import { ensureLogin } from '../../lib/auth'
import './index.scss'

export default function Index () {
  const [count, setCount] = useState(3)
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

  useEffect(() => {
    preload()
    const timer = setTimeout(() => {
      Taro.redirectTo({ url: '/pages/pets/index' })
    }, 3000)
    const tick = setInterval(() => {
      setCount((c) => Math.max(c - 1, 0))
    }, 1000)
    return () => {
      clearTimeout(timer)
      clearInterval(tick)
    }
  }, [])

  return (
    <View className='stage'>
      <View className='logo-wrap'>
        <Image className='logo-icon' src={homeLogo} mode='aspectFit' />
        <View className='title'>它食日记</View>
      </View>

      <View className='slogan'>铲屎官，今天<Text className='hl'>喂什么</Text>？</View>

      <View className='jump-tip'>{count} 秒后自动进入</View>

      <View className='footer-line' />
    </View>
  )
}
