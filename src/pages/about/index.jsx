import { useRef } from 'react'
import { View, Text, Button } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { APP_DISPLAY_VERSION } from '../../lib/constants'
import './index.scss'

const FEATURES = [
  { icon: '🐾', title: '宠物档案', desc: '记录毛孩子的品种、体重、健康情况，安检更有针对性' },
  { icon: '🚫', title: '黑名单硬拦截', desc: '18 项明确有害食物直接拦截，不依赖 AI，稳定又免费' },
  { icon: '🧠', title: 'AI 营养分析', desc: '黑名单之外的食物交给 AI，给出红黄绿结论和理由' },
  { icon: '📷', title: '拍照分析', desc: '拍下这顿饭，自动认出食物并给出整体建议' },
  { icon: '📋', title: '历史记录', desc: '每次安检自动保存，按天回看，心里有数' }
]

const goLegal = (type) => Taro.navigateTo({ url: '/pages/legal/index?type=' + type })

const TAP_WINDOW = 1200
const TAP_TIMES = 5

export default function About () {
  // 页脚版本号连点 5 次打开内容安全自检（隐藏入口，不对普通用户提示）
  const tapCount = useRef(0)
  const lastTapAt = useRef(0)

  const onFootTap = () => {
    const now = Date.now()
    if (now - lastTapAt.current > TAP_WINDOW) tapCount.current = 0
    lastTapAt.current = now
    tapCount.current += 1
    if (tapCount.current >= TAP_TIMES) {
      tapCount.current = 0
      lastTapAt.current = 0
      Taro.navigateTo({ url: '/pages/secdemo/index' })
    }
  }

  return (
    <View className='mh-page'>
      <View className='mh-nav'>
        <View className='mh-nav-back' onClick={() => Taro.navigateBack()}>‹</View>
        <View className='mh-nav-title'>关于它食日记</View>
        <View className='mh-nav-right' />
      </View>

      <View className='mh-hero'>
        <View className='mh-logo'>🐾</View>
        <View className='mh-name'>它食日记</View>
        <View className='mh-sub'>给毛孩子的每顿饭把关</View>
      </View>

      <View className='mh-card mh-intro'>
        <Text className='mh-intro-text'>
          先查一下再喂。给毛孩子建个档案，选食物或拍顿饭，几秒钟得到能不能吃的结论——黑名单直接拦，拿不准的交给 AI 分析，并明确提示仅供参考。
        </Text>
      </View>

      <View className='mh-section-title'>主要功能</View>
      <View className='mh-card mh-features'>
        {FEATURES.map((f) => (
          <View key={f.title} className='mh-feature'>
            <Text className='mh-feature-ico'>{f.icon}</Text>
            <View className='mh-feature-main'>
              <View className='mh-feature-title'>{f.title}</View>
              <View className='mh-feature-desc'>{f.desc}</View>
            </View>
          </View>
        ))}
      </View>

      <View className='mh-card mh-disclaimer'>
        <Text className='mh-disclaimer-title'>⚠️ 免责声明</Text>
        <Text className='mh-disclaimer-text'>
          AI 分析仅供参考，不能替代兽医诊断。拿不准的食物请先别喂，出现异常请及时就医。
        </Text>
      </View>

      <View className='mh-section-title'>协议与隐私</View>
      <View className='mh-card mh-legal'>
        <View className='mh-legal-row' onClick={() => goLegal('policy')}>
          <Text className='mh-legal-ico'>🛡️</Text>
          <Text className='mh-legal-txt'>隐私政策</Text>
          <Text className='mh-legal-arrow'>›</Text>
        </View>
        <View className='mh-legal-divider' />
        <View className='mh-legal-row' onClick={() => goLegal('terms')}>
          <Text className='mh-legal-ico'>📄</Text>
          <Text className='mh-legal-txt'>用户协议</Text>
          <Text className='mh-legal-arrow'>›</Text>
        </View>
      </View>

      <View className='mh-section-title'>意见反馈</View>
      <View className='mh-card mh-feedback'>
        <Button className='mh-feedback-btn' openType='feedback'>联系我们</Button>
      </View>

      <View className='mh-foot' onClick={onFootTap}>它食日记 {APP_DISPLAY_VERSION} · 2026</View>
    </View>
  )
}
