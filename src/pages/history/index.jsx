import { useCallback, useEffect, useState } from 'react'
import { View, Text, ScrollView } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { getFoods, getHistory, getPets } from '../../lib/api'
import { filterHistoryByRange, groupHistoryByDay } from '../../lib/history'
import './index.scss'

const RANGES = ['近7天', '近30天', '全部']
const LEVEL_ORDER = { red: 0, yellow: 1, green: 2 }
const LEVEL_META = {
  red: { label: '🔴 禁止', color: '#D64545', bg: '#FEF0EC' },
  yellow: { label: '🟡 谨慎', color: '#C97B1B', bg: '#FFF7E8' },
  green: { label: '🟢 可吃', color: '#1F8A58', bg: '#EDF7F1' }
}

const summary = (results = {}) => {
  const g = Array.isArray(results.green) ? results.green.length : 0
  const y = Array.isArray(results.yellow) ? results.yellow.length : 0
  const r = Array.isArray(results.red) ? results.red.length : 0
  return '🟢' + g + '项安全，🟡' + y + '项谨慎，🔴' + r + '项禁食'
}

const pad = (n) => (n < 10 ? '0' + n : '' + n)

const fmtTime = (iso) => {
  const d = new Date(iso)
  return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
}

export default function History () {
  const router = Taro.getCurrentInstance().router
  const initialId = router && router.params && router.params.id
  const [pets, setPets] = useState([])
  const [petId, setPetId] = useState(initialId || null)
  const [range, setRange] = useState('近7天')
  const [records, setRecords] = useState([])
  const [foodMap, setFoodMap] = useState({})
  const [replay, setReplay] = useState(null)
  const [openNotes, setOpenNotes] = useState({})

  const load = useCallback(() => {
    getPets().then((list) => {
      setPets(list)
      if (!list.some((p) => p.id === petId)) setPetId(list[0] ? list[0].id : null)
    }).catch(() => {})
    if (petId) {
      getHistory(petId).then(setRecords).catch(() => setRecords([]))
    } else {
      setRecords([])
    }
    getFoods().then((fs) => {
      const m = {}
      fs.forEach((f) => { m[f.name] = f.emoji })
      setFoodMap(m)
    }).catch(() => {})
  }, [petId])

  useEffect(() => { load() }, [load])
  useDidShow(() => { load() })

  const groups = groupHistoryByDay(filterHistoryByRange(records, range))
  const replayPet = pets.find((p) => p.id === petId) || null
  const replayItems = replay
    ? ['red', 'yellow', 'green']
        .flatMap((level) => (replay.results && replay.results[level] || []).map((it) => ({ ...it, level })))
        .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level])
    : []

  return (
    <View className='mh-page'>
      <View className='mh-nav'>
        <View className='mh-nav-back' onClick={() => Taro.navigateBack()}>‹</View>
        <View className='mh-nav-title'>安检记录</View>
        <View className='mh-nav-right' />
      </View>

      {pets.length > 1 && (
        <ScrollView scrollX className='mh-pet-pills'>
          {pets.map((p) => (
            <Text key={p.id} className={'mh-pill' + (p.id === petId ? ' on' : '')} onClick={() => setPetId(p.id)}>
              {p.name}
            </Text>
          ))}
        </ScrollView>
      )}

      <View className='mh-range-row'>
        {RANGES.map((r) => (
          <Text key={r} className={'mh-pill' + (range === r ? ' on' : '')} onClick={() => setRange(r)}>{r}</Text>
        ))}
      </View>

      <View className='mh-body'>
        {groups.length === 0 && (
          <View className='mh-card mh-empty'>
            <Text className='paw'>🍽️</Text>
            <Text className='title'>还没有安检记录</Text>
            <Text className='desc'>去操作台选点吃的，或拍照分析后保存，记录就会出现在这里</Text>
          </View>
        )}
        {groups.map((g) => (
          <View key={g.label} className='mh-group'>
            <View className='mh-section-title'>
              <View className='mh-dot' />{g.label}
            </View>
            {g.items.map((h) => {
              const foodNames = Array.isArray(h.food_names) ? h.food_names : []
              return (
                <View key={h.id} className='mh-card mh-record' onClick={() => setReplay(h)}>
                  <View className='mh-record-food'>
                    {foodNames.map((n) => (foodMap[n] || '🍽️') + n).join('、')}
                    {h.kind === 'photo' && <Text className='mh-info-chip'>📷 拍照分析</Text>}
                  </View>
                  <View className='mh-record-summary'>{summary(h.results)}</View>
                  <View className='mh-record-time'>{fmtTime(h.checked_at)}</View>
                </View>
              )
            })}
          </View>
        ))}
      </View>

      {replay && (
        <View className='mh-mask'>
          <View className='mh-sheet mh-result-sheet'>
            <ScrollView scrollY className='mh-sheet-scroll'>
              <View className='mh-sheet-title'>安检结果 · {replayPet ? replayPet.name : ''}（{fmtTime(replay.checked_at)}）</View>
              {replayItems.map((it) => {
                const meta = LEVEL_META[it.level]
                return (
                  <View key={it.name} className='mh-level' style={{ background: meta.bg }}>
                    <Text className='mh-level-emoji'>{foodMap[it.name] || '🍽️'}</Text>
                    <View className='mh-level-main'>
                      <View className='mh-level-name'>
                        {it.name} <Text style={{ color: meta.color, fontWeight: 800 }}>{meta.label}</Text>
                      </View>
                      {openNotes[it.name] && <View className='mh-level-reason'>{it.reason}</View>}
                    </View>
                    <Text className='mh-level-why' onClick={() => setOpenNotes((o) => ({ ...o, [it.name]: !o[it.name] }))}>
                      看看为啥
                    </Text>
                  </View>
                )
              })}
              <View className='mh-disclaimer'>AI 识别与建议仅供参考，拿不准的食物请先查证再喂。</View>
              <Button className='mh-again-btn mh-full' onClick={() => setReplay(null)}>知道了</Button>
            </ScrollView>
          </View>
        </View>
      )}
    </View>
  )
}