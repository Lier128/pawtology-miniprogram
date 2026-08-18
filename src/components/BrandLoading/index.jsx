import { View, Text } from '@tarojs/components'
import './index.scss'

export default function BrandLoading ({ text = '加载中…' }) {
  return (
    <View className='bl-mask'>
      <View className='bl-card'>
        <View className='bl-ring'>
          <View className='bl-ring-arc' />
          <View className='bl-paw'>🐾</View>
        </View>
        <Text className='bl-text'>{text}</Text>
        <View className='bl-dots'>
          <View className='bl-dot' />
          <View className='bl-dot' />
          <View className='bl-dot' />
        </View>
      </View>
    </View>
  )
}
