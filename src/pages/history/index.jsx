import { useCallback, useEffect, useState } from 'react'
import { View, Text, ScrollView } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { getFoods, getHistory, getPets } from '../../lib/api'
import { filterHistoryByRange, groupHistoryByDay } from '../../lib/history'
import ResultSheet from '../../components/ResultSheet'
import './index.scss'

const RANGES = ['近7天', '近30天', '全部']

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
        <ResultSheet record={replay} pet={replayPet} foodMap={foodMap} onClose={() => setReplay(null)} />
      )}
    </View>
  )
}