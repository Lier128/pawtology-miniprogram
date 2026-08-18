import { View, Text, Button } from '@tarojs/components'
import './index.scss'

export default function ShareSheet ({ visible = false, onClose, onOpenCode }) {
  if (!visible) return null
  return (
    <View className='ss-mask' onClick={onClose}>
      <View className='ss-sheet' onClick={(e) => e.stopPropagation()}>
        <View className='ss-title'>分享它食日记</View>
        <View className='ss-desc'>让更多毛孩子家长一起查饭更安心</View>
        <Button className='ss-btn primary' openType='share'>转发给朋友</Button>
        <View className='ss-btn' onClick={onOpenCode}>小程序码</View>
        <View className='ss-cancel' onClick={onClose}>取消</View>
      </View>
    </View>
  )
}
