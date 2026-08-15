import { useState } from 'react'
import { View, Text, ScrollView } from '@tarojs/components'
import './index.scss'

const LEVEL_META = {
  red: { label: '🔴 禁止', color: '#D64545', bg: '#FEF0EC' },
  yellow: { label: '🟡 谨慎', color: '#C97B1B', bg: '#FFF7E8' },
  green: { label: '🟢 可吃', color: '#1F8A58', bg: '#EDF7F1' }
}
const LEVEL_ORDER = { red: 0, yellow: 1, green: 2 }

const pad = (n) => (n < 10 ? '0' + n : '' + n)

const fmtTime = (iso) => {
  const d = new Date(iso)
  return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
}

// 安检记录回看弹层：普通安检与拍照分析通用
export default function ResultSheet ({ record, pet, foodMap = {}, onClose }) {
  const [openNotes, setOpenNotes] = useState({})
  const r = (record && record.results) || {}
  const items = ['red', 'yellow', 'green']
    .flatMap((level) => (r[level] || []).map((it) => ({ ...it, level })))
    .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level])
  const recognized = Array.isArray(r.recognized) ? r.recognized : []
  const isPhoto = !!(record && record.kind === 'photo')

  return (
    <View className='rs-mask'>
      <View className='rs-sheet'>
        <ScrollView scrollY className='rs-scroll'>
          <View className='rs-title'>安检结果 · {pet && pet.name ? pet.name : ''}（{fmtTime(record && record.checked_at)}）</View>

          {isPhoto && (
            <View>
              <View className='rs-label'>识别到</View>
              <View className='rs-chips'>
                {recognized.length === 0 && <Text className='rs-empty-text'>没认出来盘子里的东西</Text>}
                {recognized.map((x, i) => (
                  <Text key={i} className='rs-chip'>{x.name || x}</Text>
                ))}
              </View>
            </View>
          )}

          {items.map((it) => {
            const meta = LEVEL_META[it.level]
            return (
              <View key={it.name} className='rs-level' style={{ background: meta.bg }}>
                <Text className='rs-level-emoji'>{foodMap[it.name] || '🍽️'}</Text>
                <View className='rs-level-main'>
                  <View className='rs-level-name'>
                    {it.name} <Text style={{ color: meta.color, fontWeight: 800 }}>{meta.label}</Text>
                  </View>
                  {openNotes[it.name] && <View className='rs-level-reason'>{it.reason}</View>}
                </View>
                <Text className='rs-level-why' onClick={() => setOpenNotes((o) => ({ ...o, [it.name]: !o[it.name] }))}>
                  看看为啥
                </Text>
              </View>
            )
          })}

          {isPhoto && Array.isArray(r.nutrition) && r.nutrition.length > 0 && (
            <View>
              <View className='rs-label'>营养构成</View>
              <View className='rs-text-card'>
                {r.nutrition.map((t, i) => <View key={i} className='rs-text-line'>{t}</View>)}
              </View>
            </View>
          )}

          {isPhoto && Array.isArray(r.suggestions) && r.suggestions.length > 0 && (
            <View>
              <View className='rs-label'>后续建议</View>
              <View className='rs-text-card'>
                {r.suggestions.map((t, i) => <View key={i} className='rs-text-line'>{t}</View>)}
              </View>
            </View>
          )}

          {isPhoto && r.summary && <View className='rs-summary'>🐾 {r.summary}</View>}

          <View className='rs-disclaimer'>AI 识别与建议仅供参考，拿不准的食物请先查证再喂。</View>
          <View className='rs-done' onClick={onClose}>知道了</View>
        </ScrollView>
      </View>
    </View>
  )
}