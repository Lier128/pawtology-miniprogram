import { useEffect, useState } from 'react'
import { View, Text, ScrollView } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { AMOUNT_OPTIONS, TIME_OPTIONS, findEmergencyGuide, buildMedicalCard } from '../../data/emergencyGuide'
import './index.scss'

// 宠物/误食摘要：quick 虚拟宠物没有体重，按「未建档」展示
const petLine = (pet, foodName) => {
  const p = pet || {}
  const weight = (!pet || pet.isQuick || !pet.weight) ? '未建档' : pet.weight + 'kg'
  return [p.name || '未填写', p.type || '未填写', weight, '误食：' + (foodName || '未填写')].join(' · ')
}

// 误食急救抽屉：本地知识库给「就医前」的应急动作 + 一键复制就医信息卡（评审 v1.2.5 M5）
export default function EmergencySheet ({ visible = false, foodName = '', pet = null, onClose }) {
  const [amount, setAmount] = useState('')
  const [time, setTime] = useState('')

  useEffect(() => {
    if (visible) {
      setAmount('')
      setTime('')
    }
  }, [visible])

  if (!visible) return null

  const guide = findEmergencyGuide(foodName)
  const isHigh = guide.riskLevel === 'high'

  const copyCard = () => {
    Taro.setClipboardData({
      data: buildMedicalCard({ pet, foodName, amount, time }),
      success: () => Taro.showToast({ title: '已复制，可直接发给宠物医院', icon: 'none' }),
      fail: () => Taro.showToast({ title: '复制没成功，请手动记一下', icon: 'none' })
    })
  }

  const findHospital = () => {
    Taro.showModal({
      title: '找附近宠物医院',
      content: '打开微信搜一搜或手机地图，搜索「24 小时宠物医院」，优先找能处理宠物中毒的医院。',
      showCancel: false
    })
  }

  return (
    <View className='es-mask' onClick={onClose}>
      <View className='es-sheet' onClick={(e) => e.stopPropagation()}>
        <View className='es-head'>
          <View className='es-head-main'>
            <View className='es-title'>🆘 已经误食了？</View>
            <View className='es-sub'>先别慌，按下面做，同时尽快联系宠物医院</View>
          </View>
          <View className='es-close tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={onClose}>✕</View>
        </View>

        <View className='es-meta'>{petLine(pet, foodName)}</View>

        <ScrollView scrollY className='es-scroll'>
          <View className='es-group'>
            <View className='es-group-label'>大致吃了多少</View>
            <View className='es-options'>
              {AMOUNT_OPTIONS.map((opt) => (
                <View
                  key={opt}
                  className={'es-option tap-scale' + (amount === opt ? ' on' : '')}
                  hoverClass='tap-scale-active'
                  hoverStayTime={80}
                  onClick={() => setAmount(amount === opt ? '' : opt)}
                >{opt}</View>
              ))}
            </View>
          </View>

          <View className='es-group'>
            <View className='es-group-label'>什么时候吃的</View>
            <View className='es-options'>
              {TIME_OPTIONS.map((opt) => (
                <View
                  key={opt}
                  className={'es-option tap-scale' + (time === opt ? ' on' : '')}
                  hoverClass='tap-scale-active'
                  hoverStayTime={80}
                  onClick={() => setTime(time === opt ? '' : opt)}
                >{opt}</View>
              ))}
            </View>
          </View>

          <View className='es-card'>
            <View className={'es-badge' + (isHigh ? ' high' : ' watch')}>{isHigh ? '尽快联系兽医' : '密切观察'}</View>
            <View className='es-mechanism'>{guide.mechanism}</View>

            <View className='es-block'>
              <View className='es-block-title'>现在可以做</View>
              {guide.dos.map((t, i) => (
                <View key={i} className='es-line'>
                  <Text className='es-ico do'>✓</Text>
                  <Text className='es-line-text'>{t}</Text>
                </View>
              ))}
            </View>

            <View className='es-block'>
              <View className='es-block-title'>千万别做</View>
              {guide.donts.map((t, i) => (
                <View key={i} className='es-line'>
                  <Text className='es-ico dont'>✕</Text>
                  <Text className='es-line-text'>{t}</Text>
                </View>
              ))}
            </View>

            <View className='es-block'>
              <View className='es-block-title'>可能出现的症状</View>
              {guide.symptoms.map((t, i) => (
                <View key={i} className='es-line'>
                  <Text className='es-ico dot'>·</Text>
                  <Text className='es-line-text'>{t}</Text>
                </View>
              ))}
            </View>

            <View className='es-note'>以上为就医前的应急参考，不能替代兽医诊断；请尽快联系宠物医院。</View>
          </View>
        </ScrollView>

        <View className='es-footer'>
          <View className='es-btn primary tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={copyCard}>📋 复制就医信息卡</View>
          <View className='es-btn ghost tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={findHospital}>🗺️ 去地图搜宠物医院</View>
          <View className='es-tip'>不确定就不要等，先打电话问医院</View>
        </View>
      </View>
    </View>
  )
}
