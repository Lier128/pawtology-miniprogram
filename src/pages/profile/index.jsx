import { useEffect, useState } from 'react'
import { View, Text, Image, Input, Button } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { getPets, getHistory } from '../../lib/api'
import { getUser, setUser, clearUser, isGuest } from '../../lib/auth'
import './index.scss'

export default function Profile () {
  const [user, setUserState] = useState(getUser())
  const [stats, setStats] = useState(null)
  const [editing, setEditing] = useState(false)
  const [nickname, setNickname] = useState('')
  const [saving, setSaving] = useState(false)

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
      const next = { ...(user || {}), nickname: nickname.trim() }
      setUser(next)
      setUserState(next)
      setEditing(false)
      Taro.showToast({ title: '已保存', icon: 'success' })
    } catch {
      Taro.showToast({ title: '保存失败', icon: 'none' })
    } finally {
      setSaving(false)
    }
  }

  const onLogout = async () => {
    const modal = await Taro.showModal({
      title: '退出登录',
      content: '确定退出当前账号吗？退出后回到游客模式。',
      confirmText: '退出',
      confirmColor: '#D64545'
    })
    if (!modal.confirm) return
    clearUser()
    setUserState(null)
    Taro.reLaunch({ url: '/pages/pets/index' })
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
        <View className='mh-avatar-wrap'>
          {user && user.avatar ? (
            <Image className='mh-avatar' src={user.avatar} mode='aspectFill' />
          ) : (
            <View className='mh-avatar mh-avatar-emoji'>🐾</View>
          )}
        </View>
        <View className='mh-name'>{nicknameText}</View>
        {guest ? (
          <View className='mh-guest-chip'>👤 游客模式（本地数据）</View>
        ) : (
          <View className='mh-guest-chip ok'>✓ 微信登录已开启</View>
        )}
        <View className='mh-edit-btn' onClick={openEdit}>✎ 编辑资料</View>
      </View>

      <View className='mh-stats'>
        <View className='mh-stat'><Text className='num'>{stats ? stats.pets : '–'}</Text><Text className='label'>只宝贝</Text></View>
        <View className='mh-stat'><Text className='num'>{stats ? stats.checks : '–'}</Text><Text className='label'>次安检</Text></View>
        <View className='mh-stat'><Text className='num'>{stats ? stats.safe : '–'}</Text><Text className='label'>项安全</Text></View>
      </View>

      <View className='mh-card mh-menu'>
        <View className='mh-menu-item' onClick={openEdit}>
          <Text className='ico cream'>📝</Text><Text className='txt'>编辑资料</Text><Text className='arrow'>›</Text>
        </View>
        <View className='mh-menu-item'>
          <Text className='ico mint'>🔒</Text><Text className='txt'>账号与安全</Text>
          <Text className='sub'>{guest ? '游客模式' : '微信登录'}</Text><Text className='arrow'>›</Text>
        </View>
        <View className='mh-menu-item' onClick={() => Taro.navigateTo({ url: '/pages/about/index' })}>
          <Text className='ico peach'>🐾</Text><Text className='txt'>关于 Pawtology</Text><Text className='arrow'>›</Text>
        </View>
        {!guest && (
          <View className='mh-menu-item danger' onClick={onLogout}>
            <Text className='ico red'>⏻</Text><Text className='txt'>退出登录</Text>
          </View>
        )}
      </View>

      <View className='mh-foot'>Pawtology · 给毛孩子的每顿饭把关</View>

      {editing && (
        <View className='mh-mask' onClick={() => setEditing(false)}>
          <View className='mh-sheet' onClick={(e) => e.stopPropagation()}>
            <View className='mh-sheet-title'>编辑资料</View>
            <Input className='mh-input' placeholder='昵称' value={nickname} onInput={(e) => setNickname(e.detail.value)} maxlength={20} />
            <Button className='mh-save-btn' loading={saving} onClick={onSave}>保存</Button>
          </View>
        </View>
      )}
    </View>
  )
}