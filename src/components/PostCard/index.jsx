import { useEffect, useState } from 'react'
import { View, Text, Image, Input } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { addComment, getComments, toggleLike } from '../../lib/api'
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

const renderContent = (content, goTag) => {
  const parts = String(content || '').split(/(#[^#\s]{1,20}#)/g)
  return parts.map((part, i) => {
    if (/^#[^#\s]{1,20}#$/.test(part)) {
      const tag = part.slice(1, -1)
      return (
        <Text key={i} className='pc-hash' onClick={(e) => { e.stopPropagation(); goTag(tag) }}>{part}</Text>
      )
    }
    return <Text key={i}>{part}</Text>
  })
}

export default function PostCard ({ post, goTag = () => {} }) {
  const [liked, setLiked] = useState(!!post.isLiked)
  const [likeCount, setLikeCount] = useState(post.like_count || 0)
  const [commentCount, setCommentCount] = useState(post.comment_count || 0)
  const [showComments, setShowComments] = useState(false)
  const [comments, setComments] = useState([])
  const [commentText, setCommentText] = useState('')
  const [sending, setSending] = useState(false)

  useEffect(() => {
    setLiked(!!post.isLiked)
    setLikeCount(post.like_count || 0)
    setCommentCount(post.comment_count || 0)
  }, [post.id, post.isLiked, post.like_count, post.comment_count])

  const onLike = async () => {
    const prevLiked = liked
    const prevCount = likeCount
    setLiked(!prevLiked)
    setLikeCount(prevLiked ? Math.max(prevCount - 1, 0) : prevCount + 1)
    try {
      const r = await toggleLike(post.id)
      setLiked(r.liked)
      setLikeCount(r.like_count)
    } catch {
      setLiked(prevLiked)
      setLikeCount(prevCount)
    }
  }

  const toggleComments = async () => {
    const next = !showComments
    setShowComments(next)
    if (next && comments.length === 0) {
      try {
        const list = await getComments(post.id)
        setComments(Array.isArray(list) ? list : [])
      } catch (e) {}
    }
  }

  const onComment = async () => {
    const text = commentText.trim()
    if (!text || sending) return
    setSending(true)
    try {
      const c = await addComment(post.id, text)
      setComments((list) => [...list, c])
      setCommentText('')
      setCommentCount((n) => n + 1)
    } catch (e) {
      Taro.showToast({ title: ((e && e.message) || '评论失败').slice(0, 40), icon: 'none' })
    } finally {
      setSending(false)
    }
  }

  const goAllComments = () => {
    Taro.navigateTo({ url: '/pages/comments/index?id=' + post.id })
  }

  return (
    <View className='pc-card'>
      <View className='pc-head'>
        <View className='pc-avatar'>{(EMOJIS[(post.nickname || '毛孩子家长').length % EMOJIS.length])}</View>
        <View className='pc-meta'>
          <Text className='pc-name'>{post.nickname || '毛孩子家长'}</Text>
          <Text className='pc-time'>{timeText(post.created_at)}</Text>
        </View>
      </View>
      {post.content && <Text className='pc-content'>{renderContent(post.content, goTag)}</Text>}
      {post.image_url && <Image className='pc-img' src={post.image_url} mode='aspectFill' />}

      <View className='pc-actions'>
        <View className={'pc-action' + (liked ? ' liked' : '')} onClick={onLike}>
          <Text className='pc-action-icon'>{liked ? '❤️' : '🤍'}</Text>
          <Text className='pc-action-num'>{likeCount > 0 ? likeCount : '点赞'}</Text>
        </View>
        <View className='pc-action' onClick={toggleComments}>
          <Text className='pc-action-icon'>💬</Text>
          <Text className='pc-action-num'>{commentCount > 0 ? commentCount : '评论'}</Text>
        </View>
      </View>

      {showComments && (
        <View className='pc-comments'>
          {comments.length === 0 && <Text className='pc-empty'>还没有评论，来抢沙发～</Text>}
          {comments.slice(0, 3).map((c) => (
            <View key={c.id} className='pc-comment'>
              <Text className='pc-comment-name'>{(EMOJIS[(c.nickname || '毛孩子家长').length % EMOJIS.length])} {c.nickname || '毛孩子家长'}</Text>
              <Text className='pc-comment-text'>{c.content}</Text>
            </View>
          ))}
          {commentCount > 3 && (
            <View className='pc-more' onClick={goAllComments}>查看全部 {commentCount} 条评论 ›</View>
          )}
          <View className='pc-input-row'>
            <Input
              className='pc-input'
              placeholder='说点什么…'
              value={commentText}
              maxlength={200}
              onInput={(e) => setCommentText(e.detail.value)}
            />
            <View className={'pc-send' + (sending ? ' loading' : '')} onClick={onComment}>{sending ? '…' : '发送'}</View>
          </View>
        </View>
      )}
    </View>
  )
}
