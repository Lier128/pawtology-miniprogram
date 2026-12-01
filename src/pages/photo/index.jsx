import { useEffect, useState } from 'react'
import { View, Text, Image, Button, ScrollView } from '@tarojs/components'
import Taro, { useDidShow, useShareAppMessage } from '@tarojs/taro'
import { getPets, addHistory } from '../../lib/api'
import { analyzePhoto } from '../../lib/ai'
import { QUICK_PETS, getQuickPet, isQuickPetId, PENDING_CHECK_KEY } from '../../lib/constants'
import { enforceSafety, petAllergies } from '../../lib/safety'
import { LEVEL_META, REASON_TOGGLE_TEXT, DISCLAIMER, flattenLevels } from '../../lib/levels'
import { hapticMedium } from '../../lib/feedback'
import AnalyzingOverlay from '../../components/AnalyzingOverlay'
import EmergencySheet from '../../components/EmergencySheet'
import { shareOf } from '../../lib/share'
import catAvatar from '../../assets/cat-avatar.png'
import dogAvatar from '../../assets/dog-avatar.png'
import './index.scss'

const avatarOf = (type) => (type === '狗' ? dogAvatar : catAvatar)

// v1.2 M2：两种拍摄模式共用一条流程，只有引导文案 / 压缩质量 / 结果区块 / 存档 kind 不同
const MODE_OPTIONS = [
  { key: 'meal', label: '🍽️ 拍这顿饭' },
  { key: 'ingredients', label: '🏷️ 拍配料表' }
]

// AI 的 recognized / additive_alerts 里元素可能是字符串，也可能是 { name } / { label } 对象
const textOf = (x) => {
  if (x === null || x === undefined) return ''
  if (typeof x === 'string') return x.trim()
  if (typeof x === 'object') return String(x.name || x.label || x.title || '').trim()
  return String(x).trim()
}

const namesOf = (r) => (r && Array.isArray(r.recognized) ? r.recognized.map((x) => x.name || x) : [])

export default function Photo () {
  const router = Taro.getCurrentInstance().router
  const initialId = router && router.params && router.params.id
  useShareAppMessage(() => shareOf('我给毛孩子的这顿饭拍了张照，你也来试试'))
  const [pets, setPets] = useState([])
  const [petId, setPetId] = useState(initialId || null)
  const [mode, setMode] = useState('meal')
  const [preview, setPreview] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [analyzeError, setAnalyzeError] = useState('')
  const [report, setReport] = useState(null)
  const [openNotes, setOpenNotes] = useState({})
  const [emergencyFood, setEmergencyFood] = useState(null)

  const load = () => {
    getPets().then((list) => {
      setPets(list)
      // 通用身份（__quick_dog__ / __quick_cat__）不在宠物列表里，不能被默认宠物顶掉
      if (isQuickPetId(petId)) return
      if (!list.some((p) => p.id === petId)) setPetId(list[0] ? list[0].id : null)
    }).catch(() => setPets([]))
  }

  useEffect(() => { load() }, []) // eslint-disable-line
  useDidShow(() => { load() })

  const quickPet = isQuickPetId(petId) ? getQuickPet(petId) : null
  const pet = quickPet || pets.find((p) => p.id === petId) || null
  const isQuick = !!(pet && pet.isQuick)
  const isIngredients = mode === 'ingredients'
  const kind = isIngredients ? 'ingredients' : 'photo'

  const ensurePrivacyAuthorized = () => new Promise((resolve, reject) => {
    const wxApi = typeof wx !== 'undefined' ? wx : Taro
    if (typeof wxApi.requirePrivacyAuthorize !== 'function') {
      resolve()
      return
    }
    wxApi.requirePrivacyAuthorize({ success: resolve, fail: reject })
  })

  const pick = async (sourceType) => {
    try {
      // 微信隐私授权：已同意则直接通过；未同意则先拉起微信官方授权弹窗，同意后再选图
      await ensurePrivacyAuthorized()
      const res = await Taro.chooseMedia({
        count: 1,
        mediaType: ['image'],
        sourceType: [sourceType],
        sizeType: ['compressed']
      })
      const file = res.tempFiles && res.tempFiles[0]
      if (!file || !file.tempFilePath) return
      let path = file.tempFilePath
      try {
        // 配料表以文字为主：压缩质量给高一些（82）保住小字可读性；饭菜 60 够用且省流量
        const compressed = await Taro.compressImage({ src: path, quality: isIngredients ? 82 : 60 })
        if (compressed && compressed.tempFilePath) path = compressed.tempFilePath
      } catch (e) {}
      setPreview(path)
      setReport(null)
    } catch (e) {
      const msg = (e && (e.errMsg || e.message)) || ''
      if (/privacy|隐私|authorize/i.test(msg)) {
        const wxApi = typeof wx !== 'undefined' ? wx : Taro
        const retry = async () => {
          try {
            await ensurePrivacyAuthorized()
            await pick(sourceType)
          } catch (e2) {
            const m2 = (e2 && (e2.errMsg || e2.message)) || ''
            if (/privacy|隐私|authorize/i.test(m2)) {
              if (typeof wxApi.openPrivacyContract === 'function') wxApi.openPrivacyContract({})
            } else {
              Taro.showToast({ title: m2 ? m2.slice(0, 40) : '无法打开相册/相机，请检查权限', icon: 'none' })
            }
          }
        }
        Taro.showModal({
          title: '需要先同意隐私保护指引',
          content: '拍照分析需要用到相册/相机权限，请先阅读并同意《用户隐私保护指引》后再试。',
          confirmText: '去同意',
          cancelText: '查看指引',
          success: (r) => {
            if (r.confirm) retry()
            else if (typeof wxApi.openPrivacyContract === 'function') wxApi.openPrivacyContract({})
          }
        })
      } else {
        Taro.showToast({ title: msg ? msg.slice(0, 40) : '无法打开相册/相机，请检查权限', icon: 'none' })
      }
    }
  }

  const analyze = async () => {
    if (analyzing) return
    if (!pet) {
      Taro.showToast({ title: '先选个毛孩子，或用下面的通用身份', icon: 'none' })
      return
    }
    if (!preview) return
    setAnalyzing(true)
    setAnalyzeError('')
    try {
      const data = await analyzePhoto(pet, preview, { mode, allergies: petAllergies(pet) })
      // 本地确定性兜底：黑名单 + 专属忌口强制标红，AI 给的等级只是初稿
      const safe = enforceSafety(data, pet)
      // 红牌（不能吃）最要紧，原因默认展开
      const preset = {}
      const reds = safe.red || []
      reds.forEach((it) => { preset[it.name] = true })
      // 有红牌（不能吃）时给一次中震动，提示「这顿有问题」
      if (reds.length > 0) hapticMedium()
      setOpenNotes(preset)
      setReport(safe)
    } catch (e) {
      setAnalyzeError((e && e.message) || '分析没成功，检查网络后点重试，或先关闭')
    } finally {
      setAnalyzing(false)
    }
  }

  const save = async () => {
    if (!pet || !report) return
    const names = namesOf(report)
    try {
      await addHistory(pet.id, names, report, kind)
      Taro.showToast({ title: '已保存', icon: 'success' })
      setTimeout(() => Taro.navigateBack(), 600)
    } catch {
      Taro.showToast({ title: '保存失败', icon: 'none' })
    }
  }

  // 免建档：先暂存这次结果，建完档由 pet-form 补存（PENDING_CHECK_KEY 契约）
  const savePending = () => {
    if (!pet || !report) return
    try {
      Taro.setStorageSync(PENDING_CHECK_KEY, {
        foodNames: namesOf(report),
        results: report,
        kind
      })
    } catch (e) {}
    Taro.navigateTo({ url: '/pages/pet-form/index' })
  }

  const reset = () => {
    setReport(null)
    setPreview('')
    setOpenNotes({})
    setEmergencyFood(null)
  }

  const reportItems = report ? flattenLevels(report) : []
  const additiveChips = report && Array.isArray(report.additive_alerts)
    ? report.additive_alerts.map(textOf).filter(Boolean)
    : []
  const guideTitle = isIngredients ? '拍一张包装背面的配料表' : '给它这顿饭拍张照'
  const guideSub = isIngredients
    ? '对准包装背面的配料表拍清晰，AI 帮你扫出隐形雷区'
    : '先认出碗里有什么，再结合档案帮你核对这顿饭'
  const bannerMeta = pet
    ? [
      pet.breed,
      pet.age && pet.age !== '未知' ? pet.age : '年龄未知',
      pet.weight ? pet.weight + 'kg' : '体重未填'
    ].filter(Boolean).join(' · ')
    : ''

  return (
    <View className='mh-page'>
      <View className='mh-nav'>
        <View className='mh-nav-back' onClick={() => Taro.navigateBack()}>‹</View>
        <View className='mh-nav-title'>拍照分析</View>
        <View className='mh-nav-right' />
      </View>

      <View className='mh-mode-switch'>
        {MODE_OPTIONS.map((m) => (
          <View
            key={m.key}
            className={'mh-mode-item tap-scale' + (mode === m.key ? ' on' : '')}
            hoverClass='tap-scale-active'
            hoverStayTime={80}
            onClick={() => setMode(m.key)}
          >{m.label}</View>
        ))}
      </View>

      {isQuick && (
        <View className='mh-quick-hint'>未建档 · 按{pet.name}标准分析</View>
      )}

      {pets.length > 1 && (
        <ScrollView scrollX className='mh-pet-pills'>
          {pets.map((p) => (
            <Text key={p.id} className={'mh-pill' + (p.id === petId ? ' on' : '')} onClick={() => setPetId(p.id)}>
              {p.type === '狗' ? '🐶 ' : '🐱 '}{p.name}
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
            <View className='mh-banner-meta'>{bannerMeta}</View>
          </View>
          <View className='mh-banner-tag'>{pet.type === '狗' ? '🐶' : '🐱'}</View>
          {!isQuick && (
            <View className='mh-banner-edit' onClick={() => Taro.navigateTo({ url: '/pages/pet-form/index?id=' + pet.id })}>✎</View>
          )}
        </View>
      )}

      <View className='mh-center'>
        <View className='mh-title'>{guideTitle}</View>
        <View className='mh-sub'>{guideSub}</View>
      </View>

      {!pet && (
        <View className='mh-quick-entry'>
          <View className='mh-quick-entry-title'>还没有档案？先按通用标准看看</View>
          <View className='mh-quick-entry-row'>
            {QUICK_PETS.map((q) => (
              <View
                key={q.id}
                className='mh-quick-entry-item tap-scale'
                hoverClass='tap-scale-active'
                hoverStayTime={80}
                onClick={() => setPetId(q.id)}
              >
                <Text className='mh-quick-entry-emoji'>{q.emoji}</Text>
                <Text className='mh-quick-entry-name'>{q.name}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {!preview ? (
        <View className='mh-pick-grid'>
          <View className='mh-quick tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={() => pick('camera')}>
            <View className='mh-tile cam'>📷</View>
            <View className='name'>拍一张</View>
            <View className='desc'>用相机现拍</View>
          </View>
          <View className='mh-quick tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={() => pick('album')}>
            <View className='mh-tile album'>🖼️</View>
            <View className='name'>从相册选</View>
            <View className='desc'>已有照片</View>
          </View>
        </View>
      ) : (
        <View className='mh-preview-wrap'>
          <Image className='mh-preview' src={preview} mode='aspectFill' />
          <View className='mh-preview-actions'>
            <Button className='mh-rephoto tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={() => pick('camera')}>重拍</Button>
            <Button className='mh-analyze tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} loading={analyzing} onClick={analyze}>开始分析</Button>
          </View>
        </View>
      )}

      {report && (
        <View className='mh-mask'>
          <View className='mh-sheet mh-result-sheet'>
            <ScrollView scrollY className='mh-sheet-scroll'>
              <View className='mh-sheet-title'>
                {isIngredients ? '🏷️ 配料表安检结果' : '📷 拍照分析结果'}{pet ? ' · ' + pet.name : ''}
              </View>
              {report.note && <View className='mh-photo-note'>{report.note}</View>}
              <View className='mh-section-label'>识别到</View>
              <View className='mh-chips'>
                {(report.recognized || []).length === 0 && <Text className='mh-chip-text'>没认出来盘子里的东西</Text>}
                {(report.recognized || []).map((x, i) => (
                  <Text key={i} className='mh-info-chip'>{x.name || x}{x.note ? '（' + x.note + '）' : ''}</Text>
                ))}
              </View>
              {isIngredients && !!report.product_guess && (
                <View>
                  <View className='mh-section-label'>产品推测</View>
                  <View className='mh-text-card'>
                    <View className='mh-text-line'>{textOf(report.product_guess)}</View>
                  </View>
                </View>
              )}
              {isIngredients && additiveChips.length > 0 && (
                <View>
                  <View className='mh-section-label'>添加剂提醒</View>
                  <View className='mh-chips'>
                    {additiveChips.map((t, i) => <Text key={i} className='mh-additive-chip'>{t}</Text>)}
                  </View>
                </View>
              )}
              {reportItems.map((it, i) => {
                const meta = LEVEL_META[it.level]
                const portion = it.portion ? String(it.portion).trim() : ''
                return (
                  <View key={it.name} className='mh-level' style={{ background: meta.bg, animationDelay: i < 6 ? (i * 40) + 'ms' : undefined }}>
                    <Text className='mh-level-emoji'>🍽️</Text>
                    <View className='mh-level-main'>
                      <View className='mh-level-name'>
                        {it.name} <Text style={{ color: meta.color, fontWeight: 800 }}>{meta.label}</Text>
                      </View>
                      {portion && it.level !== 'red' && (
                        <Text className='mh-portion-chip'>建议份量：{portion}</Text>
                      )}
                      {openNotes[it.name] && <View className='mh-level-reason'>{it.reason}</View>}
                      {it.level === 'red' && (
                        <View
                          className='mh-emergency-btn tap-scale'
                          hoverClass='tap-scale-active'
                          hoverStayTime={80}
                          onClick={() => setEmergencyFood(it.name)}
                        >已经误食了？看应急指引 ›</View>
                      )}
                    </View>
                    <Text className='mh-level-why' onClick={() => setOpenNotes((o) => ({ ...o, [it.name]: !o[it.name] }))}>
                      {openNotes[it.name] ? REASON_TOGGLE_TEXT.open : REASON_TOGGLE_TEXT.closed}
                    </Text>
                  </View>
                )
              })}
              {(report.nutrition || []).length > 0 && (
                <View>
                  <View className='mh-section-label'>营养构成</View>
                  <View className='mh-text-card'>
                    {(report.nutrition || []).map((t, i) => <View key={i} className='mh-text-line'>{t}</View>)}
                  </View>
                </View>
              )}
              {(report.suggestions || []).length > 0 && (
                <View>
                  <View className='mh-section-label'>后续建议</View>
                  <View className='mh-text-card'>
                    {(report.suggestions || []).map((t, i) => <View key={i} className='mh-text-line'>{t}</View>)}
                  </View>
                </View>
              )}
              {report.summary && <View className='mh-summary'>🐾 {report.summary}</View>}
              <View className='mh-disclaimer'>{report.disclaimer || DISCLAIMER}</View>
              <View className='mh-result-actions'>
                <Button className='mh-again-btn tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={reset}>重测一次</Button>
                {isQuick ? (
                  <Button className='mh-save-btn tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={savePending}>建档并保存本次记录</Button>
                ) : (
                  <Button className='mh-save-btn tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={save}>存入记录</Button>
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      )}

      <AnalyzingOverlay
        visible={analyzing || !!analyzeError}
        title={isIngredients ? '正在看配料表' : '正在看这顿饭'}
        steps={isIngredients
          ? ['上传照片', '识别配料表', '比对宠物档案', '生成建议']
          : ['上传照片', '识别食物', '比对宠物档案', '生成建议']}
        error={analyzeError}
        onRetry={() => { setAnalyzeError(''); analyze() }}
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
