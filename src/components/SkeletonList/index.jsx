import { View } from '@tarojs/components'
import './index.scss'

// 品牌骨架屏：页面加载时展示内容占位，视觉上比转圈更流畅
export default function SkeletonList ({ rows = 3, avatar = true }) {
  return (
    <View className='sk-wrap'>
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} className='sk-card'>
          {avatar && <View className='sk-avatar' />}
          <View className='sk-main'>
            <View className='sk-line w40' />
            <View className='sk-line w80' />
            <View className='sk-line w60' />
          </View>
        </View>
      ))}
    </View>
  )
}
