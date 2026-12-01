import { useCallback, useEffect, useRef, useState } from 'react'
import { View, Text, ScrollView, Input, Picker, Button } from '@tarojs/components'
import Taro, { useDidShow, useShareAppMessage } from '@tarojs/taro'
import { addReminder, completeReminder, deleteReminder, getFoods, getHistory, getMyCircles, getPets, getReminders, setReminderNotify } from '../../lib/api'
import { filterHistoryByRange, groupHistoryByDay } from '../../lib/history'
import { LEVEL_META } from '../../lib/levels'
import ResultSheet from '../../components/ResultSheet'
import SkeletonList from '../../components/SkeletonList'
import BrandModal from '../../components/BrandModal'
import PostEditor from '../../components/PostEditor'
import { shareOf } from '../../lib/share'
import { REMIND_TMPL_ID } from '../../config/env'
import './index.scss'

const RANGES = ['近7天', '近30天', '全部']

const REMINDER_META = {
  疫苗: { icon: '💉', color: '#187373' },
  驱虫: { icon: '🪱', color: '#9A5B0C' },
  体检: { icon: '🏥', color: '#C42B2B' }
}

// 结论词统一取自 lib/levels.js（评审 P2-1）：🟢可以吃 / 🟡要谨慎 / 🔴不能吃
const summary = (results = {}) => {
  const count = (k) => (Array.isArray(results[k]) ? results[k].length : 0)
  return '🟢' + count('green') + '项' + LEVEL_META.green.short +
    '，🟡' + count('yellow') + '项' + LEVEL_META.yellow.short +
    '，🔴' + count('red') + '项' + LEVEL_META.red.short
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
  if (diff === 0) return { cls: 'soon', text: '今天到期' }
  if (diff <= 7) return { cls: 'soon', text: '还有 ' + diff + ' 天' }
  return { cls: 'ok', text: '还有 ' + diff + ' 天' }
}

// 下次到期日 = last_date + period_days（YYYY-MM-DD，本地时区）
const nextDateOf = (r) => {
  const last = new Date(r.last_date + 'T00:00:00')
  const next = new Date(last.getTime() + (r.period_days || 0) * 86400000)
  return next.getFullYear() + '-' + pad(next.getMonth() + 1) + '-' + pad(next.getDate())
}

// 打卡后值得顺手记到「宠物大事」的提醒类型
const CHECKIN_TYPES = ['疫苗', '体检']

// 微信订阅消息（渐进增强）：返回 true = 用户本次点了「同意」；
// 模板未配置 / 接口不存在 / 用户拒绝 / 异常 一律返回 false（静默降级，不弹窗、不写库、不阻塞）
const requestSubscribeMessageIfPossible = async () => {
  try {
    if (!REMIND_TMPL_ID) return false
    if (typeof Taro.requestSubscribeMessage !== 'function') return false
    const res = await Taro.requestSubscribeMessage({ tmplIds: [REMIND_TMPL_ID] })
    return !!(res && res[REMIND_TMPL_ID] === 'accept')
  } catch (e) {
    return false
  }
}

// 用户同意订阅后把 notify_enabled 写回后端（否则定时推送扫不到人）；
// 未就绪/游客模式/网络失败都静默，绝不影响打卡或新增的结果
const markReminderNotify = async (id) => {
  try {
    if (!id) return
    if (typeof setReminderNotify !== 'function') return
    await setReminderNotify(id, true)
  } catch (e) {}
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
  const [deleteReminderTarget, setDeleteReminderTarget] = useState(null)
  const [deletingRem, setDeletingRem] = useState(false)
  const [checkingId, setCheckingId] = useState('')
  const [checkinBanner, setCheckinBanner] = useState(null)
  const [editTarget, setEditTarget] = useState(null)
  const [editDate, setEditDate] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)
  const [circleLoading, setCircleLoading] = useState(false)
  const [circlePicker, setCirclePicker] = useState({ visible: false, list: [], picked: '' })
  const [shareCircleId, setShareCircleId] = useState('')
  const [shareContent, setShareContent] = useState('')
  const [showPostEditor, setShowPostEditor] = useState(false)
  const [remForm, setRemForm] = useState({ type: '疫苗', name: '', periodDays: '30', lastDate: todayStr() })
  const loadedRef = useRef(false)
  const loadSeq = useRef(0)
  const bannerTimerRef = useRef(null)
  const sheetLockRef = useRef(0)
  const checkingRef = useRef('')
  const reportOpenRef = useRef(false)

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

  // 卸载时清掉横幅定时器
  useEffect(() => () => {
    if (bannerTimerRef.current) {
      clearTimeout(bannerTimerRef.current)
      bannerTimerRef.current = null
    }
  }, [])

  // 记录周报弹层是否还开着（分享取圈子是异步的，弹层被关掉就不再打扰用户）
  useEffect(() => { reportOpenRef.current = showReport }, [showReport])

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

  const onDelReminder = (r) => {
    setDeleteReminderTarget(r)
  }

  const doDeleteReminder = async () => {
    const r = deleteReminderTarget
    if (!r) return
    setDeletingRem(true)
    try {
      await deleteReminder(r.id)
      setReminders((list) => list.filter((x) => x.id !== r.id))
      Taro.showToast({ title: '已删除', icon: 'success' })
    } catch {
      Taro.showToast({ title: '删除失败', icon: 'none' })
    } finally {
      setDeletingRem(false)
      setDeleteReminderTarget(null)
    }
  }

  // 提醒卡片：点卡片/长按弹「删除、编辑」；删除仍走既有 BrandModal
  const onReminderMore = async (r) => {
    const now = Date.now()
    // 长按后 WeChat 仍可能补一次 tap，加锁避免弹两次
    if (now - sheetLockRef.current < 700) return
    sheetLockRef.current = now
    let tapIndex = -1
    try {
      const res = await Taro.showActionSheet({ itemList: ['编辑到期日', '删除提醒'] })
      tapIndex = res && typeof res.tapIndex === 'number' ? res.tapIndex : -1
    } catch (e) {
      return
    }
    if (tapIndex === 1) onDelReminder(r)
    else if (tapIndex === 0) openEditDate(r)
  }

  const openEditDate = (r) => {
    setEditTarget(r)
    setEditDate(r.last_date || todayStr())
  }

  // 编辑到期日 = 改「上次完成日期」（底层复用 completeReminder(id, lastDate)）
  const onSaveEditDate = async () => {
    const r = editTarget
    if (!r || savingEdit) return
    if (!editDate) {
      Taro.showToast({ title: '先选个日期', icon: 'none' })
      return
    }
    setSavingEdit(true)
    try {
      if (typeof completeReminder !== 'function') throw new Error('completeReminder unavailable')
      await completeReminder(r.id, editDate)
      setReminders((list) => list.map((x) => (x.id === r.id ? { ...x, last_date: editDate } : x)))
      Taro.showToast({ title: '已更新，下次到期：' + nextDateOf({ ...r, last_date: editDate }), icon: 'none', duration: 2200 })
      setEditTarget(null)
    } catch (e) {
      Taro.showToast({ title: '保存失败，请稍后再试', icon: 'none' })
    } finally {
      setSavingEdit(false)
    }
  }

  const clearCheckinBanner = () => {
    if (bannerTimerRef.current) {
      clearTimeout(bannerTimerRef.current)
      bannerTimerRef.current = null
    }
    setCheckinBanner(null)
  }

  const showCheckinBanner = (name) => {
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current)
    setCheckinBanner({ name })
    bannerTimerRef.current = setTimeout(() => {
      bannerTimerRef.current = null
      setCheckinBanner(null)
    }, 5000)
  }

  const onCheckIn = async (r) => {
    if (checkingRef.current) return
    checkingRef.current = r.id
    const today = todayStr()
    setCheckingId(r.id)
    // 微信要求 requestSubscribeMessage 在点击回调里同步发起（等网络 await 后再调会被拒），
    // 所以先拿 Promise，等打卡成功后再取结果决定要不要回写 notify_enabled
    const subscribePromise = requestSubscribeMessageIfPossible()
    try {
      // 数据层 completeReminder 未就绪时走失败兜底，不阻塞页面
      if (typeof completeReminder !== 'function') throw new Error('completeReminder unavailable')
      await completeReminder(r.id, today)
      setReminders((list) => list.map((x) => (x.id === r.id ? { ...x, last_date: today } : x)))
      Taro.showToast({ title: '已打卡，下次到期：' + nextDateOf({ ...r, last_date: today }), icon: 'none', duration: 2200 })
      if (CHECKIN_TYPES.includes(r.type)) showCheckinBanner(r.name)
      // toast/横幅已经在上面发出；这里只是收订阅结果，同意才回写，失败静默
      const accepted = await subscribePromise
      if (accepted) await markReminderNotify(r.id)
    } catch (e) {
      Taro.showToast({ title: '打卡失败，请稍后再试', icon: 'none' })
    } finally {
      checkingRef.current = ''
      setCheckingId('')
    }
  }

  // 打卡横幅「去记录」：带 prefillTitle / prefillDate 进宠物大事
  const goMilestoneFromBanner = () => {
    const name = checkinBanner ? checkinBanner.name : ''
    clearCheckinBanner()
    Taro.navigateTo({
      url: '/pages/milestones/index?id=' + petId + '&prefillTitle=' + encodeURIComponent('打完' + name) + '&prefillDate=' + todayStr()
    })
  }

  const closeReport = () => {
    setShowReport(false)
    setCirclePicker({ visible: false, list: [], picked: '' })
  }

  const openPostEditor = (circle) => {
    if (!weekly) return
    const name = pet && pet.name ? pet.name : '毛孩子'
    const content = '我家' + name + '本周吃了 ' + weekly.kinds + ' 种食物、' + weekly.times + ' 次喂食，' +
      (weekly.risky.length > 0 ? '有 ' + weekly.risky.length + ' 项要留意' : '全部放心吃') + '！🐾'
    setCirclePicker({ visible: false, list: [], picked: '' })
    setShareCircleId(circle.id)
    setShareContent(content)
    setShowPostEditor(true)
  }

  const onShareToCircle = async () => {
    if (!weekly || circleLoading) return
    setCircleLoading(true)
    let list = []
    try {
      const res = await getMyCircles()
      list = Array.isArray(res) ? res : []
    } catch (e) {
      list = []
    }
    setCircleLoading(false)
    // 等圈子列表期间周报弹层被用户关掉了，就静默放弃
    if (!reportOpenRef.current) return
    if (list.length === 0) {
      Taro.showToast({ title: '先去萌小圈建个圈子吧', icon: 'none' })
      return
    }
    if (list.length === 1) {
      openPostEditor(list[0])
      return
    }
    setCirclePicker({ visible: true, list, picked: list[0].id })
  }

  const onConfirmCircle = () => {
    const c = circlePicker.list.find((x) => x.id === circlePicker.picked)
    if (!c) {
      Taro.showToast({ title: '先选一个圈子', icon: 'none' })
      return
    }
    openPostEditor(c)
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
    // 同打卡：订阅授权在点击回调里同步发起，结果留到保存成功后再用
    const subscribePromise = requestSubscribeMessageIfPossible()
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
      const accepted = await subscribePromise
      if (accepted && r && r.id) await markReminderNotify(r.id)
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
            const checking = checkingId === r.id
            return (
              <View
                key={r.id}
                className={'hm-reminder tap-scale ' + st.cls}
                hoverClass='tap-scale-active'
                hoverStayTime={80}
                onClick={() => onReminderMore(r)}
                onLongPress={() => onReminderMore(r)}
              >
                <Text className='hm-reminder-icon'>{meta.icon}</Text>
                <View className='hm-reminder-main'>
                  <Text className='hm-reminder-name'>{r.name}</Text>
                  <Text className='hm-reminder-meta'>上次 {r.last_date} · 每 {r.period_days} 天</Text>
                </View>
                <Text className={'hm-reminder-status ' + st.cls}>{st.text}</Text>
                <View
                  className={'hm-reminder-checkin tap-scale' + (checking ? ' loading' : '')}
                  hoverClass='tap-scale-active'
                  hoverStayTime={80}
                  onClick={(e) => { e.stopPropagation(); onCheckIn(r) }}
                  onLongPress={(e) => e.stopPropagation()}
                >
                  {checking ? '打卡中…' : '✓ 打卡'}
                </View>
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
              <Text className='desc'>去操作台选点吃的记饭，或做一次安检，记录就会出现在这里</Text>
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
                      {h.kind === 'ingredients' && <Text className='mh-info-chip'>🏷️ 配料表</Text>}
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
        <ResultSheet
          record={replay}
          pet={pet}
          foodMap={foodMap}
          onClose={() => setReplay(null)}
          onGoCheck={(rec) => Taro.navigateTo({ url: '/pages/console/index?id=' + petId + '&names=' + encodeURIComponent((rec && rec.food_names ? rec.food_names : []).join(',')) })}
        />
      )}

      {showReport && weekly && (
        <View className='hm-mask' onClick={closeReport}>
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
            <View className='hm-share-btn tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={onShareToCircle}>
              {circleLoading ? '正在找圈子…' : '分享到萌小圈'}
            </View>
            <View className='hm-sheet-tip'>每周自动生成 · 数据来自安检记录和记饭记录</View>
            <View className='hm-sheet-done' onClick={closeReport}>知道了</View>
          </View>
        </View>
      )}

      {circlePicker.visible && (
        <View className='hm-picker-mask' onClick={() => setCirclePicker({ visible: false, list: [], picked: '' })}>
          <View className='hm-picker-sheet' onClick={(e) => e.stopPropagation()}>
            <View className='hm-picker-title'>发到哪个萌小圈？</View>
            <ScrollView scrollY className='hm-picker-list' style={{ height: Math.min(circlePicker.list.length * 58, 232) + 'px' }}>
              {circlePicker.list.map((c) => (
                <View
                  key={c.id}
                  className={'hm-picker-item tap-scale' + (circlePicker.picked === c.id ? ' on' : '')}
                  hoverClass='tap-scale-active'
                  hoverStayTime={80}
                  onClick={() => setCirclePicker((s) => ({ ...s, picked: c.id }))}
                >
                  <Text className='hm-picker-radio'>{circlePicker.picked === c.id ? '●' : '○'}</Text>
                  <Text className='hm-picker-name'>{c.name}</Text>
                </View>
              ))}
            </ScrollView>
            <View className='hm-picker-confirm tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={onConfirmCircle}>去发帖</View>
            <View className='hm-picker-cancel' onClick={() => setCirclePicker({ visible: false, list: [], picked: '' })}>取消</View>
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
            <Button className='hm-sheet-done primary tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} loading={savingRem} onClick={onSaveReminder}>保存提醒</Button>
            <View className='hm-sheet-cancel' onClick={() => setShowAdd(false)}>取消</View>
          </View>
        </View>
      )}

      {editTarget && (
        <View className='hm-mask' onClick={() => setEditTarget(null)}>
          <View className='hm-sheet' onClick={(e) => e.stopPropagation()}>
            <View className='hm-sheet-title'>编辑「{editTarget.name}」</View>
            <View className='hm-sheet-sub'>改一下上次完成日期，保存后按每 {editTarget.period_days} 天重新推算下次到期</View>
            <Picker mode='date' value={editDate} onChange={(e) => setEditDate(e.detail.value)}>
              <View className='hm-input picker'>上次日期：{editDate} ▾</View>
            </Picker>
            <Button className='hm-sheet-done primary tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} loading={savingEdit} onClick={onSaveEditDate}>保存</Button>
            <View className='hm-sheet-cancel' onClick={() => setEditTarget(null)}>取消</View>
          </View>
        </View>
      )}

      <BrandModal
        visible={!!deleteReminderTarget}
        icon='🗑️'
        title='删除提醒'
        content={deleteReminderTarget ? '确定删除「' + deleteReminderTarget.name + '」提醒吗？' : ''}
        confirmText='删除'
        tone='danger'
        loading={deletingRem}
        onConfirm={doDeleteReminder}
        onCancel={() => setDeleteReminderTarget(null)}
      />

      {checkinBanner && (
        <View className='hm-banner'>
          <Text className='hm-banner-text'>完成「{checkinBanner.name}」啦，顺手记到宠物大事？</Text>
          <View className='hm-banner-btn tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={goMilestoneFromBanner}>去记录</View>
          <Text className='hm-banner-x' onClick={clearCheckinBanner}>✕</Text>
        </View>
      )}

      <PostEditor
        visible={showPostEditor}
        circleId={shareCircleId}
        initialContent={shareContent}
        placeholder='和圈友分享这周的好胃口…'
        onClose={() => setShowPostEditor(false)}
        onSuccess={() => { setShowPostEditor(false); closeReport() }}
      />
    </View>
  )
}
