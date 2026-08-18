import { useEffect, useMemo, useState } from 'react'
import { View, Text, Image, Button, ScrollView } from '@tarojs/components'
import Taro, { useDidShow, useShareAppMessage } from '@tarojs/taro'
import { getPets, addHistory } from '../../lib/api'
import { analyzePhoto } from '../../lib/ai'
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

const avatarOf = (type) => (type === '狗' ? dogAvatar : catAvatar)

export default function Photo () {
  const router = Taro.getCurrentInstance().router
  const initialId = router && router.params && router.params.id
  useShareAppMessage(() => shareOf('我给毛孩子的这顿饭拍了张照，你也来试试'))
  const [pets, setPets] = useState([])
  const [petId, setPetId] = useState(initialId || null)
  const [preview, setPreview] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [analyzeError, setAnalyzeError] = useState('')
  const [report, setReport] = useState(null)
  const [openNotes, setOpenNotes] = useState({})

  const load = () => {
    getPets().then((list) => {
      setPets(list)
      if (!list.some((p) => p.id === petId)) setPetId(list[0] ? list[0].id : null)
    }).catch(() => setPets([]))
  }

  useEffect(() => { load() }, []) // eslint-disable-line
  useDidShow(() => { load() })

  const pet = pets.find((p) => p.id === petId) || null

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
        const compressed = await Taro.compressImage({ src: path, quality: 60 })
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
    if (!pet || !preview || analyzing) return
    setAnalyzing(true)
    setAnalyzeError('')
    try {
      const data = await analyzePhoto(pet, preview)
      setReport(data)
    } catch (e) {
      setAnalyzeError((e && e.message) || '分析失败，稍后再试')
    } finally {
      setAnalyzing(false)
    }
  }

  const save = async () => {
    if (!pet || !report) return
    const names = Array.isArray(report.recognized) ? report.recognized.map((x) => x.name || x) : []
    try {
      await addHistory(pet.id, names, report, 'photo')
      Taro.showToast({ title: '已保存', icon: 'success' })
      setTimeout(() => Taro.navigateBack(), 600)
    } catch {
      Taro.showToast({ title: '保存失败', icon: 'none' })
    }
  }

  const reset = () => {
    setReport(null)
    setPreview('')
  }

  const reportItems = report
    ? ['red', 'yellow', 'green']
        .flatMap((level) => (report[level] || []).map((it) => ({ ...it, level })))
        .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level])
    : []

  return (
    <View className='mh-page'>
      <View className='mh-nav'>
        <View className='mh-nav-back' onClick={() => Taro.navigateBack()}>‹</View>
        <View className='mh-nav-title'>拍照分析</View>
        <View className='mh-nav-right' />
      </View>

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
            <View className='mh-banner-meta'>{pet.breed} · {pet.age || '年龄未知'} · {pet.weight}kg</View>
          </View>
          <View className='mh-banner-tag'>{pet.type === '狗' ? '🐶' : '🐱'}</View>
          <View className='mh-banner-edit' onClick={() => Taro.navigateTo({ url: '/pages/pet-form/index?id=' + pet.id })}>✎</View>
        </View>
      )}

      <View className='mh-center'>
        <View className='mh-title'>给它这顿饭拍张照</View>
        <View className='mh-sub'>营养师会先认出碗里有什么，再结合档案给出这顿的分析</View>
      </View>

      {!preview ? (
        <View className='mh-pick-grid'>
          <View className='mh-quick' onClick={() => pick('camera')}>
            <View className='mh-tile cam'>📷</View>
            <View className='name'>拍一张</View>
            <View className='desc'>用相机现拍</View>
          </View>
          <View className='mh-quick' onClick={() => pick('album')}>
            <View className='mh-tile album'>🖼️</View>
            <View className='name'>从相册选</View>
            <View className='desc'>已有照片</View>
          </View>
        </View>
      ) : (
        <View className='mh-preview-wrap'>
          <Image className='mh-preview' src={preview} mode='aspectFill' />
          <View className='mh-preview-actions'>
            <Button className='mh-rephoto' onClick={() => pick('camera')}>重拍</Button>
            <Button className='mh-analyze' loading={analyzing} onClick={analyze}>开始分析</Button>
          </View>
        </View>
      )}

      {report && (
        <View className='mh-mask'>
          <View className='mh-sheet mh-result-sheet'>
            <ScrollView scrollY className='mh-sheet-scroll'>
              <View className='mh-sheet-title'>📷 拍照分析结果{pet ? ' · ' + pet.name : ''}</View>
              {report.note && <View className='mh-photo-note'>{report.note}</View>}
              <View className='mh-section-label'>识别到</View>
              <View className='mh-chips'>
                {(report.recognized || []).length === 0 && <Text className='mh-chip-text'>没认出来盘子里的东西</Text>}
                {(report.recognized || []).map((x, i) => (
                  <Text key={i} className='mh-info-chip'>{x.name || x}{x.note ? '（' + x.note + '）' : ''}</Text>
                ))}
              </View>
              {reportItems.map((it) => {
                const meta = LEVEL_META[it.level]
                return (
                  <View key={it.name} className='mh-level' style={{ background: meta.bg }}>
                    <Text className='mh-level-emoji'>🍽️</Text>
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
              <View className='mh-disclaimer'>{report.disclaimer || 'AI 识别与建议仅供参考，拿不准的食物请先查证再喂。'}</View>
              <View className='mh-result-actions'>
                <Button className='mh-again-btn' onClick={reset}>再来一次</Button>
                <Button className='mh-save-btn' onClick={save}>保存这次分析</Button>
              </View>
            </ScrollView>
          </View>
        </View>
      )}

      <AnalyzingOverlay
        visible={analyzing || !!analyzeError}
        title='正在看这顿饭'
        steps={['上传照片', '识别食物', '比对宠物档案', '生成建议']}
        error={analyzeError}
        onRetry={() => { setAnalyzeError(''); analyze() }}
      />
    </View>
  )
}
