import { useCallback, useEffect, useRef, useState } from 'react'
import { View, Text, ScrollView, Input, Picker, Button } from '@tarojs/components'
import Taro, { useDidShow, useShareAppMessage } from '@tarojs/taro'
import { addReminder, deleteReminder, getFoods, getHistory, getPets, getReminders } from '../../lib/api'
import { filterHistoryByRange, groupHistoryByDay } from '../../lib/history'
import ResultSheet from '../../components/ResultSheet'
import SkeletonList from '../../components/SkeletonList'
import { shareOf } from '../../lib/share'
import './index.scss'

const RANGES = ['近7天', '近30天', '全部']

const REMINDER_META = {
  疫苗: { icon: '💉', color: '#187373' },
  驱虫: { icon: '🪱', color: '#C97B1B' },
  体检: { icon: '🏥', color: '#D64545' }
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

const fmtDate = (s) => {
  if (!s) return ''
  const d = new Date(s)
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

const todayStr = () => fmtDate(new Date().toISOString())

// 自然周（周一开始）聚合
const buildWeekly = (records) => {
  const now = new Date()
  const start = new Date(now)
  const day = start.getDay() || 7
  start.setDate(start.getDate() - day + 1)
  start.setHours(0, 0, 0, 0)
  const week = (records || []).filter((h) => new Date(h.checked_at) >= start)
  if (week.length === 0) return null
  const foodCount = {}
  const counts = { green: 0, yellow: 0, red: 0 }
  week.forEach((h) => {
    ;(Array.isArray(h.food_names) ? h.food_names : []).forEach((n) => {
      foodCount[n] = (foodCount[n] || 0) + 1
    })
    const r = h.results || {}
    counts.green += Array.isArray(r.green) ? r.green.length : 0
    counts.yellow += Array.isArray(r.yellow) ? r.yellow.length : 0
    counts.red += Array.isArray(r.red) ? r.red.length : 0
  })
  const topFoods = Object.keys(foodCount).sort((a, b) => foodCount[b] - foodCount[a]).slice(0, 3)
  const risky = week.reduce((acc, h) => {
    const r = h.results || {}
    ;['yellow', 'red'].forEach((lv) => {
      ;(Array.isArray(r[lv]) ? r[lv] : []).forEach((it) => {
        const key = it.name || it
        if (!acc.includes(key)) acc.push(key)
      })
    })
    return acc
  }, [])
  return {
    times: week.length,
    kinds: Object.keys(foodCount).length,
    counts,
    total: counts.green + counts.yellow + counts.red,
    topFoods,
    risky
  }
}

const reminderStatus = (r) => {
  const last = new Date(r.last_date + 'T00:00:00')
  const next = new Date(last.getTime() + r.period_days * 86400000)
  const diff = Math.ceil((next - new Date()) / 86400000)
  if (diff < 0) return { cls: 'overdue', text: '已过期 ' + (-diff) + ' 天' }
  if (diff <= 7) return { cls: 'soon', text: '还有 ' + diff + ' 天' }
  return { cls: 'ok', text: '还有 ' + diff + ' 天' }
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
  const [reminders, setReminders] = useState([])
  const [loading, setLoading] = useState(true)
  const [showReport, setShowReport] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [savingRem, setSavingRem] = useState(false)
  const [remForm, setRemForm] = useState({ type: '疫苗', name: '', periodDays: '30', lastDate: todayStr() })
  const loadedRef = useRef(false)
  const loadSeq = useRef(0)

  const pet = pets.find((p) => p.id === petId) || null

  const load = useCallback(() => {
    const seq = ++loadSeq.current
    // 切换宠物时重新走加载态；已有数据时静默刷新
    if (!loadedRef.current) setLoading(true)
    getPets().then((list) => {
      if (seq !== loadSeq.current) return
      setPets(list)
      if (!list.some((p) => p.id === petId)) setPetId(list[0] ? list[0].id : null)
    }).catch(() => {})
    if (petId) {
      Promise.all([
        getHistory(petId).catch(() => []),
        getReminders(petId).catch(() => [])
      ]).then(([h, r]) => {
        if (seq !== loadSeq.current) return
        setRecords(h)
        setReminders(r)
      }).finally(() => {
        if (seq !== loadSeq.current) return
        loadedRef.current = true
        setLoading(false)
      })
    } else {
      if (seq !== loadSeq.current) return
      setRecords([])
      setReminders([])
      loadedRef.current = true
      setLoading(false)
    }
    getFoods().then((fs) => {
      if (seq !== loadSeq.current) return
      const m = {}
      fs.forEach((f) => { m[f.name] = f.emoji })
      setFoodMap(m)
    }).catch(() => {})
  }, [petId])

  useEffect(() => { load() }, [load])
  useDidShow(() => { load() })

  useShareAppMessage(() => {
    if (weekly && pet) {
      return {
        title: '我家' + pet.name + '本周吃了 ' + weekly.kinds + ' 种食物、' + weekly.times + ' 次喂食，' + (weekly.risky.length > 0 ? '有 ' + weekly.risky.length + ' 项要留意' : '全部放心'),
        path: '/pages/history/index?id=' + pet.id
      }
    }
    return shareOf('它食日记：给毛孩子的每顿饭把关')
  })

  const groups = groupHistoryByDay(filterHistoryByRange(records, range))
  const weekly = buildWeekly(records)
  const pct = (n) => (weekly && weekly.total > 0 ? Math.round((n / weekly.total) * 100) : 0)

  const onDelReminder = async (r) => {
    const m = await Taro.showModal({
      title: '删除提醒',
      content: '确定删除「' + r.name + '」提醒吗？',
      confirmText: '删除',
      confirmColor: '#D64545'
    })
    if (!m.confirm) return
    try {
      await deleteReminder(r.id)
      setReminders((list) => list.filter((x) => x.id !== r.id))
      Taro.showToast({ title: '已删除', icon: 'success' })
    } catch {
      Taro.showToast({ title: '删除失败', icon: 'none' })
    }
  }

  const onSaveReminder = async () => {
    const name = remForm.name.trim()
    const days = Number(remForm.periodDays)
    if (!name) {
      Taro.showToast({ title: '请填写名称', icon: 'none' })
      return
    }
    if (!(days >= 1 && days <= 3650)) {
      Taro.showToast({ title: '周期需为 1-3650 天', icon: 'none' })
      return
    }
    setSavingRem(true)
    try {
      const r = await addReminder(petId, {
        type: remForm.type,
        name,
        periodDays: days,
        lastDate: remForm.lastDate
      })
      setReminders((list) => [...list, r].sort((a, b) => (a.last_date > b.last_date ? 1 : -1)))
      setShowAdd(false)
      Taro.showToast({ title: '已添加', icon: 'success' })
    } catch (e) {
      Taro.showToast({ title: ((e && e.message) || '添加失败').slice(0, 40), icon: 'none' })
    } finally {
      setSavingRem(false)
    }
  }

  return (
    <View className='mh-page'>
      <View className='mh-nav'>
        <View className='mh-nav-back' onClick={() => Taro.navigateBack()}>‹</View>
        <View className='mh-nav-title'>健康档案</View>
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

      {loading && <SkeletonList rows={3} />}

      {!loading && (
        <View className='mh-body'>
          {weekly && (
            <View className='hm-report' onClick={() => setShowReport(true)}>
              <View className='hm-report-head'>
                <Text className='hm-report-title'>📊 本周营养报告</Text>
                <Text className='hm-report-more'>展开详情 ›</Text>
              </View>
              <View className='hm-report-stats'>
                <View className='hm-report-stat'>
                  <Text className='num'>{weekly.times}</Text>
                  <Text className='label'>次喂食</Text>
                </View>
                <View className='hm-report-stat'>
                  <Text className='num'>{weekly.kinds}</Text>
                  <Text className='label'>种食物</Text>
                </View>
                <View className='hm-report-stat'>
                  <Text className='num'>{weekly.total}</Text>
                  <Text className='label'>项结论</Text>
                </View>
              </View>
              <View className='hm-report-bars'>
                <View className='hm-bar green' style={{ width: pct(weekly.counts.green) + '%' }} />
                <View className='hm-bar yellow' style={{ width: pct(weekly.counts.yellow) + '%' }} />
                <View className='hm-bar red' style={{ width: pct(weekly.counts.red) + '%' }} />
              </View>
              <View className='hm-report-legend'>
                <Text>🟢 {weekly.counts.green}</Text>
                <Text>🟡 {weekly.counts.yellow}</Text>
                <Text>🔴 {weekly.counts.red}</Text>
              </View>
            </View>
          )}

          <View className='hm-section-row'>
            <Text className='hm-section-title'>健康提醒</Text>
            <Text className='hm-more' onClick={() => setShowAdd(true)}>＋ 添加</Text>
          </View>

          {reminders.length === 0 && (
            <View className='hm-empty-mini'>
              <Text>还没有健康提醒，添加疫苗 / 驱虫 / 体检计划，到期前会提醒你</Text>
            </View>
          )}

          {reminders.map((r) => {
            const st = reminderStatus(r)
            const meta = REMINDER_META[r.type] || REMINDER_META['疫苗']
            return (
              <View key={r.id} className={'hm-reminder ' + st.cls}>
                <Text className='hm-reminder-icon'>{meta.icon}</Text>
                <View className='hm-reminder-main'>
                  <Text className='hm-reminder-name'>{r.name}</Text>
                  <Text className='hm-reminder-meta'>上次 {r.last_date} · 每 {r.period_days} 天</Text>
                </View>
                <Text className={'hm-reminder-status ' + st.cls}>{st.text}</Text>
                <Text className='hm-reminder-del' onClick={() => onDelReminder(r)}>✕</Text>
              </View>
            )
          })}

          <View className='hm-section-row'>
            <Text className='hm-section-title'>喂食记录</Text>
            <Text className='hm-more' onClick={() => Taro.navigateTo({ url: '/pages/console/index?id=' + petId })}>去记饭 ›</Text>
          </View>

          <View className='mh-range-row'>
            {RANGES.map((r) => (
              <Text key={r} className={'mh-pill' + (range === r ? ' on' : '')} onClick={() => setRange(r)}>{r}</Text>
            ))}
          </View>

          {groups.length === 0 && (
            <View className='mh-card mh-empty'>
              <Text className='paw'>🍽️</Text>
              <Text className='title'>还没有喂食记录</Text>
              <Text className='desc'>去操作台选点吃的记饭，或做一次安检分析，记录就会出现在这里</Text>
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
                      {h.kind === 'feeding' && <Text className='mh-info-chip'>📝 手动记饭</Text>}
                    </View>
                    <View className='mh-record-summary'>{summary(h.results)}</View>
                    <View className='mh-record-time'>{fmtTime(h.checked_at)}</View>
                  </View>
                )
              })}
            </View>
          ))}
        </View>
      )}

      {replay && (
        <ResultSheet record={replay} pet={pet} foodMap={foodMap} onClose={() => setReplay(null)} />
      )}

      {showReport && weekly && (
        <View className='hm-mask' onClick={() => setShowReport(false)}>
          <View className='hm-sheet' onClick={(e) => e.stopPropagation()}>
            <View className='hm-sheet-title'>📊 本周营养报告</View>
            <View className='hm-sheet-sub'>{pet ? pet.name + ' · ' : ''}{fmtDate(new Date().toISOString())} 起</View>
            <View className='hm-sheet-stats'>
              <View className='hm-sheet-stat'><Text className='num'>{weekly.times}</Text><Text className='label'>次喂食</Text></View>
              <View className='hm-sheet-stat'><Text className='num'>{weekly.kinds}</Text><Text className='label'>种食物</Text></View>
              <View className='hm-sheet-stat'><Text className='num'>{weekly.total}</Text><Text className='label'>项结论</Text></View>
            </View>
            <View className='hm-sheet-sec-title'>红黄绿占比</View>
            <View className='hm-report-bars big'>
              <View className='hm-bar green' style={{ width: pct(weekly.counts.green) + '%' }} />
              <View className='hm-bar yellow' style={{ width: pct(weekly.counts.yellow) + '%' }} />
              <View className='hm-bar red' style={{ width: pct(weekly.counts.red) + '%' }} />
            </View>
            {weekly.topFoods.length > 0 && (
              <>
                <View className='hm-sheet-sec-title'>吃得最多的食物</View>
                <View className='hm-sheet-chips'>
                  {weekly.topFoods.map((n) => (
                    <Text key={n} className='hm-sheet-chip'>{(foodMap[n] || '') + ' ' + n}</Text>
                  ))}
                </View>
              </>
            )}
            {weekly.risky.length > 0 && (
              <>
                <View className='hm-sheet-sec-title warn'>需要留意的食物</View>
                <View className='hm-sheet-chips'>
                  {weekly.risky.map((n) => (
                    <Text key={n} className='hm-sheet-chip warn'>{n}</Text>
                  ))}
                </View>
              </>
            )}
            <View className='hm-sheet-tip'>每周自动生成 · 数据来自安检分析与记饭记录</View>
            <View className='hm-sheet-done' onClick={() => setShowReport(false)}>知道了</View>
          </View>
        </View>
      )}

      {showAdd && (
        <View className='hm-mask' onClick={() => setShowAdd(false)}>
          <View className='hm-sheet' onClick={(e) => e.stopPropagation()}>
            <View className='hm-sheet-title'>添加健康提醒</View>
            <View className='hm-rem-type-row'>
              {Object.keys(REMINDER_META).map((t) => (
                <Text key={t} className={'hm-rem-type' + (remForm.type === t ? ' on' : '')} onClick={() => setRemForm((s) => ({ ...s, type: t }))}>
                  {REMINDER_META[t].icon} {t}
                </Text>
              ))}
            </View>
            <Input
              className='hm-input'
              placeholder='名称，如：狂犬疫苗 / 体内驱虫'
              value={remForm.name}
              maxlength={30}
              onInput={(e) => setRemForm((s) => ({ ...s, name: e.detail.value }))}
            />
            <View className='hm-input-row'>
              <Picker mode='date' value={remForm.lastDate} onChange={(e) => setRemForm((s) => ({ ...s, lastDate: e.detail.value }))}>
                <View className='hm-input picker'>上次日期：{remForm.lastDate} ▾</View>
              </Picker>
              <Input
                className='hm-input period'
                type='number'
                placeholder='周期(天)'
                value={remForm.periodDays}
                maxlength={4}
                onInput={(e) => setRemForm((s) => ({ ...s, periodDays: e.detail.value }))}
              />
            </View>
            <Button className='hm-sheet-done primary' loading={savingRem} onClick={onSaveReminder}>保存提醒</Button>
            <View className='hm-sheet-cancel' onClick={() => setShowAdd(false)}>取消</View>
          </View>
        </View>
      )}
    </View>
  )
}
