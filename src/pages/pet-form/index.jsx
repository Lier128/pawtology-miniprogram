import { useEffect, useState } from 'react'
import { View, Text, Input, Button, Image, ScrollView } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { createPet, getPets, updatePet } from '../../lib/api'
import { DISEASES, HEALTHY_KEY, MAX_TRAIT_SELECT, PERSONALITY } from '../../lib/constants'
import { FIXED_USER_ID } from '../../lib/constants'
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../config/env'
import { ensurePrivacyAuthorized, showPrivacyGuide } from '../../lib/privacy'
import './index.scss'

const BREEDS = {
  '狗': ['柯基', '金毛', '拉布拉多', '泰迪', '比熊', '柴犬', '萨摩耶', '边牧', '哈士奇', '法斗'],
  '猫': ['英短', '美短', '布偶', '橘猫', '暹罗', '狸花', '缅因', '加菲', '田园猫']
}
const AGES = ['几个月', '1岁', '2岁', '3岁', '5岁+']
const WEIGHTS = [5, 10, 20, 30]
const GENDERS = [
  { value: '公', label: '弟弟', emoji: '🐕' },
  { value: '母', label: '妹妹', emoji: '🐈' },
  { value: '未设置', label: '保密', emoji: '🤫' }
]

const STEPS = [
  { key: 'name', q: '它叫什么名字？', hint: '先认识一下这位毛孩子', required: true },
  { key: 'type', q: '它是狗狗还是猫咪？', hint: '二选一，别选错啦', required: true },
  { key: 'breed', q: '什么品种呀？', hint: '不知道就选「混血/串串」', required: true },
  { key: 'age', q: '它几岁啦？', hint: '大约就行，不填也可以', required: false },
  { key: 'weight', q: '现在多重呀？', hint: '喂食剂量可要看体重', required: true },
  { key: 'gender', q: '是弟弟还是妹妹？', hint: '保密也可以的', required: false },
  { key: 'diseases', q: '它有什么健康情况吗？', hint: '多选，没有就选「健康没毛病」', required: false },
  { key: 'personality', q: '它的性格是什么样的？', hint: '多选，越像越准', required: false },
  { key: 'avatar', q: '拍张好看的照片吧！', hint: '不传头像也能建档', required: false }
]

const normalizeAge = (v) => {
  const t = String(v == null ? '' : v).trim()
  return /^\d+(\.\d+)?$/.test(t) ? t + '岁' : t
}

const EMPTY = { name: '', type: '', breed: '', age: '', weight: '', gender: '', diseases: [], personality: [] }

export default function PetForm () {
  const router = Taro.getCurrentInstance().router
  const id = router && router.params && router.params.id
  const [step, setStep] = useState(0)
  const [values, setValues] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [avatarPath, setAvatarPath] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const editing = !!id

  useEffect(() => {
    if (!id) return
    getPets().then((list) => {
      const pet = list.find((p) => p.id === id)
      if (pet) {
        setValues({
          name: pet.name || '',
          type: pet.type || '',
          breed: pet.breed || '',
          age: pet.age || '',
          weight: String(pet.weight == null ? '' : pet.weight),
          gender: pet.gender || '',
          diseases: Array.isArray(pet.diseases) ? pet.diseases : [],
          personality: Array.isArray(pet.personality) ? pet.personality : []
        })
        if (pet.avatar_url) setAvatarUrl(pet.avatar_url)
      }
    })
  }, [id])

  const set = (k, v) => setValues((s) => ({ ...s, [k]: v }))

  const toggleTrait = (key, value) => setValues((s) => {
    const arr = s[key] || []
    const next = arr.includes(value)
      ? arr.filter((v) => v !== value)
      : arr.length >= MAX_TRAIT_SELECT ? arr : [...arr, value]
    return { ...s, [key]: next }
  })

  const toggleDisease = (value) => setValues((s) => {
    const arr = s.diseases || []
    if (value === HEALTHY_KEY) {
      return { ...s, diseases: arr.includes(HEALTHY_KEY) ? [] : [HEALTHY_KEY] }
    }
    const next = arr.includes(value)
      ? arr.filter((v) => v !== value)
      : arr.length >= MAX_TRAIT_SELECT ? arr : [...arr, value]
    return { ...s, diseases: next.filter((v) => v !== HEALTHY_KEY) }
  })

  const cur = STEPS[step]
  const total = STEPS.length
  const canNext = (() => {
    switch (cur.key) {
      case 'name': return values.name.trim().length > 0
      case 'type': return values.type === '狗' || values.type === '猫'
      case 'breed': return values.breed.trim().length > 0
      case 'weight': return values.weight.trim() !== '' && Number(values.weight) > 0
      default: return true
    }
  })()

  const goNext = () => {
    if (!canNext) return
    if (step < total - 1) setStep(step + 1)
    else onSubmit()
  }

  const goBack = () => {
    if (step === 0) Taro.navigateBack()
    else setStep(step - 1)
  }

  const pickAvatar = async () => {
    try {
      await ensurePrivacyAuthorized()
      const res = await Taro.chooseMedia({ count: 1, mediaType: ['image'], sourceType: ['album', 'camera'], sizeType: ['compressed'] })
      const file = res.tempFiles && res.tempFiles[0]
      if (file && file.tempFilePath) {
        setAvatarPath(file.tempFilePath)
        setAvatarUrl('')
      }
    } catch (e) {
      const msg = (e && (e.errMsg || e.message)) || ''
      if (/privacy|隐私|authorize/i.test(msg)) {
        Taro.showModal({
          title: '需要先同意隐私保护指引',
          content: '上传头像需要用到相册/相机权限，请先阅读并同意《用户隐私保护指引》后再试。',
          confirmText: '去同意',
          cancelText: '查看指引',
          success: async (r) => {
            if (r.confirm) {
              try {
                await ensurePrivacyAuthorized()
                await pickAvatar()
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

  const uploadAvatarFor = async (petId) => {
    if (!avatarPath) return ''
    if (Taro.cloud) {
      try {
        const cloudPath = 'avatars/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg'
        const up = await Taro.cloud.uploadFile({ cloudPath, filePath: avatarPath })
        if (up && up.fileID) return up.fileID
      } catch (e) {}
    }
    try {
      const path = FIXED_USER_ID + '/' + petId + '-' + Date.now() + '.jpg'
      const up = await Taro.uploadFile({
        url: SUPABASE_URL + '/storage/v1/object/pet-avatars/' + path,
        filePath: avatarPath,
        name: 'file',
        header: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: 'Bearer ' + SUPABASE_ANON_KEY,
          'x-upsert': 'true'
        }
      })
      if (up.statusCode >= 200 && up.statusCode < 300) {
        return SUPABASE_URL + '/storage/v1/object/public/pet-avatars/' + path
      }
    } catch (e) {}
    return ''
  }

  const onSubmit = async () => {
    setSaving(true)
    try {
      const payload = {
        name: values.name.trim(),
        type: values.type,
        breed: values.breed.trim(),
        age: normalizeAge(values.age) || undefined,
        weight: Number(values.weight),
        gender: values.gender || '未设置',
        diseases: values.diseases,
        personality: values.personality
      }
      const pet = id ? await updatePet(id, payload) : await createPet(payload)
      const avatar = await uploadAvatarFor(pet.id)
      if (avatar) await updatePet(pet.id, { avatar_url: avatar })
      Taro.showToast({ title: '已保存', icon: 'success' })
      setTimeout(() => Taro.reLaunch({ url: '/pages/pets/index' }), 600)
    } catch (e) {
      Taro.showToast({ title: '保存失败：' + ((e && e.message) || '未知错误'), icon: 'none' })
    } finally {
      setSaving(false)
    }
  }

  const backLabel = step === 0 ? '返回' : '上一步'

  return (
    <View className='ptw'>
      <View className='ptw-top'>
        <View className='ptw-back' onClick={goBack}>
          <Text className='ptw-back-arrow'>‹</Text>
        </View>
        <View className='ptw-progress-wrap'>
          <View className='ptw-paws'>
            {STEPS.map((s, i) => (
              <Text key={s.key} className={'ptw-paw' + (i < step ? ' done' : i === step ? ' now' : '')}>🐾</Text>
            ))}
          </View>
          <View className='ptw-track'>
            <View className='ptw-track-fill' style={{ width: (((step + 1) / total) * 100) + '%' }} />
          </View>
        </View>
        <View className='ptw-count'>{step + 1}/{total}</View>
      </View>

      <ScrollView scrollY className='ptw-body'>
        <View className='ptw-step'>
          <Text className='ptw-question'>{cur.q}</Text>
          <Text className='ptw-hint'>{cur.hint}</Text>

          {cur.key === 'name' && (
            <Input className='ptw-input' placeholder='比如：年糕' value={values.name} onInput={(e) => set('name', e.detail.value)} />
          )}

          {cur.key === 'type' && (
            <View className='ptw-chips'>
              {[['狗', '🐶'], ['猫', '🐱']].map((item) => {
                const v = item[0]
                const e = item[1]
                const on = values.type === v
                return (
                  <View key={v} className={'ptw-chip' + (on ? ' active' : '')} onClick={() => set('type', v)}>
                    <Text className='ptw-chip-emoji'>{e}</Text>
                    <Text>{v === '狗' ? '狗狗' : '猫咪'}</Text>
                    {on && <Text className='ptw-chip-check'>✓</Text>}
                  </View>
                )
              })}
            </View>
          )}

          {cur.key === 'breed' && (
            <View>
              <Input className='ptw-input' placeholder={values.type === '猫' ? '比如：英短' : '比如：柯基'} value={values.breed} onInput={(e) => set('breed', e.detail.value)} />
              <View className='ptw-suggest'>
                {(BREEDS[values.type] || BREEDS['狗']).map((b) => (
                  <Text key={b} className={'ptw-sug' + (values.breed === b ? ' active' : '')} onClick={() => set('breed', b)}>{b}</Text>
                ))}
                <Text className={'ptw-sug' + (values.breed === '混血/串串' ? ' active' : '')} onClick={() => set('breed', '混血/串串')}>混血/串串</Text>
              </View>
            </View>
          )}

          {cur.key === 'age' && (
            <View>
              <View className='ptw-input-wrap'>
                <Input className='ptw-input' placeholder='如 4岁 或 8个月（只填数字默认按岁）' value={values.age} onInput={(e) => set('age', e.detail.value)} />
                {(values.age.trim() === '' || /^\d+(\.\d+)?$/.test(values.age.trim())) && <Text className='ptw-input-unit'>岁</Text>}
              </View>
              <View className='ptw-suggest'>
                {AGES.map((a) => (
                  <Text key={a} className={'ptw-sug' + (values.age === a ? ' active' : '')} onClick={() => set('age', a)}>{a}</Text>
                ))}
              </View>
            </View>
          )}

          {cur.key === 'weight' && (
            <View>
              <View className='ptw-input-wrap'>
                <Input className='ptw-input' type='digit' placeholder='比如：12.5' value={values.weight} onInput={(e) => set('weight', e.detail.value)} />
                <Text className='ptw-input-unit'>kg</Text>
              </View>
              <View className='ptw-suggest'>
                {WEIGHTS.map((w) => (
                  <Text key={w} className={'ptw-sug' + (String(w) === values.weight ? ' active' : '')} onClick={() => set('weight', String(w))}>{w}kg</Text>
                ))}
              </View>
            </View>
          )}

          {cur.key === 'gender' && (
            <View className='ptw-chips'>
              {GENDERS.map((g) => (
                <View key={g.value} className={'ptw-chip' + (values.gender === g.value ? ' active' : '')} onClick={() => set('gender', g.value)}>
                  <Text className='ptw-chip-emoji'>{g.emoji}</Text>
                  <Text>{g.label}</Text>
                  {values.gender === g.value && <Text className='ptw-chip-check'>✓</Text>}
                </View>
              ))}
            </View>
          )}

          {cur.key === 'diseases' && (
            <View className='ptw-multi'>
              <View className={'ptw-multi-card ptw-multi-healthy' + (values.diseases.includes(HEALTHY_KEY) ? ' active' : '')} onClick={() => toggleDisease(HEALTHY_KEY)}>
                <Text className='ptw-multi-emoji'>🍀</Text>
                <Text className='ptw-multi-label'>{HEALTHY_KEY}</Text>
                <Text className='ptw-multi-hint'>不用选其它项</Text>
                {values.diseases.includes(HEALTHY_KEY) && <Text className='ptw-multi-check'>✓</Text>}
              </View>
              {DISEASES.map((d) => {
                const on = values.diseases.includes(d.value)
                const disabled = !on && !values.diseases.includes(HEALTHY_KEY) && values.diseases.length >= MAX_TRAIT_SELECT
                return (
                  <View key={d.value} className={'ptw-multi-card' + (on ? ' active' : '') + (disabled ? ' disabled' : '')} onClick={() => toggleDisease(d.value)}>
                    <Text className='ptw-multi-emoji'>{d.emoji}</Text>
                    <Text className='ptw-multi-label'>{d.value}</Text>
                    <Text className='ptw-multi-hint'>{d.hint}</Text>
                    {on && <Text className='ptw-multi-check'>✓</Text>}
                  </View>
                )
              })}
            </View>
          )}

          {cur.key === 'personality' && (
            <View className='ptw-multi'>
              {PERSONALITY.map((p) => {
                const on = values.personality.includes(p.value)
                const disabled = !on && values.personality.length >= MAX_TRAIT_SELECT
                return (
                  <View key={p.value} className={'ptw-multi-card' + (on ? ' active' : '') + (disabled ? ' disabled' : '')} onClick={() => toggleTrait('personality', p.value)}>
                    <Text className='ptw-multi-emoji'>{p.emoji}</Text>
                    <Text className='ptw-multi-label'>{p.value}</Text>
                    {on && <Text className='ptw-multi-check'>✓</Text>}
                  </View>
                )
              })}
            </View>
          )}

          {cur.key === 'avatar' && (
            <View className='ptw-avatar' onClick={pickAvatar}>
              {(avatarPath || avatarUrl) ? (
                <Image className='ptw-avatar-img' src={avatarPath || avatarUrl} mode='aspectFill' />
              ) : (
                <View className='ptw-avatar-empty'>
                  <Text className='ptw-avatar-plus'>＋</Text>
                  <Text className='ptw-avatar-text'>拍照或从相册选一张</Text>
                </View>
              )}
              <Text className='ptw-avatar-hint'>点击{(avatarPath || avatarUrl) ? '更换' : '选择'}头像（可选）</Text>
            </View>
          )}
        </View>
      </ScrollView>

      <View className='ptw-bottom'>
        <View className='ptw-back ptw-back-solid' onClick={goBack}>
          <Text className='ptw-back-arrow'>‹</Text>
        </View>
        <Button className='ptw-next' disabled={!canNext || saving} loading={saving} onClick={goNext}>
          {step === total - 1 ? (editing ? '保存修改 ✓' : '完成建档 ✓') : '下一步 ›'}
        </Button>
      </View>
    </View>
  )
}
