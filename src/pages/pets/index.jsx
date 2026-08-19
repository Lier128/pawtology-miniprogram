import { useCallback, useEffect, useRef, useState } from 'react'
import { View, Text, Image, Button } from '@tarojs/components'
import Taro, { useDidShow, useShareAppMessage, useShareTimeline } from '@tarojs/taro'
import { deletePet, getDashboard, getFoods, getHistory, getPets, getReminders } from '../../lib/api'
import { ensureLogin, getUser } from '../../lib/auth'
import ResultSheet from '../../components/ResultSheet'
import ShareSheet from '../../components/ShareSheet'
import WxacodeModal from '../../components/WxacodeModal'
import UpdateDialog from '../../components/UpdateDialog'
import SkeletonList from '../../components/SkeletonList'
import BrandModal from '../../components/BrandModal'
import { shareOf, SHARE_TITLE } from '../../lib/share'
import { hasPendingUpdate, shouldShowReleaseNotes } from '../../lib/update'
import catAvatar from '../../assets/cat-avatar.png'
import dogAvatar from '../../assets/dog-avatar.png'
import './index.scss'

const summary = (results = {}) => {
  const g = Array.isArray(results.green) ? results.green.length : 0
  const y = Array.isArray(results.yellow) ? results.yellow.length : 0
  const r = Array.isArray(results.red) ? results.red.length : 0
  return { g, y, r }
}

const pad = (n) => (n < 10 ? '0' + n : '' + n)

const timeText = (iso) => {
  const d = new Date(iso)
  const now = new Date()
  const sameDay = d.toDateString() === now.toDateString()
  const hm = pad(d.getHours()) + ':' + pad(d.getMinutes())
  if (sameDay) return '今天 ' + hm
  return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm
}

const notReady = () => {
  Taro.showToast({ title: '该页面开发中', icon: 'none' })
}

const goNewPet = () => {
  Taro.navigateTo({ url: '/pages/pet-form/index' })
}

const avatarOf = (type) => (type === '狗' ? dogAvatar : catAvatar)

const ageText = (a) => {
  if (a === null || a === undefined || a === '') return '年龄未知'
  const t = String(a).trim()
  if (t === '未知') return '年龄未知'
  return /^\d+(\.\d+)?$/.test(t) ? t + '岁' : t
}

export default function PetList () {
  const [pets, setPets] = useState([])
  const [recent, setRecent] = useState([])
  const [recentPetId, setRecentPetId] = useState(null)
  const [foodMap, setFoodMap] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [heroAvatar, setHeroAvatar] = useState(Math.random() < 0.5 ? dogAvatar : catAvatar)
  const [replay, setReplay] = useState(null)
  const [expanded, setExpanded] = useState(false)
  const [showShare, setShowShare] = useState(false)
  const [showCode, setShowCode] = useState(false)
  const [showUpdate, setShowUpdate] = useState(false)
  const [updatePending, setUpdatePending] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [remindMap, setRemindMap] = useState({})
  const loadedRef = useRef(false)

  useShareAppMessage(() => shareOf('我在用它食日记给毛孩子查饭，你也来试试', '/pages/pets/index'))
  useShareTimeline(() => ({ title: SHARE_TITLE, query: 'from=timeline' }))

  useEffect(() => {
    if (!showUpdate) return
    const timer = setInterval(() => {
      if (hasPendingUpdate()) {
        setUpdatePending(true)
        clearInterval(timer)
      }
    }, 1000)
    const stopper = setTimeout(() => clearInterval(timer), 60000)
    return () => {
      clearInterval(timer)
      clearTimeout(stopper)
    }
  }, [showUpdate])

  const load = useCallback(async () => {
    await ensureLogin()
    // 已有数据时静默刷新，不再显示加载转圈
    if (!loadedRef.current) {
      setLoading(true)
      setError('')
    }
    try {
      const dash = await getDashboard()
      let list = []
      let withHistory = []
      if (dash) {
        // 云模式：合并接口一次返回全部
        const fm = {}
        ;(dash.foods || []).forEach((f) => { fm[f.name] = f.emoji })
        setFoodMap(fm)
        list = dash.pets || []
        setPets(list)
        if (list.length === 0) {
          setRecentPetId(null)
          setRecent([])
          setRemindMap({})
          return
        }
        const rem = {}
        list.forEach((p) => {
          const rows = (dash.remindersMap && dash.remindersMap[p.id]) || []
          const soon = rows.filter((r) => {
            const last = new Date(r.last_date + 'T00:00:00')
            const next = new Date(last.getTime() + r.period_days * 86400000)
            return (next - new Date()) / 86400000 <= 7
          }).length
          if (soon > 0) rem[p.id] = soon
        })
        setRemindMap(rem)
        withHistory = list.map((p) => ({ petId: p.id, history: (dash.historyMap && dash.historyMap[p.id]) || [] }))
      } else {
        // 游客模式：保持原有分散请求
        const [foods, pets] = await Promise.all([getFoods().catch(() => []), getPets()])
        const fm = {}
        foods.forEach((f) => { fm[f.name] = f.emoji })
        setFoodMap(fm)
        list = pets
        setPets(list)
        if (list.length === 0) {
          setRecentPetId(null)
          setRecent([])
          setRemindMap({})
          return
        }
        const rem = {}
        await Promise.all(list.map(async (p) => {
          try {
            const rows = await getReminders(p.id)
            const soon = (rows || []).filter((r) => {
              const last = new Date(r.last_date + 'T00:00:00')
              const next = new Date(last.getTime() + r.period_days * 86400000)
              return (next - new Date()) / 86400000 <= 7
            }).length
            if (soon > 0) rem[p.id] = soon
          } catch (e) {}
        }))
        setRemindMap(rem)
        withHistory = await Promise.all(
          list.map(async (p) => ({ petId: p.id, history: await getHistory(p.id, 10).catch(() => []) }))
        )
      }
      const hasRecords = withHistory.filter((r) => r.history.length > 0)
      if (hasRecords.length > 0) {
        const latest = hasRecords.reduce((a, b) =>
          new Date(b.history[0].checked_at) > new Date(a.history[0].checked_at) ? b : a
        )
        setRecentPetId(latest.petId)
        setRecent(latest.history.slice(0, 3))
      } else {
        setRecentPetId(list[0].id)
        setRecent([])
      }
    } catch {
      if (!loadedRef.current) setError('加载失败，请检查网络后重试')
    } finally {
      loadedRef.current = true
      setLoading(false)
    }
  }, [])

  useDidShow(() => { load(); setHeroAvatar(Math.random() < 0.5 ? dogAvatar : catAvatar) })
  useDidShow(() => {
    if (shouldShowReleaseNotes()) setShowUpdate(true)
  })

  const currentPet = pets.find((p) => p.id === recentPetId) || pets[0] || null
  const totalChecks = recent.reduce((n, h) => n + (Array.isArray(h.food_names) ? h.food_names.length : 0), 0)
  const safeCount = recent.reduce((n, h) => n + (Array.isArray(h.results && h.results.green) ? h.results.green.length : 0), 0)

  const showMenu = (pet) => {
    Taro.showActionSheet({
      itemList: ['编辑', '删除'],
      itemColor: '#125656',
      success: async (res) => {
        if (res.tapIndex === 0) {
          Taro.navigateTo({ url: '/pages/pet-form/index?id=' + pet.id })
          return
        }
        if (res.tapIndex === 1) {
          setDeleteTarget(pet)
          return
        }
      }
    })
  }

  const doDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deletePet(deleteTarget.id)
      const next = pets.filter((p) => p.id !== deleteTarget.id)
      setPets(next)
      if (recentPetId === deleteTarget.id) {
        if (next.length > 0) {
          const history = await getHistory(next[0].id).catch(() => [])
          setRecentPetId(next[0].id)
          setRecent(history.slice(0, 3))
        } else {
          setRecentPetId(null)
          setRecent([])
        }
      }
      Taro.showToast({ title: '已删除', icon: 'success' })
    } catch {
      Taro.showToast({ title: '删除失败', icon: 'none' })
    } finally {
      setDeleting(false)
      setDeleteTarget(null)
    }
  }

  const needPet = (msg) => {
    if (currentPet) return true
    Taro.showToast({ title: msg || '请先添加毛孩子档案', icon: 'none' })
    return false
  }

  const goConsole = () => {
    if (!needPet()) return
    Taro.navigateTo({ url: '/pages/console/index?id=' + currentPet.id })
  }

  const goHistory = () => { if (needPet()) Taro.navigateTo({ url: '/pages/history/index?id=' + currentPet.id }) }
  const goPhoto = () => { if (needPet()) Taro.navigateTo({ url: '/pages/photo/index?id=' + currentPet.id }) }
  const goFoods = () => { Taro.navigateTo({ url: '/pages/foods/index' }) }
  const goMoments = () => { Taro.navigateTo({ url: '/pages/moments/index' }) }
  const goMilestones = () => { if (needPet('请先添加毛孩子档案')) Taro.navigateTo({ url: '/pages/milestones/index?id=' + currentPet.id }) }
  const goProfile = () => { Taro.navigateTo({ url: '/pages/profile/index' }) }

  const renderPet = (p) => (
    <View key={p.id} className='mh-card mh-pet-card' onClick={goConsole} onLongPress={() => showMenu(p)}>
      <View className='mh-pet-left'>
        {p.avatar_url
          ? <Image className='mh-avatar' src={p.avatar_url} mode='aspectFill' />
          : <Image className='mh-avatar mh-avatar-line' src={avatarOf(p.type)} mode='aspectFit' />}
        {remindMap[p.id] > 0 && (
          <View className='mh-remind-badge'>
            <Text className='mh-remind-dot'>⚠️</Text>
            <Text className='mh-remind-num'>{remindMap[p.id]}</Text>
          </View>
        )}
      </View>
      <View className='mh-pet-main'>
        <View className='mh-pet-name-row'>
          <Text className='mh-pet-name'>{p.name}</Text>
          <Text className='mh-info-chip'>{p.type === '狗' ? '🐶 狗' : '🐱 猫'}</Text>
        </View>
        <View className='mh-pet-meta'>{p.breed} · {p.weight}kg</View>
        <View className='mh-chip-row'>
          <Text className='mh-info-chip'>🎂 {ageText(p.age)}</Text>
          <Text className='mh-info-chip'>⚧ {p.gender || '未设置'}</Text>
          <Text className='mh-info-chip'>⚖️ {p.weight}kg</Text>
        </View>
        {(Array.isArray(p.diseases) && p.diseases.length > 0) || (Array.isArray(p.personality) && p.personality.length > 0) ? (
          <View className='mh-chip-row'>
            {Array.isArray(p.diseases) && p.diseases.filter((d) => d !== '健康没毛病').slice(0, 3).map((d) => (
              <Text key={d} className='mh-info-chip warm'>🩺 {d}</Text>
            ))}
            {Array.isArray(p.personality) && p.personality.slice(0, 3).map((t) => (
              <Text key={t} className='mh-info-chip'>🎭 {t}</Text>
            ))}
          </View>
        ) : null}
      </View>
      <View
        className='mh-pet-edit'
        onClick={(e) => {
          e.stopPropagation()
          Taro.navigateTo({ url: '/pages/pet-form/index?id=' + p.id })
        }}
      >✎</View>
    </View>
  )

  const user = getUser()
  const greeting = user && user.nickname ? user.nickname : '毛孩子家长'
  const heroSrc = (user && user.avatar) || heroAvatar

  return (
    <View className='mh-page'>
      <View className='mh-hero'>
        <View className='mh-hero-share' onClick={() => setShowShare(true)}>分享</View>
        <Image className='mh-hero-avatar' src={heroSrc} mode='aspectFill' />
        <View className='mh-hero-greet'>Hi，{greeting}</View>
        <View className='mh-hero-sub'>愿每一天都和毛孩子更亲近</View>
      </View>

      <View className='mh-body'>
        <View>
          <View className='mh-section-title'>快捷服务</View>
          <View className='mh-grid2'>
              <View className='mh-quick orange' onClick={goConsole}>
                <Text className='tile'>🍽️</Text>
                <View className='mh-quick-txt'>
                  <Text className='name'>安检操作台</Text>
                  <Text className='desc'>给毛孩子查食物</Text>
                </View>
              </View>
              <View className='mh-quick peach' onClick={goHistory}>
                <Text className='tile'>📋</Text>
                <View className='mh-quick-txt'>
                  <Text className='name'>健康档案</Text>
                  <Text className='desc'>查看安检记录</Text>
                </View>
              </View>
              <View className='mh-quick mint' onClick={goFoods}>
                <Text className='tile'>🗂️</Text>
                <View className='mh-quick-txt'>
                  <Text className='name'>食物库</Text>
                  <Text className='desc'>查食物和常用药品</Text>
                </View>
              </View>
              <View className='mh-quick mint' onClick={goPhoto}>
                <Text className='tile'>📷</Text>
                <View className='mh-quick-txt'>
                  <Text className='name'>拍照分析</Text>
                  <Text className='desc'>拍顿饭看看</Text>
                </View>
              </View>
              <View className='mh-quick cream' onClick={goProfile}>
                <Text className='tile'>👤</Text>
                <View className='mh-quick-txt'>
                  <Text className='name'>个人信息</Text>
                  <Text className='desc'>我的昵称</Text>
                </View>
              </View>
              <View className='mh-quick mint' onClick={goNewPet}>
                <Text className='tile'>🐾</Text>
                <View className='mh-quick-txt'>
                  <Text className='name'>新建档案</Text>
                  <Text className='desc'>再添一位宝贝</Text>
                </View>
              </View>
              <View className='mh-quick peach' onClick={goMoments}>
                <Text className='tile'>💬</Text>
                <View className='mh-quick-txt'>
                  <Text className='name'>宠物动态</Text>
                  <Text className='desc'>分享毛孩子日常</Text>
                </View>
              </View>
              <View className='mh-quick cream' onClick={goMilestones}>
                <Text className='tile'>📖</Text>
                <View className='mh-quick-txt'>
                  <Text className='name'>宠物大事</Text>
                  <Text className='desc'>记录值得纪念的瞬间</Text>
                </View>
              </View>
            </View>
        </View>

        <View className='mh-section-title'>我的宝贝</View>
        <View className='mh-hero-stats mh-stats-inline'>
          <Text className='mh-stat'><Text className='num'>{pets.length}</Text> 只宝贝</Text>
          <Text className='mh-stat'><Text className='num'>{totalChecks}</Text> 次安检</Text>
          <Text className='mh-stat'><Text className='num'>{safeCount}</Text> 项安全</Text>
        </View>

        {loading && <SkeletonList rows={3} />}
        {error && (
          <View className='mh-card mh-empty'>
            <Text>{error}</Text>
            <Button className='mh-btn-mini' onClick={load}>重试</Button>
          </View>
        )}

        {!loading && !error && pets.length === 0 && (
          <View className='mh-card mh-empty'>
            <Text className='paw'>🐾</Text>
            <Text className='title'>还没有毛孩子档案</Text>
            <Text className='desc'>三步开始：① 建一个档案 ② 选想喂的食物 ③ 看营养师结论</Text>
            <Button className='mh-btn-primary' onClick={goNewPet}>+ 新建档案</Button>
          </View>
        )}

        {pets.slice(0, 3).map(renderPet)}

        {pets.length > 3 && (
          <View
            className={'mh-collapse' + (expanded ? ' open' : '')}
            style={{ maxHeight: expanded ? ((pets.length - 3) * 150) + 'px' : '0px' }}
          >
            {pets.slice(3).map(renderPet)}
          </View>
        )}

        {pets.length > 3 && (
          <View className='mh-collapse-btn' onClick={() => setExpanded((v) => !v)}>
            <Text className='mh-collapse-label'>{expanded ? '收起' : '展开全部'}</Text>
            {!expanded && <Text className='mh-collapse-count'>还有 {pets.length - 3} 只</Text>}
            <Text className={'mh-collapse-arrow' + (expanded ? ' up' : '')}>▾</Text>
          </View>
        )}

        {currentPet && (
          <View>
            <View className='mh-section-row'>
              <Text className='mh-section-title'>最近安检</Text>
              <Text className='mh-more' onClick={goHistory}>查看全部 ›</Text>
            </View>
            {recent.length === 0 && (
              <View className='mh-card mh-empty-mini'>
                还没有{currentPet.name}的安检记录，去操作台选点吃的吧
              </View>
            )}
            {recent.map((h) => {
              const s = summary(h.results)
              const foodNames = Array.isArray(h.food_names) ? h.food_names : []
              return (
                <View key={h.id} className='mh-card mh-recent' onClick={() => setReplay(h)}>
                  <View className='mh-recent-left'>
                    <View className='mh-recent-emoji'>{foodMap[foodNames[0]] || '🍽️'}</View>
                    <View className='mh-recent-count'>{foodNames.length} 项</View>
                  </View>
                  <View className='mh-recent-main'>
                    <View className='mh-recent-food'>
                      {foodNames.map((n) => (foodMap[n] || '') + n).join('、')}
                      {h.kind === 'photo' && <Text className='mh-info-chip'>📷 拍照</Text>}
                    </View>
                    <View className='mh-chip-row'>
                      <Text className='mh-badge green'>🟢 {s.g}</Text>
                      <Text className='mh-badge yellow'>🟡 {s.y}</Text>
                      <Text className='mh-badge red'>🔴 {s.r}</Text>
                    </View>
                    <View className='mh-recent-time'>{timeText(h.checked_at)}</View>
                  </View>
                </View>
              )
            })}
          </View>
        )}
      </View>

      {replay && (
        <ResultSheet record={replay} pet={currentPet} foodMap={foodMap} onClose={() => setReplay(null)} />
      )}

      <ShareSheet
        visible={showShare}
        onClose={() => setShowShare(false)}
        onOpenCode={() => { setShowShare(false); setShowCode(true) }}
      />
      <WxacodeModal visible={showCode} onClose={() => setShowCode(false)} />
      <UpdateDialog visible={showUpdate} pending={updatePending} onClose={() => setShowUpdate(false)} />
      <BrandModal
        visible={!!deleteTarget}
        icon='🗑️'
        title='删除档案'
        content={deleteTarget ? ('确定删除「' + deleteTarget.name + '」吗？它的安检记录也会一并删除，无法恢复。') : ''}
        confirmText='删除'
        tone='danger'
        loading={deleting}
        onConfirm={doDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </View>
  )
}
