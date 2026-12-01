import { useEffect, useState } from 'react'
import { View, Text, Image, Input, Button } from '@tarojs/components'
import Taro, { useDidShow, useShareAppMessage } from '@tarojs/taro'
import { getPets, getHistory, updateProfile } from '../../lib/api'
import { getUser, setUser, clearUser, isGuest, ensureLogin } from '../../lib/auth'
import { ensurePrivacyAuthorized, showPrivacyGuide } from '../../lib/privacy'
import { FIXED_USER_ID } from '../../lib/constants'
import { shareOf } from '../../lib/share'
import BrandModal from '../../components/BrandModal'
import catAvatar from '../../assets/cat-avatar.png'
import dogAvatar from '../../assets/dog-avatar.png'
import './index.scss'

export default function Profile () {
  const [user, setUserState] = useState(getUser())
  useShareAppMessage(() => shareOf())
  const [stats, setStats] = useState(null)
  const [editing, setEditing] = useState(false)
  const [nickname, setNickname] = useState('')
  const [heroAvatar, setHeroAvatar] = useState(Math.random() < 0.5 ? dogAvatar : catAvatar)
  const [saving, setSaving] = useState(false)
  const [showLogout, setShowLogout] = useState(false)

  const loadStats = () => {
    (async () => {
      try {
        const pets = await getPets()
        const rows = await Promise.all(pets.map((p) => getHistory(p.id).catch(() => [])))
        setStats({
          pets: pets.length,
          checks: rows.reduce((n, r) => n + r.length, 0),
          safe: rows.reduce((n, r) => n + r.reduce((m, h) => m + (Array.isArray(h.results && h.results.green) ? h.results.green.length : 0), 0), 0)
        })
      } catch {
        setStats({ pets: 0, checks: 0, safe: 0 })
      }
    })()
  }

  useEffect(() => { loadStats() }, [])
  useDidShow(() => { setUserState(getUser()) })

  const openEdit = () => {
    setNickname(user && user.nickname ? user.nickname : '')
    setEditing(true)
  }

  const onSave = async () => {
    if (!nickname.trim()) {
      Taro.showToast({ title: '请填写昵称', icon: 'none' })
      return
    }
    setSaving(true)
    try {
      // 游客模式且本地无用户记录时，补一个固定 user_id，保证 getUser() 能读到
      const next = { ...(user || {}), user_id: (user && user.user_id) || FIXED_USER_ID, nickname: nickname.trim() }
      setUser(next)
      setUserState(next)
      setEditing(false)
      // 同步到云端（登录用户），失败不影响本地保存
      try { await updateProfile({ nickname: nickname.trim() }) } catch (e) {}
      Taro.showToast({ title: '已保存', icon: 'success' })
    } catch {
      Taro.showToast({ title: '保存失败', icon: 'none' })
    } finally {
      setSaving(false)
    }
  }

  const pickAvatar = async () => {
    if (!Taro.cloud) {
      Taro.showToast({ title: '头像上传需在小程序内使用', icon: 'none' })
      return
    }
    try {
      await ensurePrivacyAuthorized()
      const res = await Taro.chooseMedia({ count: 1, mediaType: ['image'], sizeType: ['compressed'] })
      const file = res.tempFiles && res.tempFiles[0]
      if (!file || !file.tempFilePath) return
      let path = file.tempFilePath
      try {
        const compressed = await Taro.compressImage({ src: path, quality: 70 })
        if (compressed && compressed.tempFilePath) path = compressed.tempFilePath
      } catch (e) {}
      Taro.showLoading({ title: '上传中' })
      const cloudPath = 'user-avatars/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.png'
      const up = await Taro.cloud.uploadFile({ cloudPath, filePath: path })
      Taro.hideLoading()
      if (up && up.fileID) {
        const next = { ...(user || {}), user_id: (user && user.user_id) || FIXED_USER_ID, avatar: up.fileID }
        setUser(next)
        setUserState(next)
        try { await updateProfile({ avatar_url: up.fileID }) } catch (e) {}
        Taro.showToast({ title: '头像已更新', icon: 'success' })
      }
    } catch (e) {
      Taro.hideLoading()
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
        Taro.showToast({ title: msg ? msg.slice(0, 40) : '上传失败，请重试', icon: 'none' })
      }
    }
  }

  const doLogout = () => {
    clearUser()
    setUserState(null)
    Taro.reLaunch({ url: '/pages/pets/index' })
  }

  // 游客主动登录 / 登录失败后重试：force 跳过「一次会话只试一次」，失败保持游客模式
  const doGuestLogin = async () => {
    const ok = await ensureLogin({ force: true })
    if (ok) {
      setUserState(getUser())
      loadStats()
      Taro.showToast({ title: '已登录，云端同步已开启', icon: 'none', duration: 2000 })
    } else {
      Taro.showToast({ title: '登录没成功，点这里再试一次', icon: 'none', duration: 2000 })
    }
  }

  const onAccountSecurity = () => {
    if (!isGuest()) {
      Taro.showToast({ title: '已开启微信登录，数据已云端同步', icon: 'none' })
      return
    }
    doGuestLogin()
  }

  const guest = isGuest()
  const nicknameText = user && user.nickname ? user.nickname : '毛孩子家长'

  return (
    <View className='mh-page'>
      <View className='mh-nav'>
        <View className='mh-nav-back' onClick={() => Taro.navigateBack()}>‹</View>
        <View className='mh-nav-title'>个人中心</View>
        <View className='mh-nav-right' />
      </View>

      <View className='mh-hero'>
        <View className='mh-avatar-wrap tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={pickAvatar}>
          {user && user.avatar ? (
            <Image className='mh-avatar' src={user.avatar} mode='aspectFill' />
          ) : (
            <Image className='mh-avatar mh-avatar-line' src={heroAvatar} mode='aspectFit' />
          )}
          <View className='mh-avatar-edit'>📷</View>
        </View>
        <View className='mh-name'>{nicknameText}</View>
        {guest ? (
          <View className='mh-guest-chip mh-guest-chip-btn tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={doGuestLogin}>当前为游客模式 · 点此微信登录同步数据 ›</View>
        ) : (
          <View className='mh-guest-chip ok'>✓ 微信登录已开启</View>
        )}
        <View className='mh-edit-btn tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={openEdit}>✎ 编辑资料</View>
      </View>

      <View className='mh-stats'>
        <View className='mh-stat'><Text className='num'>{stats ? stats.pets : '–'}</Text><Text className='label'>只宝贝</Text></View>
        <View className='mh-stat'><Text className='num'>{stats ? stats.checks : '–'}</Text><Text className='label'>次安检</Text></View>
        <View className='mh-stat'><Text className='num'>{stats ? stats.safe : '–'}</Text><Text className='label'>项可以吃</Text></View>
      </View>

      <View className='mh-card mh-menu'>
        <View className='mh-menu-item tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={openEdit}>
          <Text className='ico cream'>📝</Text><Text className='txt'>编辑资料</Text><Text className='arrow'>›</Text>
        </View>
        <View className='mh-menu-item tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={onAccountSecurity}>
          <Text className='ico mint'>🔒</Text><Text className='txt'>账号与安全</Text>
          <Text className='sub'>{guest ? '游客模式' : '微信登录'}</Text><Text className='arrow'>›</Text>
        </View>
        <View className='mh-menu-item tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={() => Taro.navigateTo({ url: '/pages/about/index' })}>
          <Text className='ico peach'>🐾</Text><Text className='txt'>关于它食日记</Text><Text className='arrow'>›</Text>
        </View>
        {!guest && (
          <View className='mh-menu-item danger tap-scale' hoverClass='tap-scale-active' hoverStayTime={80} onClick={() => setShowLogout(true)}>
            <Text className='ico red'>⏻</Text><Text className='txt'>退出登录</Text>
          </View>
        )}
      </View>

      <View className='mh-foot'>它食日记 · 给毛孩子的每顿饭把关</View>

      {editing && (
        <View className='mh-mask' onClick={() => setEditing(false)}>
          <View className='mh-sheet' onClick={(e) => e.stopPropagation()}>
            <View className='mh-sheet-title'>编辑资料</View>
            <Input className='mh-input' placeholder='昵称' value={nickname} onInput={(e) => setNickname(e.detail.value)} maxlength={20} />
            <Button className='mh-save-btn' loading={saving} onClick={onSave}>保存</Button>
          </View>
        </View>
      )}
      <BrandModal
        visible={showLogout}
        icon='👋'
        title='退出登录'
        content='确定退出当前账号吗？退出后回到游客模式。'
        confirmText='退出'
        tone='danger'
        onConfirm={doLogout}
        onCancel={() => setShowLogout(false)}
      />
    </View>
  )
}
