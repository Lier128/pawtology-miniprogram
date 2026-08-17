import { useEffect, useState } from 'react'
import { View, Text } from '@tarojs/components'
import './index.scss'

export default function AnalyzingOverlay ({ visible = false, title = '营养师分析中', steps = [], error = '', onRetry }) {
  const [step, setStep] = useState(0)

  useEffect(() => {
    if (!visible) {
      setStep(0)
      return
    }
    setStep(0)
    const timer = setInterval(() => {
      setStep((s) => (s < steps.length ? s + 1 : s))
    }, 1300)
    return () => clearInterval(timer)
  }, [visible, steps.length])

  if (!visible) return null

  const done = error ? -1 : Math.min(step, steps.length)
  const percent = error ? 100 : Math.round((Math.min(step, steps.length) / steps.length) * 100)

  return (
    <View className='ao-mask'>
      <View className='ao-card'>
        <View className='ao-title'>🐾 {title}</View>
        {error ? (
          <View className='ao-error'>
            <View className='ao-error-icon'>😿</View>
            <View className='ao-error-text'>{error}</View>
            {onRetry && <View className='ao-retry' onClick={onRetry}>重试</View>}
          </View>
        ) : (
          <View className='ao-steps'>
            {steps.map((s, i) => (
              <View key={s} className={'ao-step' + (i < done ? ' done' : i === done ? ' active' : '')}>
                <View className='ao-step-icon'>{i < done ? '✓' : i === done ? '🐾' : ''}</View>
                <Text className='ao-step-text'>{s}</Text>
              </View>
            ))}
          </View>
        )}
        <View className='ao-bar'>
          <View className='ao-bar-fill' style={{ width: percent + '%' }} />
        </View>
        <View className='ao-tip'>{error ? '分析失败，点重试再来一次' : 'AI 正在思考，请稍等片刻～'}</View>
      </View>
    </View>
  )
}
