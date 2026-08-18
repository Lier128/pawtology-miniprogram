import { View, Text } from '@tarojs/components'
import { APP_VERSION, RELEASE_NOTES, applyUpdate, markReleaseSeen } from '../../lib/update'
import './index.scss'

export default function UpdateDialog ({ visible = false, pending = false, onClose }) {
  if (!visible) return null

  const done = () => {
    markReleaseSeen()
    if (pending) applyUpdate()
    else onClose()
  }

  const dismiss = () => {
    markReleaseSeen()
    onClose()
  }

  return (
    <View className='ud-mask' onClick={() => { if (!pending) dismiss() }}>
      <View className='ud-card' onClick={(e) => e.stopPropagation()}>
        <View className='ud-badge'>🐾 v{APP_VERSION}</View>
        <View className='ud-title'>{pending ? '发现新版本' : '版本更新说明'}</View>
        <View className='ud-sub'>{pending ? '新版本已准备好，点击按钮即可体验' : '本次更新带来了这些变化：'}</View>
        <View className='ud-notes'>
          {RELEASE_NOTES.map((n) => (
            <View key={n} className='ud-note'>
              <Text className='ud-note-dot'>✓</Text>
              <Text className='ud-note-text'>{n}</Text>
            </View>
          ))}
        </View>
        <View className='ud-btn' onClick={done}>{pending ? '立即体验' : '知道了'}</View>
        {!pending && <View className='ud-skip' onClick={dismiss}>暂不查看</View>}
      </View>
    </View>
  )
}
