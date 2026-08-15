import { useEffect, useState } from 'react'
import { View, Text, Image } from '@tarojs/components'
import Taro from '@tarojs/taro'
import homeLogo from '../../assets/home-logo.png'
import './index.scss'

export default function Index () {
  const [count, setCount] = useState(3)

  useEffect(() => {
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