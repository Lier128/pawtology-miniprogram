import { View, Text, Button } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { Image } from '@tarojs/components'
import pawLine from '../../assets/paw-line.png'
import './index.scss'

const LEVELS = [
  { dot: '🔴', label: '不能吃', desc: '黑名单直接拦截' },
  { dot: '🟡', label: '要谨慎', desc: '有条件才能喂' },
  { dot: '🟢', label: '可以吃', desc: '正常量没问题' }
]

const STATS = [
  { num: '100+', label: '食物库' },
  { num: '18', label: '黑名单' },
  { num: 'AI', label: '营养分析' }
]

export default function Index () {
  const goStart = () => Taro.navigateTo({ url: '/pages/pets/index' })
  const goFoods = () => Taro.navigateTo({ url: '/pages/foods/index' })

  return (
    <View className='lp'>
      <Image className='lp-paw-img p1' src={pawLine} mode='aspectFit' />
      <Image className='lp-paw-img p2' src={pawLine} mode='aspectFit' />
      <Image className='lp-paw-img p3' src={pawLine} mode='aspectFit' />

      <View className='lp-hero'>
        <Image className='lp-logo' src={pawLine} mode='aspectFit' />
        <View className='lp-name'>它食日记</View>
        <View className='lp-slogan'>毛孩子今天吃什么？</View>
        <View className='lp-sub'>先查一下，再喂它。黑名单直接拦，拿不准的交 AI 帮你分析。</View>
        <View className='lp-badges'>
          <Text className='lp-badge'>🐾 免登录体验</Text>
          <Text className='lp-badge'>🤖 AI 分析</Text>
          <Text className='lp-badge'>⛔ 黑名单拦截</Text>
        </View>
      </View>

      <View className='lp-section'>结果怎么分？</View>
      <View className='lp-card'>
        {LEVELS.map((l, i) => (
          <View key={l.label} className={'lp-level' + (i < LEVELS.length - 1 ? ' has-line' : '')}>
            <Text className='lp-level-dot'>{l.dot}</Text>
            <View className='lp-level-main'>
              <Text className='lp-level-label'>{l.label}</Text>
              <Text className='lp-level-desc'>{l.desc}</Text>
            </View>
          </View>
        ))}
      </View>

      <View className='lp-section'>数据放心查</View>
      <View className='lp-stats'>
        {STATS.map((s) => (
          <View key={s.label} className='lp-stat'>
            <Text className='lp-stat-num'>{s.num}</Text>
            <Text className='lp-stat-label'>{s.label}</Text>
          </View>
        ))}
      </View>

      <View className='lp-actions'>
        <Button className='lp-start' onClick={goStart}>开始安检</Button>
        <Button className='lp-foods' onClick={goFoods}>先看看食物库</Button>
      </View>

      <View className='lp-foot'>AI 识别与建议仅供参考 · 拿不准的食物请先查证再喂</View>
    </View>
  )
}
