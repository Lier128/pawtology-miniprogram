import { useCallback, useEffect, useState } from 'react'
import { View, Text, Image, Input, ScrollView } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { addComment, getComments, getPost, toggleLike } from '../../lib/api'
import SkeletonList from '../../components/SkeletonList'
import './index.scss'

const pad = (n) => (n < 10 ? '0' + n : '' + n)

const timeText = (iso) => {
  const d = new Date(iso)
  const now = new Date()
  const diff = Math.floor((now - d) / 1000)
  if (diff < 60) return '刚刚'
  if (diff < 3600) return Math.floor(diff / 60) + ' 分钟前'
  if (diff < 86400 && d.toDateString() === now.toDateString()) return Math.floor(diff / 3600) + ' 小时前'
  const hm = pad(d.getHours()) + ':' + pad(d.getMinutes())
  if (d.toDateString() === now.toDateString()) return '今天 ' + hm
  if (d.getFullYear() === now.getFullYear()) return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm
  return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日'
}

const EMOJIS = ['🐶', '🐱', '🐰', '🦜', '🐹', '🐢']

export default function Comments () {
  const router = Taro.getCurrentInstance().router
  const postId = (router && router.params && router.params.id) || ''
  const [post, setPost] = useState(null)
  const [comments, setComments] = useState([])
  const [loading, setLoading] = useState(true)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [liked, setLiked] = useState(false)
  const [likeCount, setLikeCount] = useState(0)
  const [imgRatio, setImgRatio] = useState(0)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [p, list] = await Promise.all([
        getPost(postId).catch(() => null),
        getComments(postId).catch(() => [])
      ])
      if (p) {
        setPost(p)
        setLiked(!!p.isLiked)
        setLikeCount(p.like_count || 0)
      }
      setComments(Array.isArray(list) ? list : [])
    } finally {
      setLoading(false)
    }
  }, [postId])

  useEffect(() => { load() }, [load])
  useDidShow(() => { load() })

  const onLike = async () => {
    const prevLiked = liked
    const prevCount = likeCount
    setLiked(!prevLiked)
    setLikeCount(prevLiked ? Math.max(prevCount - 1, 0) : prevCount + 1)
    try {
      const r = await toggleLike(postId)
      setLiked(r.liked)
      setLikeCount(r.like_count)
    } catch {
      setLiked(prevLiked)
      setLikeCount(prevCount)
    }
  }

  const onComment = async () => {
    const t = text.trim()
    if (!t || sending) return
    setSending(true)
    try {
      const c = await addComment(postId, t)
      setComments((list) => [...list, c])
      setText('')
      setPost((p) => (p ? { ...p, comment_count: (p.comment_count || 0) + 1 } : p))
    } catch (e) {
      Taro.showToast({ title: ((e && e.message) || '评论失败').slice(0, 40), icon: 'none' })
    } finally {
      setSending(false)
    }
  }

  const onImgLoad = (e) => {
    const d = e.detail
    if (d && d.width && d.height) setImgRatio(d.width / d.height)
  }

  return (
    <View className='cm-page'>
      <ScrollView scrollY className='cm-scroll'>
        {loading && <SkeletonList rows={3} />}

        {!loading && post && (
          <View className='cm-post'>
            <View className='cm-post-head'>
              <View className='cm-post-avatar'>{(EMOJIS[(post.nickname || '毛孩子家长').length % EMOJIS.length])}</View>
              <View className='cm-post-meta'>
                <Text className='cm-post-name'>{post.nickname || '毛孩子家长'}</Text>
                <Text className='cm-post-time'>{timeText(post.created_at)}</Text>
              </View>
            </View>
            {post.content && <Text className='cm-post-content'>{post.content}</Text>}
            {post.image_url && (
              imgRatio > 0 && imgRatio < 0.7 ? (
                <View className='cm-post-img-cap'>
                  <Image className='cm-post-img-fit' src={post.image_url} mode='aspectFit' onLoad={onImgLoad} />
                </View>
              ) : (
                <Image className='cm-post-img' src={post.image_url} mode='widthFix' onLoad={onImgLoad} />
              )
            )}
            <View className={'cm-like' + (liked ? ' liked' : '')} onClick={onLike}>
              <Text>{liked ? '❤️ 已点赞' : '🤍 点赞'}</Text>
              {likeCount > 0 && <Text className='cm-like-num'>{likeCount}</Text>}
            </View>
          </View>
        )}

        <View className='cm-title'>全部评论 · {post ? (post.comment_count || 0) : comments.length}</View>

        {!loading && comments.length === 0 && (
          <View className='cm-empty'>
            <Text className='cm-empty-icon'>💬</Text>
            <Text className='cm-empty-text'>还没有评论，来抢沙发～</Text>
          </View>
        )}

        {comments.map((c) => (
          <View key={c.id} className='cm-item'>
            <View className='cm-item-avatar'>{(EMOJIS[(c.nickname || '毛孩子家长').length % EMOJIS.length])}</View>
            <View className='cm-item-main'>
              <Text className='cm-item-name'>{c.nickname || '毛孩子家长'}</Text>
              <Text className='cm-item-text'>{c.content}</Text>
              <Text className='cm-item-time'>{timeText(c.created_at)}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View className='cm-bar'>
        <Input
          className='cm-input'
          placeholder='友善评论，内容需通过安全检测'
          value={text}
          maxlength={200}
          onInput={(e) => setText(e.detail.value)}
        />
        <View className={'cm-send' + (sending ? ' loading' : '')} onClick={onComment}>{sending ? '…' : '发送'}</View>
      </View>
    </View>
  )
}
