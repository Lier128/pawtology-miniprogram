import { useEffect, useMemo, useState } from 'react'
import { View, Text, Input, ScrollView } from '@tarojs/components'
import Taro, { useShareAppMessage } from '@tarojs/taro'
import { getFoods } from '../../lib/api'
import { CATEGORIES } from '../../lib/constants'
import { searchFoods } from '../../lib/search'
import { MEDICINES } from '../../data/medicines'
import { getFoodDetail } from '../../data/foodDetails'
import { LEVEL_META } from '../../lib/levels'
import { hapticLight } from '../../lib/feedback'
import { shareOf } from '../../lib/share'
import SkeletonList from '../../components/SkeletonList'
import './index.scss'

const MED_TAB = '药品'

function foodBadge (f) {
  if (f.is_core_blacklist) return { cls: 'red', text: LEVEL_META.red.label }
  if (f.category === '高危特殊类') return { cls: 'yellow', text: LEVEL_META.yellow.label }
  return { cls: 'green', text: LEVEL_META.green.label }
}

function searchMedicines (list, q) {
  const s = String(q == null ? '' : q).trim().toLowerCase()
  if (!s) return list
  return list.filter((m) => ('' + m.name + m.type + m.use + m.applies).toLowerCase().includes(s))
}

function DetailSection ({ icon, title, items }) {
  if (!items || items.length === 0) return null
  return (
    <View className='fdm-sec'>
      <View className='fdm-sec-title'><Text>{icon}</Text>{title}</View>
      {items.map((t, i) => <View key={i} className='fdm-sec-line'>{t}</View>)}
    </View>
  )
}

export default function Foods () {
  useShareAppMessage(() => shareOf('我用它食日记查毛孩子能不能吃，你也来试试'))
  const [foods, setFoods] = useState([])
  const [tab, setTab] = useState(CATEGORIES[0])
  const [query, setQuery] = useState('')
  // 缓存命中（5 分钟内）直接显示数据，不再闪加载转圈
  const [loading, setLoading] = useState(() => {
    try { return !Taro.getStorageSync('cache.foods') } catch (e) { return true }
  })
  const [activeFood, setActiveFood] = useState(null)
  const [activeMed, setActiveMed] = useState(null)

  useEffect(() => {
    getFoods()
      .then(setFoods)
      .catch(() => Taro.showToast({ title: '食物库加载失败', icon: 'none' }))
      .finally(() => setLoading(false))
  }, [])

  const grouped = useMemo(() => {
    const map = {}
    for (const c of CATEGORIES) map[c] = []
    for (const f of foods) {
      if (!map[f.category]) map[f.category] = []
      map[f.category].push(f)
    }
    return map
  }, [foods])

  const tabs = [...CATEGORIES, MED_TAB]
  const isMed = tab === MED_TAB
  // 搜索时跨全部分类全局搜；没输入关键字时按当前分类 Tab 展示
  const searching = !isMed && query.trim().length > 0
  const items = isMed
    ? searchMedicines(MEDICINES, query)
    : searchFoods(searching ? foods : (grouped[tab] || []), query)
  const foodDetail = activeFood ? getFoodDetail(activeFood) : null
  const badge = activeFood ? foodBadge(activeFood) : null

  return (
    <View className='mh-page'>
      <View className='mh-nav'>
        <View className='mh-nav-back' onClick={() => Taro.navigateBack()}>‹</View>
        <View className='mh-nav-title'>食物库</View>
        <View className='mh-nav-right' />
      </View>

      <View className='mh-food-hero'>
        <View className='mh-food-hero-emoji'>🍽️</View>
        <View className='mh-food-hero-title'>先查一下，再喂毛孩子</View>
        <View className='mh-food-hero-sub'>100+ 常见食物 · 红黄绿一目了然 · 附猫狗常用药品</View>
      </View>

      <View className='mh-search-wrap'>
        <Input
          className='mh-search-input'
          value={query}
          placeholder={isMed ? '搜索药品，如：速诺、驱虫' : '搜食物或拼音首字母，如 鸡胸肉 / JR'}
          onInput={(e) => setQuery(e.detail.value)}
        />
      </View>

      <ScrollView scrollX className={'mh-tabs' + (searching ? ' searching' : '')}>
        {tabs.map((t) => (
          <Text key={t} className={'mh-tab' + (tab === t ? ' on' : '') + (t === MED_TAB ? ' med' : '')} onClick={() => { setTab(t); setQuery('') }}>
            {t === MED_TAB ? '💊 药品' : t}
          </Text>
        ))}
      </ScrollView>

      {isMed ? (
        <View className='mh-body'>
          <View className='mh-warn'>⚠️ 以下为猫狗常用药参考信息，仅供了解，所有用药请遵医嘱，勿自行给药。</View>
          <View className='mh-section-title'>常用药品</View>
          {items.map((m) => (
            <View key={m.name} className='mh-card mh-med-card tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={() => { hapticLight(); setActiveMed(m) }}>
              <View className='mh-med-head'>
                <Text className='mh-med-emoji'>{m.emoji}</Text>
                <View className='mh-med-main'>
                  <View className='mh-med-name'>{m.name}</View>
                  <Text className='mh-med-tag'>{m.type}</Text>
                  <Text className='mh-med-tag'>{m.applies}</Text>
                </View>
              </View>
              <View className='mh-med-line'><Text className='b'>用途</Text>{m.use}</View>
              <View className='mh-med-line warn'><Text className='b'>注意</Text>{m.note}</View>
              <View className='mh-med-more'>点我看详情 ›</View>
            </View>
          ))}
          {items.length === 0 && !loading && (
            <View className='mh-empty'>
              <Text className='paw'>💊</Text>
              <Text className='title'>没找到相关药品</Text>
              <Text className='desc'>换个关键词试试，或咨询你的兽医</Text>
            </View>
          )}
        </View>
      ) : (
        <View className='mh-body'>
          <View className='mh-section-title'>{searching ? '搜索结果 · ' : tab + ' · '}{loading ? '…' : items.length + ' 种'}</View>
          {loading ? (
            <SkeletonList rows={4} />
          ) : items.length === 0 ? (
            <View className='mh-empty'>
              <Text className='paw'>🔍</Text>
              <Text className='title'>{searching ? '食物库里还没收录「' + query.trim() + '」' : '没搜到这种食物'}</Text>
              <Text className='desc'>{searching ? '试试换个叫法或拍照分析' : '换个名字或拼音首字母试试'}</Text>
            </View>
          ) : (
            <View className='mh-food-grid'>
              {items.map((f) => {
                const b = foodBadge(f)
                return (
                  <View key={f.id} className='mh-card mh-food-card tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={() => { hapticLight(); setActiveFood(f) }}>
                    <Text className='mh-food-emoji'>{f.emoji}</Text>
                    <Text className='mh-food-name'>{f.name}</Text>
                    <Text className='mh-food-cat'>{f.category}</Text>
                    <Text className={'mh-badge ' + b.cls}>{b.text}</Text>
                  </View>
                )
              })}
            </View>
          )}
        </View>
      )}

      {activeFood && (
        <View className='fdm-mask' onClick={() => setActiveFood(null)}>
          <View className='fdm-card' onClick={(e) => e.stopPropagation()}>
            <View className='fdm-head'>
              <Text className='fdm-emoji'>{activeFood.emoji}</Text>
              <View className='fdm-head-main'>
                <View className='fdm-name'>{activeFood.name}</View>
                <View className='fdm-meta'>
                  <Text className='fdm-cat'>{activeFood.category}</Text>
                  {badge && <Text className={'fdm-badge ' + badge.cls}>{badge.text}</Text>}
                </View>
              </View>
              <Text className='fdm-close' onClick={() => setActiveFood(null)}>✕</Text>
            </View>
            <ScrollView scrollY className='fdm-body'>
              {foodDetail && <DetailSection icon='🥗' title='营养价值' items={foodDetail.nutrition} />}
              {foodDetail && <DetailSection icon='✨' title='好处' items={foodDetail.benefits} />}
              {foodDetail && <DetailSection icon='⚠️' title='坏处 / 注意' items={foodDetail.risks} />}
              {foodDetail && <DetailSection icon='🍽️' title='喂食建议' items={[foodDetail.tip]} />}
              <View className='fdm-disclaimer'>以上建议基于常见情况，每只毛孩子体质不同，仅供参考，不能替代兽医诊断。</View>
            </ScrollView>
            <View className='fdm-foot'>
              <View className='fdm-done tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={() => setActiveFood(null)}>知道了</View>
            </View>
          </View>
        </View>
      )}

      {activeMed && (
        <View className='fdm-mask' onClick={() => setActiveMed(null)}>
          <View className='fdm-card' onClick={(e) => e.stopPropagation()}>
            <View className='fdm-head med'>
              <Text className='fdm-emoji'>{activeMed.emoji}</Text>
              <View className='fdm-head-main'>
                <View className='fdm-name'>{activeMed.name}</View>
                <View className='fdm-meta'>
                  <Text className='fdm-cat'>{activeMed.type}</Text>
                  <Text className='fdm-badge yellow'>💊 药品</Text>
                </View>
              </View>
              <Text className='fdm-close' onClick={() => setActiveMed(null)}>✕</Text>
            </View>
            <ScrollView scrollY className='fdm-body'>
              {activeMed.use && <DetailSection icon='🩺' title='作用与用途' items={[activeMed.use]} />}
              {activeMed.applies && <DetailSection icon='🐾' title='适用对象' items={[activeMed.applies]} />}
              {activeMed.usage && <DetailSection icon='⏰' title='用法要点' items={[activeMed.usage]} />}
              {activeMed.contra && <DetailSection icon='🚫' title='慎用 / 禁忌' items={[activeMed.contra]} />}
              {activeMed.note && <DetailSection icon='⚠️' title='注意事项' items={[activeMed.note]} />}
              <View className='fdm-disclaimer'>以上为参考信息，剂量与用法请以兽医处方为准，切勿自行用药。</View>
            </ScrollView>
            <View className='fdm-foot'>
              <View className='fdm-done tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={() => setActiveMed(null)}>知道了</View>
            </View>
          </View>
        </View>
      )}
    </View>
  )
}
