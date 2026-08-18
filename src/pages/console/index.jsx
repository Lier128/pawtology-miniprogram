import { useEffect, useMemo, useState } from 'react'
import { View, Text, Image, Input, Button, ScrollView } from '@tarojs/components'
import Taro, { useShareAppMessage } from '@tarojs/taro'
import { getFoods, getPets, addHistory } from '../../lib/api'
import { checkMeal } from '../../lib/ai'
import { searchFoods } from '../../lib/search'
import { CATEGORIES } from '../../lib/constants'
import AnalyzingOverlay from '../../components/AnalyzingOverlay'
import { shareOf } from '../../lib/share'
import catAvatar from '../../assets/cat-avatar.png'
import dogAvatar from '../../assets/dog-avatar.png'
import './index.scss'

const LEVEL_META = {
  red: { label: '🔴 禁止', color: '#D64545', bg: '#FEF0EC' },
  yellow: { label: '🟡 谨慎', color: '#C97B1B', bg: '#FFF7E8' },
  green: { label: '🟢 可吃', color: '#1F8A58', bg: '#EDF7F1' }
}
const LEVEL_ORDER = { red: 0, yellow: 1, green: 2 }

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
  useShareAppMessage(() => shareOf('我用它食日记给毛孩子做食物安检，你也来试试'))
  const [pets, setPets] = useState([])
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

  useEffect(() => {
    Promise.all([getPets(), getFoods()])
      .then(([list, f]) => {
        setPets(list)
        setFoods(f)
        if (!list.some((p) => p.id === petId)) setPetId(list[0] ? list[0].id : null)
      })
      .catch(() => { Taro.showToast({ title: '加载失败，请重试', icon: 'none' }) })
  }, []) // eslint-disable-line

  const pet = pets.find((p) => p.id === petId) || null
  const foodMap = useMemo(() => {
    const m = {}
    foods.forEach((f) => { m[f.name] = f.emoji })
    return m
  }, [foods])
  const visibleFoods = useMemo(() => searchFoods(foods, query).filter((f) => f.category === category), [foods, query, category])

  const toggle = (name) => {
    setSelected((s) => (s.includes(name) ? s.filter((n) => n !== name) : [...s, name]))
  }

  const startCheck = async () => {
    if (!pet || selected.length === 0 || checking) return
    setChecking(true)
    setAnalyzeError('')
    try {
      const data = await checkMeal(pet, selected)
      setResult(data)
    } catch (e) {
      setAnalyzeError((e && e.message) || '网络开小差了，稍后再试')
    } finally {
      setChecking(false)
    }
  }

  const save = async () => {
    if (!pet || !result) return
    const items = ['red', 'yellow', 'green'].flatMap((level) => (result[level] || []).map((it) => ({ ...it, level })))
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
  }

  const goHistory = () => { if (pet) Taro.navigateTo({ url: '/pages/history/index?id=' + pet.id }) }

  const resultItems = result
    ? ['red', 'yellow', 'green']
        .flatMap((level) => (result[level] || []).map((it) => ({ ...it, level })))
        .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level])
    : []

  return (
    <View className='mh-page'>
      <View className='mh-nav'>
        <View className='mh-nav-back' onClick={() => Taro.navigateBack()}>‹</View>
        <View className='mh-nav-title'>当前服务：{pet ? pet.name + '（' + pet.weight + 'kg）' : '…'}</View>
        <View className='mh-nav-right' onClick={goHistory}>📋</View>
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

      {pet && (
        <View className='mh-banner'>
          {pet.avatar_url
          ? <Image className='mh-banner-avatar' src={pet.avatar_url} mode='aspectFill' />
          : <Image className='mh-banner-avatar mh-banner-avatar-line' src={avatarOf(pet.type)} mode='aspectFit' />}
          <View className='mh-banner-main'>
            <View className='mh-banner-name'>{pet.name}</View>
            <View className='mh-banner-meta'>{pet.breed} · {ageText(pet.age)} · {pet.weight}kg</View>
          </View>
          <View className='mh-banner-tag'>{pet.type === '狗' ? '🐶' : '🐱'}</View>
          <View className='mh-banner-edit' onClick={() => Taro.navigateTo({ url: '/pages/pet-form/index?id=' + pet.id })}>✎</View>
        </View>
      )}

      <View className='mh-center'>
        <Button className='mh-add-btn' onClick={() => setDrawerOpen(true)}>+ 添加食物</Button>
        <View className='mh-hint'>选好想喂的食物，营养师帮你看一眼</View>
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
        <Button className='mh-check-btn ghost' disabled={selected.length === 0} loading={checking} onClick={saveFeeding}>
          记饭
        </Button>
        <Button className='mh-check-btn' disabled={selected.length === 0} loading={checking} onClick={startCheck}>
          开始检测
        </Button>
      </View>

      {drawerOpen && (
        <View className='mh-mask' onClick={() => setDrawerOpen(false)}>
          <View className='mh-sheet' onClick={(e) => e.stopPropagation()}>
            <View className='mh-sheet-title'>🍽️ 挑点吃的</View>
            <Input
              className='mh-search-input'
              value={query}
              placeholder='搜索（支持拼音首字母，如 JR）'
              onInput={(e) => setQuery(e.detail.value)}
            />
            <ScrollView scrollX className='mh-tabs'>
              {CATEGORIES.map((c) => (
                <Text key={c} className={'mh-tab' + (c === category ? ' on' : '')} onClick={() => setCategory(c)}>{c}</Text>
              ))}
            </ScrollView>
            <ScrollView scrollY className='mh-food-list'>
              <View className='mh-chip-wrap'>
                {visibleFoods.map((f) => {
                  const active = selected.includes(f.name)
                  return (
                    <Text key={f.id} className={'mh-chip' + (active ? ' on' : '')} onClick={() => toggle(f.name)}>
                      {f.emoji} {f.name}
                      {(f.is_core_blacklist || f.category === '高危特殊类') && <Text className='mh-dot'>●</Text>}
                      {active ? ' ✓' : ''}
                    </Text>
                  )
                })}
                {visibleFoods.length === 0 && (
                  <View className='mh-food-empty'>这个分类下没找到，换个关键字试试</View>
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      )}

      {result && (
        <View className='mh-mask'>
          <View className='mh-sheet mh-result-sheet'>
            <ScrollView scrollY className='mh-sheet-scroll'>
              <View className='mh-sheet-title'>检测结果 · {pet ? pet.name : ''}（{fmtTime(result.checkedAt || Date.now())}）</View>
              {resultItems.map((it) => {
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
              <View className='mh-result-actions'>
                <Button className='mh-save-btn' onClick={save}>保存本次记录</Button>
                <Button className='mh-again-btn' onClick={reset}>再来一次</Button>
              </View>
            </ScrollView>
          </View>
        </View>
      )}

      <AnalyzingOverlay
        visible={checking || !!analyzeError}
        title='营养师分析中'
        steps={['收集档案信息', '匹配食物规则', 'AI 综合分析', '生成结论']}
        error={analyzeError}
        onRetry={() => { setAnalyzeError(''); startCheck() }}
      />
    </View>
  )
}
