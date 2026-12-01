import { useEffect, useMemo, useRef, useState } from 'react'
import { View, Text, Image, Input, Button, ScrollView } from '@tarojs/components'
import Taro, { useShareAppMessage } from '@tarojs/taro'
import { getFoods, getPets, addHistory } from '../../lib/api'
import { checkMeal } from '../../lib/ai'
import { searchFoods } from '../../lib/search'
import { CATEGORIES, QUICK_PETS, getQuickPet, MAX_SELECTED_FOODS, PENDING_CHECK_KEY } from '../../lib/constants'
import { LEVEL_META, REASON_TOGGLE_TEXT, DISCLAIMER, flattenLevels } from '../../lib/levels'
import { enforceSafety, petAllergies } from '../../lib/safety'
import { hapticLight, hapticMedium } from '../../lib/feedback'
import AnalyzingOverlay from '../../components/AnalyzingOverlay'
import EmergencySheet from '../../components/EmergencySheet'
import { shareOf } from '../../lib/share'
import catAvatar from '../../assets/cat-avatar.png'
import dogAvatar from '../../assets/dog-avatar.png'
import './index.scss'

const fmtTime = (iso) => {
  const d = new Date(iso)
  const pad = (n) => String(n).padStart(2, '0')
  return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
}

const avatarOf = (type) => (type === '狗' ? dogAvatar : catAvatar)

const ageText = (a) => {
  if (a === null || a === undefined || a === '') return '年龄未知'
  const t = String(a).trim()
  if (t === '未知') return '年龄未知'
  return /^\d+(\.\d+)?$/.test(t) ? t + '岁' : t
}

export default function Console () {
  const router = Taro.getCurrentInstance().router
  const initialId = router && router.params && router.params.id
  // 从结果弹层「去安检这些食物」跳过来时，会带上逗号分隔的食物名
  const namesParam = (router && router.params && router.params.names) || ''
  useShareAppMessage(() => shareOf('我用它食日记给毛孩子做食物安检，你也来试试'))
  const [pets, setPets] = useState([])
  const [petsReady, setPetsReady] = useState(false)
  const [petId, setPetId] = useState(initialId || null)
  const [foods, setFoods] = useState([])
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState(CATEGORIES[0])
  const [selected, setSelected] = useState([])
  const [checking, setChecking] = useState(false)
  const [analyzeError, setAnalyzeError] = useState('')
  const [result, setResult] = useState(null)
  const [openNotes, setOpenNotes] = useState({})
  const [emergencyFood, setEmergencyFood] = useState(null)
  const namesApplied = useRef(false)

  useEffect(() => {
    Promise.all([getPets(), getFoods()])
      .then(([list, f]) => {
        setPets(list)
        setFoods(f)
        // 免建档模式（id=__quick_dog__/__quick_cat__）：不要被真实宠物列表覆盖
        if (getQuickPet(petId)) return
        if (!list.some((p) => p.id === petId)) setPetId(list[0] ? list[0].id : null)
      })
      .catch(() => { Taro.showToast({ title: '加载失败，请重试', icon: 'none' }) })
      .finally(() => setPetsReady(true))
  }, []) // eslint-disable-line

  // 食物库加载完成后，把 names 里真实存在的食物预选进来（不自动打开抽屉）
  useEffect(() => {
    if (namesApplied.current || !namesParam || foods.length === 0) return
    namesApplied.current = true
    let raw = namesParam
    try { raw = decodeURIComponent(namesParam) } catch (e) {}
    const wanted = String(raw).split(',').map((s) => s.trim()).filter(Boolean)
    if (wanted.length === 0) return
    const known = foods.filter((f) => wanted.includes(f.name)).map((f) => f.name)
    if (known.length > 0) setSelected((s) => Array.from(new Set([...s, ...known])).slice(0, MAX_SELECTED_FOODS))
  }, [foods, namesParam])

  // quick 模式：id 是通用身份，pet 直接取 getQuickPet，不用等它出现在真实宠物列表里
  const quickPet = getQuickPet(petId)
  const pet = quickPet || pets.find((p) => p.id === petId) || null
  const isQuick = !!(pet && pet.isQuick)
  const foodMap = useMemo(() => {
    const m = {}
    foods.forEach((f) => { m[f.name] = f.emoji })
    return m
  }, [foods])
  // 搜索时跨全部分类全局搜；没输入关键字时按当前分类 Tab 过滤
  const searching = query.trim().length > 0
  const visibleFoods = useMemo(() => {
    const list = searchFoods(foods, query)
    return searching ? list : list.filter((f) => f.category === category)
  }, [foods, query, category, searching])
  // 库外自定义食物：1–20 字、食物库里没有完全同名、且不是纯符号
  const customName = useMemo(() => {
    const q = query.trim()
    if (q.length < 1 || q.length > 20) return ''
    if (!/[\u4e00-\u9fa5A-Za-z0-9]/.test(q)) return ''
    if (foods.some((f) => f.name === q)) return ''
    return q
  }, [query, foods])

  // 库内食物与库外自定义食物共用 selected，单次最多 MAX_SELECTED_FOODS 项
  const toggle = (name) => {
    hapticLight()
    if (selected.includes(name)) {
      setSelected((s) => s.filter((n) => n !== name))
      return
    }
    if (selected.length >= MAX_SELECTED_FOODS) {
      Taro.showToast({ title: '一次最多选 ' + MAX_SELECTED_FOODS + ' 项，先取消几个', icon: 'none' })
      return
    }
    setSelected((s) => (s.includes(name) || s.length >= MAX_SELECTED_FOODS ? s : [...s, name]))
  }

  const startCheck = async () => {
    if (!pet || selected.length === 0 || checking) return
    setChecking(true)
    setAnalyzeError('')
    try {
      const data = await checkMeal(pet, selected, {
        allergies: petAllergies(pet),
        isQuickMode: !!pet.isQuick
      })
      // 本地黑名单 + 专属忌口兜底：必须在展示前跑
      const safe = enforceSafety(data, pet)
      // 红牌（不能吃）最要紧，原因默认展开
      const preset = {}
      const reds = safe.red || []
      reds.forEach((it) => { preset[it.name] = true })
      // 有红牌（不能吃）时给一次中震动，提示「这顿有问题」
      if (reds.length > 0) hapticMedium()
      setOpenNotes(preset)
      setResult(safe)
    } catch (e) {
      setAnalyzeError((e && e.message) || '分析没成功，检查网络后点重试，或先关闭')
    } finally {
      setChecking(false)
    }
  }

  const save = async () => {
    if (!pet || !result) return
    const items = flattenLevels(result)
    try {
      await addHistory(
        pet.id,
        items.map((i) => i.name),
        { red: result.red || [], yellow: result.yellow || [], green: result.green || [] }
      )
      Taro.showToast({ title: '已保存', icon: 'success' })
      setResult(null)
      setSelected([])
    } catch {
      Taro.showToast({ title: '保存失败', icon: 'none' })
    }
  }

  // quick 模式：本次结果先落到本地，建完档由 pet-form 补存进历史
  const savePendingAndBuild = () => {
    if (!result) return
    const foodNames = flattenLevels(result).map((i) => i.name)
    try {
      Taro.setStorageSync(PENDING_CHECK_KEY, { foodNames, results: result, kind: 'check' })
    } catch (e) {
      Taro.showToast({ title: '暂存失败，请重试', icon: 'none' })
      return
    }
    Taro.navigateTo({ url: '/pages/pet-form/index' })
  }

  // 手动记饭：不走 AI 分析，直接把选中的食物记为一次喂食
  const saveFeeding = async () => {
    if (!pet || selected.length === 0 || checking) return
    setChecking(true)
    try {
      await addHistory(pet.id, selected, { green: [], yellow: [], red: [] }, 'feeding')
      Taro.showToast({ title: '已记下这顿饭', icon: 'success' })
      setSelected([])
      setDrawerOpen(false)
    } catch {
      Taro.showToast({ title: '保存失败', icon: 'none' })
    } finally {
      setChecking(false)
    }
  }

  const reset = () => {
    setResult(null)
    setSelected([])
    setOpenNotes({})
    setEmergencyFood(null)
  }

  const goHistory = () => { if (pet) Taro.navigateTo({ url: '/pages/history/index?id=' + pet.id }) }

  const resultItems = result ? flattenLevels(result) : []

  return (
    <View className='mh-page'>
      <View className='mh-nav'>
        <View className='mh-nav-back' onClick={() => Taro.navigateBack()}>‹</View>
        <View className='mh-nav-title'>当前服务：{pet ? pet.name + (pet.weight ? '（' + pet.weight + 'kg）' : '') : '…'}</View>
        <View className='mh-nav-right' onClick={() => { if (!isQuick) goHistory() }}>{isQuick ? '' : '📋'}</View>
      </View>

      {isQuick && (
        <View className='mh-quick-tip'>未建档 · 当前按通用{pet.type}标准判断</View>
      )}

      {petsReady && !pet && pets.length === 0 && (
        <View className='mh-quick-pick'>
          <View className='mh-quick-pick-title'>还没有档案？先按通用标准查一下</View>
          <View className='mh-quick-pick-row'>
            {QUICK_PETS.map((q) => (
              <View key={q.id} className='mh-quick-pick-btn tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={() => setPetId(q.id)}>
                <Text className='mh-quick-pick-emoji'>{q.emoji}</Text>
                <Text className='mh-quick-pick-name'>{q.name}</Text>
              </View>
            ))}
          </View>
          <View className='mh-quick-pick-hint'>不用填资料，建完档也能补存记录</View>
        </View>
      )}

      {(pets.length > 1 || (isQuick && pets.length > 0)) && (
        <ScrollView scrollX className='mh-pet-pills'>
          {pets.map((p) => (
            <Text key={p.id} className={'mh-pill' + (p.id === petId ? ' on' : '')} onClick={() => setPetId(p.id)}>
              {p.name}
            </Text>
          ))}
        </ScrollView>
      )}

      {pet && (
        <View className='mh-banner'>
          {pet.avatar_url
          ? <Image className='mh-banner-avatar' src={pet.avatar_url} mode='aspectFill' />
          : <Image className='mh-banner-avatar mh-banner-avatar-line' src={avatarOf(pet.type)} mode='aspectFit' />}
          <View className='mh-banner-main'>
            <View className='mh-banner-name'>{pet.name}</View>
            <View className='mh-banner-meta'>{pet.breed} · {ageText(pet.age)} · {pet.weight ? pet.weight + 'kg' : '体重未填'}</View>
          </View>
          <View className='mh-banner-tag'>{pet.type === '狗' ? '🐶' : '🐱'}</View>
          <View className='mh-banner-edit' onClick={() => Taro.navigateTo({ url: isQuick ? '/pages/pet-form/index' : '/pages/pet-form/index?id=' + pet.id })}>✎</View>
        </View>
      )}

      <View className='mh-center'>
        <Button className='mh-add-btn tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={() => setDrawerOpen(true)}>+ 添加食物</Button>
        <View className='mh-hint'>选好想喂的食物，帮你核对这顿饭</View>
        <View className='mh-photo-link' onClick={() => pet && Taro.navigateTo({ url: '/pages/photo/index?id=' + pet.id })}>📷 拍照分析这顿饭</View>
      </View>

      {selected.length > 0 && (
        <View className='mh-selected'>
          <View className='mh-selected-title'>已选{selected.length}项</View>
          <View className='mh-chip-wrap'>
            {selected.map((n) => (
              <Text key={n} className='mh-chip on'>
                {foodMap[n] || '🍽️'} {n}
                <Text className='mh-chip-x' onClick={() => toggle(n)}> ×</Text>
              </Text>
            ))}
          </View>
        </View>
      )}

      <View className='mh-check-wrap'>
        {!isQuick && (
          <Button className='mh-check-btn ghost tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} disabled={selected.length === 0 || !pet} loading={checking} onClick={saveFeeding}>
            记饭
          </Button>
        )}
        <Button className='mh-check-btn tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} disabled={selected.length === 0 || !pet} loading={checking} onClick={startCheck}>
          开始安检
        </Button>
      </View>

      {drawerOpen && (
        <View className='mh-mask' onClick={() => setDrawerOpen(false)}>
          <View className='mh-sheet' onClick={(e) => e.stopPropagation()}>
            <View className='mh-sheet-head'>
              <View className='mh-sheet-title'>🍽️ 挑点吃的</View>
              <View className='mh-sheet-close' onClick={() => setDrawerOpen(false)}>✕</View>
            </View>
            <Input
              className='mh-search-input'
              value={query}
              placeholder='搜食物或拼音首字母，如 鸡胸肉 / JR'
              onInput={(e) => setQuery(e.detail.value)}
            />
            <ScrollView scrollX className={'mh-tabs' + (searching ? ' searching' : '')}>
              {CATEGORIES.map((c) => (
                <Text key={c} className={'mh-tab' + (c === category ? ' on' : '')} onClick={() => setCategory(c)}>{c}</Text>
              ))}
            </ScrollView>
            <ScrollView scrollY className='mh-food-list'>
              <View className='mh-chip-wrap'>
                {customName && (
                  <View className={'mh-chip mh-chip-custom tap-scale' + (selected.includes(customName) ? ' on' : '')} hoverClass='tap-scale-active' hoverStayTime={80} onClick={() => toggle(customName)}>
                    ＋ 直接安检「{customName}」（自定义食物）
                  </View>
                )}
                {visibleFoods.map((f) => {
                  const active = selected.includes(f.name)
                  return (
                    <View key={f.id} className={'mh-chip tap-scale' + (active ? ' on' : '')} hoverClass='tap-scale-active' hoverStayTime={80} onClick={() => toggle(f.name)}>
                      {f.emoji} {f.name}
                      {(f.is_core_blacklist || f.category === '高危特殊类') && <Text className='mh-dot'>●</Text>}
                      {active ? ' ✓' : ''}
                    </View>
                  )
                })}
                {visibleFoods.length === 0 && !customName && (
                  <View className='mh-food-empty'>
                    {searching
                      ? '食物库里还没收录「' + query.trim() + '」，试试换个叫法或拍照分析'
                      : '这个分类下没找到，换个关键字试试'}
                  </View>
                )}
              </View>
            </ScrollView>
            <View className='mh-sheet-foot'>
              <Button className='mh-drawer-done tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} disabled={selected.length === 0} onClick={() => setDrawerOpen(false)}>
                {selected.length > 0 ? '选好了（已选 ' + selected.length + ' 项）' : '点选想喂的食物'}
              </Button>
            </View>
          </View>
        </View>
      )}

      {result && (
        <View className='mh-mask'>
          <View className='mh-sheet mh-result-sheet'>
            <ScrollView scrollY className='mh-sheet-scroll'>
              <View className='mh-sheet-title'>安检结果 · {pet ? pet.name : ''}（{fmtTime(result.checkedAt || Date.now())}）</View>
              {resultItems.map((it, i) => {
                const meta = LEVEL_META[it.level]
                const portion = String(it.portion || '').trim()
                return (
                  <View key={it.name} className='mh-level' style={{ background: meta.bg, animationDelay: i < 6 ? (i * 40) + 'ms' : undefined }}>
                    <Text className='mh-level-emoji'>{foodMap[it.name] || '🍽️'}</Text>
                    <View className='mh-level-main'>
                      <View className='mh-level-name'>
                        {it.name} <Text style={{ color: meta.color, fontWeight: 800 }}>{meta.label}</Text>
                      </View>
                      {portion ? <View className='mh-portion'>建议份量：{portion}</View> : null}
                      {openNotes[it.name] && <View className='mh-level-reason'>{it.reason}</View>}
                      {it.level === 'red' && (
                        <View className='mh-emergency-link tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={() => setEmergencyFood(it.name)}>
                          已经误食了？看应急指引 ›
                        </View>
                      )}
                    </View>
                    <Text className='mh-level-why' onClick={() => setOpenNotes((o) => ({ ...o, [it.name]: !o[it.name] }))}>
                      {openNotes[it.name] ? REASON_TOGGLE_TEXT.open : REASON_TOGGLE_TEXT.closed}
                    </Text>
                  </View>
                )
              })}
              <View className='mh-disclaimer'>{DISCLAIMER}</View>
              <View className='mh-result-actions'>
                <Button className='mh-again-btn tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={reset}>重测一次</Button>
                {isQuick ? (
                  <Button className='mh-save-btn tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={savePendingAndBuild}>建档并保存本次记录</Button>
                ) : (
                  <Button className='mh-save-btn tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={save}>存入记录</Button>
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      )}

      <AnalyzingOverlay
        visible={checking || !!analyzeError}
        title='正在核对喂食建议'
        steps={['收集档案信息', '匹配食物规则', 'AI 综合分析', '生成结论']}
        error={analyzeError}
        onRetry={() => { setAnalyzeError(''); startCheck() }}
        onClose={() => setAnalyzeError('')}
      />

      <EmergencySheet
        visible={!!emergencyFood}
        foodName={emergencyFood || ''}
        pet={pet}
        onClose={() => setEmergencyFood(null)}
      />
    </View>
  )
}
