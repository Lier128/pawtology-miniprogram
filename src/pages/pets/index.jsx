import { useCallback, useEffect, useRef, useState } from 'react'
import { View, Text, Image, Button } from '@tarojs/components'
import Taro, { useDidShow, useShareAppMessage, useShareTimeline } from '@tarojs/taro'
import { deletePet, getDashboard, getFoods, getHistory, getPets, getReminders } from '../../lib/api'
import { ensureLogin, getUser, isGuest } from '../../lib/auth'
import { QUICK_PETS } from '../../lib/constants'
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

// 游客横幅被手动关闭后，本机不再显示，直到登录成功时清掉
const GUEST_BANNER_KEY = 'pawtology.guest.banner.closed'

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
  const [guestClosed, setGuestClosed] = useState(() => {
    try { return !!Taro.getStorageSync(GUEST_BANNER_KEY) } catch (e) { return false }
  })
  const [guestLogin, setGuestLogin] = useState(false)
  const loadedRef = useRef(false)

  useShareAppMessage(() => shareOf('我在用它食日记给毛孩子做食物安检，你也来试试', '/pages/pets/index'))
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

  // v1.2 M1：未建档也能先查——通用狗狗/猫咪走 console / photo 的 quick 模式（id 来自 constants.QUICK_PETS）
  const goQuickConsole = (id) => { Taro.navigateTo({ url: '/pages/console/index?id=' + id }) }
  const goQuickPhoto = (id) => { Taro.navigateTo({ url: '/pages/photo/index?id=' + id }) }

  const noPets = !loading && !error && pets.length === 0
  const showGuestBar = !loading && isGuest() && !guestClosed
  const quickItems = [
    { key: 'foods', icon: '🗂️', label: '食物库', onClick: goFoods },
    { key: 'history', icon: '📋', label: '健康档案', onClick: goHistory },
    { key: 'moments', icon: '💬', label: '萌小圈', onClick: goMoments },
    { key: 'milestones', icon: '📖', label: '宠物大事', onClick: goMilestones }
  ]

  const closeGuestBar = () => {
    setGuestClosed(true)
    try { Taro.setStorageSync(GUEST_BANNER_KEY, 1) } catch (e) {}
  }

  const loginFromGuestBar = async () => {
    if (guestLogin) return
    setGuestLogin(true)
    try {
      const ok = await ensureLogin({ force: true })
      if (!ok) {
        Taro.showToast({ title: '登录没成功，请稍后再试', icon: 'none' })
        return
      }
      try { Taro.removeStorageSync(GUEST_BANNER_KEY) } catch (e) {}
      setGuestClosed(false)
      await load()
      Taro.showToast({ title: '已登录，云端同步已开启', icon: 'none', duration: 2000 })
    } catch (e) {
      Taro.showToast({ title: '登录没成功，请稍后再试', icon: 'none' })
    } finally {
      setGuestLogin(false)
    }
  }

  const renderPet = (p) => (
    <View
      key={p.id}
      className='mh-card mh-pet-card tap-scale'
      hoverClass='tap-scale-active'
      hoverStayTime={80}
      onClick={() => Taro.navigateTo({ url: '/pages/console/index?id=' + p.id })}
      onLongPress={() => showMenu(p)}
    >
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
        <View className='mh-pet-meta'>{p.breed}</View>
        <View className='mh-chip-row'>
          <Text className='mh-info-chip'>🎂 {ageText(p.age)}</Text>
          <Text className='mh-info-chip'>⚧ {p.gender || '未设置'}</Text>
          <Text className='mh-info-chip'>⚖️ {p.weight}kg</Text>
        </View>
        {((Array.isArray(p.diseases) && p.diseases.length > 0) ||
          (Array.isArray(p.personality) && p.personality.length > 0) ||
          (Array.isArray(p.allergies) && p.allergies.length > 0)) ? (
          <View className='mh-chip-row'>
            {Array.isArray(p.diseases) && p.diseases.filter((d) => d !== '健康没毛病').slice(0, 3).map((d) => (
              <Text key={d} className='mh-info-chip warm'>🩺 {d}</Text>
            ))}
            {Array.isArray(p.personality) && p.personality.slice(0, 3).map((t) => (
              <Text key={t} className='mh-info-chip'>🎭 {t}</Text>
            ))}
            {Array.isArray(p.allergies) && p.allergies.filter((a) => a).slice(0, 2).map((a) => (
              <Text key={'allergy-' + a} className='mh-info-chip warm'>🚫 {a}</Text>
            ))}
          </View>
        ) : null}
      </View>
      <View
        className='mh-pet-edit-hit'
        onClick={(e) => {
          e.stopPropagation()
          Taro.navigateTo({ url: '/pages/pet-form/index?id=' + p.id })
        }}
      >
        <View className='mh-pet-edit'>✎</View>
      </View>
    </View>
  )

  const user = getUser()
  const greeting = user && user.nickname ? user.nickname : '毛孩子家长'
  const heroSrc = (user && user.avatar) || heroAvatar

  return (
    <View className='mh-page'>
      <View className='mh-hero'>
        <View
          className='mh-hero-share tap-scale'
          hoverClass='tap-scale-active'
          hoverStayTime={80}
          onClick={() => setShowShare(true)}
        >分享</View>
        <View
          className='mh-hero-user tap-scale'
          hoverClass='tap-scale-active'
          hoverStayTime={80}
          onClick={goProfile}
        >
          <Image className='mh-hero-avatar' src={heroSrc} mode='aspectFill' />
          <Text className='mh-hero-user-arrow'>›</Text>
        </View>
        <View className='mh-hero-greet'>Hi，{greeting}</View>
        <View className='mh-hero-sub'>愿每一天都和毛孩子更亲近</View>
      </View>

      <View className='mh-body'>
        {showGuestBar && (
          <View className='mh-guest-bar'>
            <Text className='mh-guest-bar-text'>游客模式仅存本机，登录微信不怕丢档案</Text>
            <View
              className='mh-guest-bar-btn tap-scale'
              hoverClass='tap-scale-active'
              hoverStayTime={80}
              onClick={loginFromGuestBar}
            >去登录</View>
            <View
              className='mh-guest-bar-x tap-scale'
              hoverClass='tap-scale-active'
              hoverStayTime={80}
              onClick={closeGuestBar}
            >×</View>
          </View>
        )}

        {noPets && (
          <View className='mh-card mh-onboard'>
            <Text className='mh-onboard-title'>先给毛孩子建个小档案</Text>
            <Text className='mh-onboard-desc'>填一下品种和体重，以后查食物、拍饭碗都更准</Text>
            <Button
              className='mh-btn-primary tap-scale'
              hoverClass='tap-scale-active'
              hoverStayTime={80}
              onClick={goNewPet}
            >开始建档（约 30 秒）</Button>
          </View>
        )}

        {noPets && (
          <View>
            <View className='mh-section-title'>不想建档也能先查</View>
            <View className='mh-feat-row'>
              {QUICK_PETS.map((q) => (
                <View
                  key={q.id}
                  className='mh-feat mh-feat-plain tap-scale'
                  hoverClass='tap-scale-active'
                  hoverStayTime={80}
                  onClick={() => goQuickConsole(q.id)}
                >
                  <Text className='tile'>{q.emoji}</Text>
                  <Text className='name'>{q.name}</Text>
                  <Text className='desc'>不建档，直接查能不能吃</Text>
                  <View
                    className='mh-fast-photo tap-scale'
                    hoverClass='tap-scale-active'
                    hoverStayTime={80}
                    onClick={(e) => { e.stopPropagation(); goQuickPhoto(q.id) }}
                  >📷 拍照</View>
                </View>
              ))}
            </View>
          </View>
        )}

        <View>
          <View className='mh-section-title'>快捷服务</View>
          {!noPets && (
            <View className='mh-feat-row'>
              <View
                className='mh-feat tap-scale'
                hoverClass='tap-scale-active'
                hoverStayTime={80}
                onClick={goConsole}
              >
                <Text className='tile'>🍽️</Text>
                <Text className='name'>食物安检</Text>
                <Text className='desc'>查这顿能不能吃</Text>
              </View>
              <View
                className='mh-feat mh-feat-plain tap-scale'
                hoverClass='tap-scale-active'
                hoverStayTime={80}
                onClick={goPhoto}
              >
                <Text className='tile'>📷</Text>
                <Text className='name'>拍照看饭</Text>
                <Text className='desc'>拍碗饭看分析</Text>
              </View>
            </View>
          )}
          <View className='mh-mini-row'>
            {(noPets ? quickItems.slice(0, 1) : quickItems).map((it) => (
              <View
                key={it.key}
                className='mh-mini tap-scale'
                hoverClass='tap-scale-active'
                hoverStayTime={80}
                onClick={it.onClick}
              >
                <Text className='icon'>{it.icon}</Text>
                <Text className='label'>{it.label}</Text>
              </View>
            ))}
          </View>
        </View>

        <View className='mh-section-row mh-pets-head'>
          <Text className='mh-section-title'>我的宝贝</Text>
          {pets.length > 0 && (
            <View
              className='mh-pets-add tap-scale'
              hoverClass='tap-scale-active'
              hoverStayTime={80}
              onClick={goNewPet}
            >+ 添加</View>
          )}
        </View>
        <View className='mh-hero-stats mh-stats-inline'>
          <Text className='mh-stat'><Text className='num'>{pets.length}</Text> 只宝贝</Text>
          <Text className='mh-stat mh-stat-wide'>近期安检 <Text className='num'>{totalChecks}</Text> 项</Text>
          <Text className='mh-stat'><Text className='num'>{safeCount}</Text> 项可以吃</Text>
        </View>

        {loading && <SkeletonList rows={3} />}
        {error && (
          <View className='mh-card mh-empty'>
            <Text>{error}</Text>
            <Button className='mh-btn-mini' onClick={load}>重试</Button>
          </View>
        )}

        {noPets && <View className='mh-empty-line'>还没有毛孩子档案</View>}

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
        <ResultSheet
          record={replay}
          pet={currentPet}
          foodMap={foodMap}
          onClose={() => setReplay(null)}
          onGoCheck={() => Taro.navigateTo({ url: '/pages/console/index?id=' + currentPet.id })}
        />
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
