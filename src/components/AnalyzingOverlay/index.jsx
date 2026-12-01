import { useEffect, useState } from 'react'
import { View, Text } from '@tarojs/components'
import './index.scss'

const ERROR_TIP = '分析没成功，检查网络后点重试，或先关闭'

export default function AnalyzingOverlay ({ visible = false, title = '正在核对喂食建议', steps = [], error = '', onRetry, onClose }) {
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
  const maskClosable = !!(error && onClose)

  return (
    <View className='ao-mask' onClick={maskClosable ? onClose : undefined}>
      <View className='ao-card' onClick={(e) => e.stopPropagation()}>
        <View className='ao-title'>🐾 {title}</View>
        {error ? (
          <View className='ao-error'>
            <View className='ao-error-icon'>😿</View>
            <View className='ao-error-text'>
              <View className='ao-error-main'>{ERROR_TIP}</View>
              {error !== ERROR_TIP && <View className='ao-error-detail'>{error}</View>}
            </View>
            {(onRetry || onClose) && (
              <View className='ao-error-actions'>
                {onClose && <View className='ao-close' onClick={onClose}>关闭</View>}
                {onRetry && <View className='ao-retry' onClick={onRetry}>重试</View>}
              </View>
            )}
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
        {!error && <View className='ao-tip'>AI 正在思考，请稍等片刻～</View>}
      </View>
    </View>
  )
}
