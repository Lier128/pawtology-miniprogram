import { useCallback, useEffect, useRef, useState } from 'react'
import { View, Text, Image, Input, Textarea, ScrollView, Picker } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { addMilestone, deleteMilestone, getMilestones, getPets, updateMilestone } from '../../lib/api'
import { ensurePrivacyAuthorized, showPrivacyGuide } from '../../lib/privacy'
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../config/env'
import SkeletonList from '../../components/SkeletonList'
import BrandModal from '../../components/BrandModal'
import './index.scss'

const pad = (n) => (n < 10 ? '0' + n : '' + n)
const todayStr = () => {
  const d = new Date()
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}
const fmtDay = (s) => {
  const d = new Date(s + 'T00:00:00')
  const now = new Date()
  const sameYear = d.getFullYear() === now.getFullYear()
  const md = (d.getMonth() + 1) + '月' + d.getDate() + '日'
  // 跨年补上年份，写成「2025年12月1日」，当年只写「12月1日」
  return sameYear ? md : d.getFullYear() + '年' + md
}

// v1.3 M7：路由预填参数可能被调用方 encodeURIComponent，解码失败时按原值兜底
const decodeParam = (v) => {
  if (!v) return ''
  try { return decodeURIComponent(v) } catch (e) { return v }
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

const uploadImage = async (tempPath) => {
  if (Taro.cloud) {
    try {
      const cloudPath = 'milestones/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg'
      const up = await Taro.cloud.uploadFile({ cloudPath, filePath: tempPath })
      if (up && up.fileID) return up.fileID
    } catch (e) {}
  }
  try {
    const path = 'milestones/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg'
    const up = await Taro.uploadFile({
      url: SUPABASE_URL + '/storage/v1/object/pet-images/' + path,
      filePath: tempPath,
      name: 'file',
      header: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: 'Bearer ' + SUPABASE_ANON_KEY,
        'x-upsert': 'true'
      }
    })
    if (up.statusCode >= 200 && up.statusCode < 300) {
      return SUPABASE_URL + '/storage/v1/object/public/pet-images/' + path
    }
  } catch (e) {}
  return ''
}

export default function Milestones () {
  const router = Taro.getCurrentInstance().router
  const initialId = router && router.params && router.params.id
  const prefillTitle = decodeParam(router && router.params && router.params.prefillTitle)
  const prefillDate = decodeParam(router && router.params && router.params.prefillDate)
  const [pets, setPets] = useState([])
  const [petId, setPetId] = useState(initialId || null)
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [showEdit, setShowEdit] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [form, setForm] = useState({ title: '', content: '', eventDate: todayStr(), imageUrl: '' })
  const [tempPath, setTempPath] = useState('')
  const savingRef = useRef(false)
  const loadedRef = useRef(false)
  const loadSeq = useRef(0)
  const prefillDoneRef = useRef(false)

  const load = useCallback(async () => {
    const seq = ++loadSeq.current
    if (!loadedRef.current) setLoading(true)
    getPets().then((listPets) => {
      if (seq !== loadSeq.current) return
      setPets(listPets)
      if (!listPets.some((p) => p.id === petId)) setPetId(listPets[0] ? listPets[0].id : null)
    }).catch(() => {})
    if (petId) {
      getMilestones(petId)
        .then((rows) => {
          if (seq !== loadSeq.current) return
          setList(Array.isArray(rows) ? rows : [])
        })
        .catch(() => {
          if (seq !== loadSeq.current) return
          setList([])
        })
        .finally(() => {
          if (seq !== loadSeq.current) return
          loadedRef.current = true
          setLoading(false)
        })
    } else {
      if (seq !== loadSeq.current) return
      setList([])
      loadedRef.current = true
      setLoading(false)
    }
  }, [petId])

  useEffect(() => { load() }, [load])
  useDidShow(() => { load() })

  // v1.3 M7：从健康档案「去记录」跳进来时自动打开「新增大事」，预填标题/日期；ref 保证只消费一次
  useEffect(() => {
    if (prefillDoneRef.current || !prefillTitle) return
    prefillDoneRef.current = true
    setEditingId(null)
    setForm({
      title: prefillTitle,
      content: '',
      eventDate: DATE_RE.test(prefillDate) ? prefillDate : todayStr(),
      imageUrl: ''
    })
    setTempPath('')
    setShowEdit(true)
  }, [])

  // 按日期分组（云函数已按 event_date 倒序）
  const groups = []
  list.forEach((m) => {
    const last = groups[groups.length - 1]
    if (last && last.date === m.event_date) {
      last.items.push(m)
    } else {
      groups.push({ date: m.event_date, items: [m] })
    }
  })

  const openAdd = () => {
    setEditingId(null)
    setForm({ title: '', content: '', eventDate: todayStr(), imageUrl: '' })
    setTempPath('')
    setShowEdit(true)
  }

  const openEdit = (m) => {
    setEditingId(m.id)
    setForm({ title: m.title || '', content: m.content || '', eventDate: m.event_date, imageUrl: m.image_url || '' })
    setTempPath('')
    setShowEdit(true)
  }

  const pickImage = async () => {
    try {
      await ensurePrivacyAuthorized()
      const res = await Taro.chooseMedia({
        count: 1,
        mediaType: ['image'],
        sourceType: ['album', 'camera'],
        sizeType: ['compressed']
      })
      const file = res.tempFiles && res.tempFiles[0]
      if (file && file.tempFilePath) setTempPath(file.tempFilePath)
    } catch (e) {
      const msg = (e && (e.errMsg || e.message)) || ''
      if (/privacy|隐私|authorize/i.test(msg)) {
        Taro.showModal({
          title: '需要先同意隐私保护指引',
          content: '添加图片需要使用相册/相机权限，请先阅读并同意《用户隐私保护指引》后再试。',
          confirmText: '去同意',
          cancelText: '查看指引',
          success: async (r) => {
            if (r.confirm) {
              try {
                await ensurePrivacyAuthorized()
                await pickImage()
              } catch (e2) {
                showPrivacyGuide()
              }
            } else {
              showPrivacyGuide()
            }
          }
        })
      } else {
        Taro.showToast({ title: msg ? msg.slice(0, 40) : '无法打开相册/相机', icon: 'none' })
      }
    }
  }

  const onSave = async () => {
    if (savingRef.current) return
    const title = form.title.trim()
    if (!title) {
      Taro.showToast({ title: '请填写大事标题', icon: 'none' })
      return
    }
    if (!form.eventDate) {
      Taro.showToast({ title: '请选择日期', icon: 'none' })
      return
    }
    savingRef.current = true
    setSaving(true)
    try {
      let imageUrl = form.imageUrl
      if (tempPath) {
        const url = await uploadImage(tempPath)
        if (!url) {
          Taro.showToast({ title: '图片上传失败，请重试', icon: 'none' })
          return
        }
        imageUrl = url
      }
      const payload = {
        title,
        content: form.content.trim(),
        eventDate: form.eventDate,
        imageUrl
      }
      if (editingId) {
        await updateMilestone(editingId, payload)
        Taro.showToast({ title: '已更新', icon: 'success' })
      } else {
        await addMilestone(petId, payload)
        Taro.showToast({ title: '已记录', icon: 'success' })
      }
      setShowEdit(false)
      load()
    } catch (e) {
      Taro.showToast({ title: ((e && e.message) || '保存失败').slice(0, 40), icon: 'none' })
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const doDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteMilestone(deleteTarget.id)
      Taro.showToast({ title: '已删除', icon: 'success' })
      setList((rows) => rows.filter((r) => r.id !== deleteTarget.id))
    } catch (e) {
      Taro.showToast({ title: ((e && e.message) || '删除失败').slice(0, 40), icon: 'none' })
    } finally {
      setDeleting(false)
      setDeleteTarget(null)
    }
  }

  const showImg = tempPath || form.imageUrl

  return (
    <View className='ms-page'>
      <View className='ms-nav'>
        <View className='ms-nav-back' onClick={() => Taro.navigateBack()}>‹</View>
        <View className='ms-nav-title'>宠物大事</View>
        <View className='ms-nav-right' />
      </View>

      {pets.length > 1 && (
        <ScrollView scrollX className='ms-pills'>
          {pets.map((p) => (
            <Text key={p.id} className={'ms-pill' + (p.id === petId ? ' on' : '')} onClick={() => setPetId(p.id)}>
              {p.name}
            </Text>
          ))}
        </ScrollView>
      )}

      {loading && <SkeletonList rows={3} />}

      {!loading && (
        <View className='ms-body'>
          {groups.length === 0 && (
            <View className='ms-empty'>
              <Text className='ms-empty-paw'>📖</Text>
              <Text className='ms-empty-title'>还没有大事记录</Text>
              <Text className='ms-empty-desc'>第一次叫妈妈、学会握手、绝育手术…都值得记下来</Text>
            </View>
          )}
          {groups.map((g, gi) => (
            <View key={g.date} className='ms-node'>
              <View className='ms-rail'>
                <View className='ms-dot' />
                {gi < groups.length - 1 && <View className='ms-line' />}
              </View>
              <View className='ms-day'>
                <Text className='ms-day-date'>{fmtDay(g.date)}</Text>
                {g.items.map((m) => (
                  <View key={m.id} className='ms-card'>
                    <View className='ms-card-head'>
                      <Text className='ms-card-title'>{m.title}</Text>
                      <View className='ms-card-actions'>
                        <Text className='ms-act' onClick={() => openEdit(m)}>✎</Text>
                        <Text className='ms-act del' onClick={() => setDeleteTarget(m)}>🗑</Text>
                      </View>
                    </View>
                    {m.content && <Text className='ms-card-content'>{m.content}</Text>}
                    {m.image_url && <Image className='ms-card-img' src={m.image_url} mode='aspectFill' />}
                  </View>
                ))}
              </View>
            </View>
          ))}
        </View>
      )}

      <View className='ms-fab' onClick={openAdd}>＋</View>

      {showEdit && (
        <View className='ms-mask' onClick={() => setShowEdit(false)}>
          <View className='ms-sheet' onClick={(e) => e.stopPropagation()}>
            <View className='ms-sheet-title'>{editingId ? '编辑大事' : '记录一件大事'}</View>
            <Input
              className='ms-input'
              placeholder='标题，如：学会握手啦'
              value={form.title}
              maxlength={40}
              onInput={(e) => setForm((s) => ({ ...s, title: e.detail.value }))}
            />
            <Textarea
              className='ms-textarea'
              placeholder='细节（可选）：当时什么场景、毛孩子的反应…'
              placeholderClass='ms-placeholder'
              maxlength={500}
              value={form.content}
              onInput={(e) => setForm((s) => ({ ...s, content: e.detail.value }))}
            />
            <View className='ms-row'>
              <Picker mode='date' value={form.eventDate} onChange={(e) => setForm((s) => ({ ...s, eventDate: e.detail.value }))}>
                <View className='ms-picker'>📅 {form.eventDate} ▾</View>
              </Picker>
              <View className='ms-pick-img' onClick={pickImage}>
                {showImg ? '换图' : '🖼 加图'}
              </View>
            </View>
            {showImg && (
              <View className='ms-img-preview'>
                <Image className='ms-img' src={tempPath || form.imageUrl} mode='aspectFill' />
                <View className='ms-img-del' onClick={() => { setTempPath(''); setForm((s) => ({ ...s, imageUrl: '' })) }}>✕</View>
              </View>
            )}
            <View className={'ms-save' + (saving ? ' loading' : '')} onClick={onSave}>
              {saving ? '保存中…' : '保存'}
            </View>
          </View>
        </View>
      )}

      <BrandModal
        visible={!!deleteTarget}
        icon='🗑️'
        title='删除大事'
        content={deleteTarget ? ('确定删除「' + deleteTarget.title + '」吗？删除后无法恢复。') : ''}
        confirmText='删除'
        tone='danger'
        loading={deleting}
        onConfirm={doDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </View>
  )
}
