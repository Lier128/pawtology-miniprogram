import { useEffect, useState } from 'react'
import { View, Text, ScrollView } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { LEVEL_META, flattenLevels, REASON_TOGGLE_TEXT, DISCLAIMER } from '../../lib/levels'
import { isAllergyHit, petAllergies } from '../../lib/safety'
import { isQuickPetId } from '../../lib/constants'
import { updatePetAllergies } from '../../lib/api'
import EmergencySheet from '../EmergencySheet'
import './index.scss'

const pad = (n) => (n < 10 ? '0' + n : '' + n)

const fmtTime = (iso) => {
  const d = new Date(iso)
  return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
}

// 红牌条目默认展开原因（评审 P1-3）；record 变化时由 useEffect 重置
const redNotes = (record) => {
  const reds = (record && record.results && Array.isArray(record.results.red)) ? record.results.red : []
  const open = {}
  reds.forEach((it) => { if (it && it.name) open[it.name] = true })
  return open
}

// 添加剂提醒：后端可能给字符串，也可能给 { name / label / text }
const alertText = (a) => {
  if (a == null) return ''
  if (typeof a === 'string') return a.trim()
  return String(a.name || a.label || a.text || '').trim()
}

// 份量字段统一兜底成非空字符串（评审 M3）
const portionText = (item) => (item && item.portion != null ? String(item.portion).trim() : '')

// 安检记录回看弹层：普通安检、拍照分析、手动记饭、配料表通用
export default function ResultSheet ({ record, pet, foodMap = {}, onClose, onGoCheck }) {
  const [openNotes, setOpenNotes] = useState(() => redNotes(record))
  const [savedAllergies, setSavedAllergies] = useState([])
  const [savingAllergy, setSavingAllergy] = useState('')
  const [emergencyFood, setEmergencyFood] = useState(null)
  const recordKey = (record && (record.id || record.checked_at)) || ''
  const petId = (pet && pet.id) || ''

  useEffect(() => {
    setOpenNotes(redNotes(record))
    setEmergencyFood(null)
  }, [recordKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // 换宠物时清掉本会话临时拉黑的忌口
  useEffect(() => {
    setSavedAllergies([])
    setSavingAllergy('')
  }, [petId])

  const r = (record && record.results) || {}
  const items = flattenLevels(r)
  const recognized = Array.isArray(r.recognized) ? r.recognized : []
  const additiveAlerts = (Array.isArray(r.additive_alerts) ? r.additive_alerts : []).map(alertText).filter(Boolean)
  const isPhoto = !!(record && record.kind === 'photo')
  const isFeeding = !!(record && record.kind === 'feeding')
  const isIngredients = !!(record && record.kind === 'ingredients')
  const foodNames = (record && Array.isArray(record.food_names)) ? record.food_names : []
  const petName = (pet && pet.name) || '毛孩子'
  // quick 虚拟宠物 / 没有 id 的宠物不写库，直接不给拉黑入口
  const canEditAllergy = !!(petId && !(pet && pet.isQuick) && !isQuickPetId(petId))
  // 本会话刚拉黑的项合并进忌口判定，按钮立刻变「已列入忌口」
  const allergyPet = { ...(pet || {}), allergies: [...petAllergies(pet), ...savedAllergies] }
  const showRecognized = isPhoto || (isIngredients && recognized.length > 0)
  const title = isIngredients ? '🏷️ 配料表安检' : isFeeding ? '记饭记录' : '安检结果'

  const markAllergy = async (item) => {
    if (!canEditAllergy || savingAllergy) return
    if (isAllergyHit(item.name, allergyPet)) return
    setSavingAllergy(item.name)
    try {
      const base = petAllergies(pet)
      const next = base.indexOf(item.name) >= 0 ? base : [...base, item.name]
      await updatePetAllergies(petId, next)
      setSavedAllergies((list) => (list.indexOf(item.name) >= 0 ? list : [...list, item.name]))
      Taro.showToast({ title: '已加入忌口，下次安检会直接标红', icon: 'none' })
    } catch (e) {
      Taro.showToast({ title: '保存失败，稍后再试', icon: 'none' })
    } finally {
      setSavingAllergy('')
    }
  }

  return (
    <>
      <View className='rs-mask'>
        <View className='rs-sheet'>
          <ScrollView scrollY className='rs-scroll'>
            <View className='rs-title'>{title} · {pet && pet.name ? pet.name : ''}（{fmtTime(record && record.checked_at)}）</View>

            {isIngredients && r.product_guess && (
              <View className='rs-guess'>产品推测：{r.product_guess}</View>
            )}

            {isIngredients && additiveAlerts.length > 0 && (
              <View>
                <View className='rs-label'>添加剂提醒</View>
                <View className='rs-chips'>
                  {additiveAlerts.map((a, i) => (
                    <Text key={i} className='rs-chip rs-chip-alert'>{a}</Text>
                  ))}
                </View>
              </View>
            )}

            {isFeeding && (
              <View>
                <View className='rs-feeding-note'>本次为手动记饭，未做 AI 安检</View>
                <View className='rs-chips'>
                  {foodNames.length === 0 && <Text className='rs-empty-text'>这次没记下食物</Text>}
                  {foodNames.map((n, i) => (
                    <Text key={i} className='rs-chip'>{n}</Text>
                  ))}
                </View>
                {onGoCheck && (
                  <View className='rs-go-check tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={() => onGoCheck(record)}>去安检这些食物</View>
                )}
              </View>
            )}

            {showRecognized && (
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

            {!isFeeding && items.map((it, i) => {
              const meta = LEVEL_META[it.level]
              const portion = portionText(it)
              const allergyHit = isAllergyHit(it.name, allergyPet)
              return (
                <View key={it.name} className='rs-level' style={{ background: meta.bg, animationDelay: (i < 6 ? i * 40 : 0) + 'ms' }}>
                  <Text className='rs-level-emoji'>{foodMap[it.name] || '🍽️'}</Text>
                  <View className='rs-level-main'>
                    <View className='rs-level-name'>
                      {it.name} <Text style={{ color: meta.color, fontWeight: 800 }}>{meta.label}</Text>
                    </View>
                    {!!portion && <View className='rs-portion'>建议份量：{portion}</View>}
                    {openNotes[it.name] && <View className='rs-level-reason'>{it.reason}</View>}
                    {openNotes[it.name] && (canEditAllergy || it.level === 'red') && (
                      <View className='rs-level-actions'>
                        {canEditAllergy && (allergyHit ? (
                          <View className='rs-mark-allergy on'>已列入忌口</View>
                        ) : (
                          <View className='rs-mark-allergy tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={() => markAllergy(it)}>
                            {savingAllergy === it.name ? '保存中…' : '设为 ' + petName + ' 的忌口'}
                          </View>
                        ))}
                        {it.level === 'red' && (
                          <View className='rs-emergency-link tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={() => setEmergencyFood(it.name)}>
                            已经误食了？看应急指引 ›
                          </View>
                        )}
                      </View>
                    )}
                  </View>
                  <Text className='rs-level-why' onClick={() => setOpenNotes((o) => ({ ...o, [it.name]: !o[it.name] }))}>
                    {openNotes[it.name] ? REASON_TOGGLE_TEXT.open : REASON_TOGGLE_TEXT.closed}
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

            {(isPhoto || isIngredients) && r.summary && <View className='rs-summary'>🐾 {r.summary}</View>}

            <View className='rs-disclaimer'>{DISCLAIMER}</View>
            <View className='rs-done tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={onClose}>知道了</View>
          </ScrollView>
        </View>
      </View>

      <EmergencySheet
        visible={!!emergencyFood}
        foodName={emergencyFood || ''}
        pet={pet}
        onClose={() => setEmergencyFood(null)}
      />
    </>
  )
}
