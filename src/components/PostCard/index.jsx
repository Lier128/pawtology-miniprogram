import { useEffect, useState } from 'react'
import { View, Text, Image, Input } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { addComment, deletePost, getComments, reportPost, toggleLike } from '../../lib/api'
import { currentUserId } from '../../lib/auth'
import { hapticLight } from '../../lib/feedback'
import BrandModal from '../BrandModal'
import './index.scss'

const pad = (n) => (n < 10 ? '0' + n : '' + n)
const REPORT_REASONS = ['色情低俗', '违法信息', '算命迷信', '抽奖诈骗', '其他违规']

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

const renderContent = (content) => {
  const parts = String(content || '').split(/(#[^#\s]{1,20}#)/g)
  return parts.map((part, i) => {
    if (/^#[^#\s]{1,20}#$/.test(part)) {
      return <Text key={i} className='pc-hash'>{part}</Text>
    }
    return <Text key={i}>{part}</Text>
  })
}

export default function PostCard ({ post, onDeleted = () => {} }) {
  const [liked, setLiked] = useState(!!post.isLiked)
  const [likeCount, setLikeCount] = useState(post.like_count || 0)
  const [commentCount, setCommentCount] = useState(post.comment_count || 0)
  const [showComments, setShowComments] = useState(false)
  const [comments, setComments] = useState([])
  const [commentText, setCommentText] = useState('')
  const [sending, setSending] = useState(false)
  const [imgRatio, setImgRatio] = useState(0)
  const [showDelete, setShowDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  // 优先用服务端判定（isMine），本地 user_id 作兜底
  const isMine = post.isMine === true || !!(post.user_id && currentUserId() && post.user_id === currentUserId())

  useEffect(() => {
    setLiked(!!post.isLiked)
    setLikeCount(post.like_count || 0)
    setCommentCount(post.comment_count || 0)
  }, [post.id, post.isLiked, post.like_count, post.comment_count])

  const onLike = async () => {
    const prevLiked = liked
    const prevCount = likeCount
    // 萌小圈点赞轻震动（评审三、3）：只点赞触发，取消点赞不震
    if (!prevLiked) hapticLight()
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

  const onImgLoad = (e) => {
    const d = e.detail
    if (d && d.width && d.height) setImgRatio(d.width / d.height)
  }

  const onDelete = () => {
    setShowDelete(true)
  }

  const doDelete = async () => {
    if (deleting) return
    setDeleting(true)
    try {
      await deletePost(post.id)
      Taro.showToast({ title: '已删除', icon: 'success' })
      onDeleted()
    } catch (e) {
      Taro.showToast({ title: ((e && e.message) || '删除失败').slice(0, 40), icon: 'none' })
    } finally {
      setDeleting(false)
      setShowDelete(false)
    }
  }

  const onReport = () => {
    Taro.showActionSheet({
      itemList: REPORT_REASONS,
      success: async (r) => {
        if (r.tapIndex == null) return
        const reason = REPORT_REASONS[r.tapIndex] || '其他违规'
        try {
          await reportPost(post.id, reason)
          Taro.showToast({ title: '已举报，我们会尽快核实处理', icon: 'none' })
        } catch (e) {
          Taro.showToast({ title: ((e && e.message) || '举报失败').slice(0, 40), icon: 'none' })
        }
      }
    })
  }

  return (
    <View className='pc-card'>
      <View className='pc-head'>
        <View className='pc-avatar'>{(EMOJIS[(post.nickname || '毛孩子家长').length % EMOJIS.length])}</View>
        <View className='pc-meta'>
          <Text className='pc-name'>{post.nickname || '毛孩子家长'}</Text>
          <Text className='pc-time'>{timeText(post.created_at)}</Text>
        </View>
        {isMine
          ? <View className='pc-del' onClick={onDelete}>删除</View>
          : <View className='pc-report' onClick={onReport}>举报</View>}
      </View>
      {post.content && <Text className='pc-content'>{renderContent(post.content)}</Text>}
      {post.image_url && (
        imgRatio > 0 && imgRatio < 0.7 ? (
          <View className='pc-img-cap'>
            <Image className='pc-img-fit' src={post.image_url} mode='aspectFit' onLoad={onImgLoad} />
          </View>
        ) : (
          <Image className='pc-img' src={post.image_url} mode='widthFix' onLoad={onImgLoad} />
        )
      )}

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

      <BrandModal
        visible={showDelete}
        icon='🗑️'
        title='删除这条动态'
        content='删除后不可恢复，包括它的点赞和评论'
        confirmText='删除'
        tone='danger'
        loading={deleting}
        onConfirm={doDelete}
        onCancel={() => setShowDelete(false)}
      />
    </View>
  )
}
