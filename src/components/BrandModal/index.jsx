import { useEffect, useState } from 'react'
import { View, Text, Input } from '@tarojs/components'
import './index.scss'

export default function BrandModal ({
  visible = false,
  icon = '',
  title = '',
  content = '',
  confirmText = '确定',
  cancelText = '取消',
  tone = 'brand', // brand | danger
  editable = false,
  placeholderText = '',
  maxlength = 20,
  loading = false,
  onConfirm,
  onCancel
}) {
  const [value, setValue] = useState('')

  useEffect(() => {
    if (visible) setValue('')
  }, [visible])

  if (!visible) return null

  return (
    <View className='bm-mask'>
      <View className='bm-card'>
        {icon && <Text className='bm-icon'>{icon}</Text>}
        <Text className='bm-title'>{title}</Text>
        {content && <Text className='bm-content'>{content}</Text>}
        {editable && (
          <Input
            className='bm-input'
            value={value}
            placeholder={placeholderText}
            placeholderStyle='color:#5B7D7D'
            maxlength={maxlength}
            focus
            cursorSpacing={30}
            confirmType='done'
            onInput={(e) => setValue(e.detail.value)}
            onConfirm={() => onConfirm && onConfirm(value)}
          />
        )}
        <View className='bm-btns'>
          {cancelText && (
            <View className='bm-btn bm-cancel tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={onCancel}>{cancelText}</View>
          )}
          <View
            className={'bm-btn bm-confirm tap-scale' + (tone === 'danger' ? ' danger' : '')}
            hoverClass='tap-scale-active'
            hoverStayTime={80}
            onClick={() => onConfirm && onConfirm(value)}
          >
            {loading ? '处理中…' : confirmText}
          </View>
        </View>
      </View>
    </View>
  )
}
