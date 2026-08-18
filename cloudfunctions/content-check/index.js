const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const FIXED_USER_ID = '00000000-0000-0000-0000-000000000000'
const SUPABASE_URL = process.env.SUPABASE_URL
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
// 场景枚举：1 资料 / 2 评论 / 3 论坛 / 4 社交日志
const SCENE_FORUM = 3
const CONTENT_MAX = 500

async function supabase (path, options = {}) {
  const res = await fetch(SUPABASE_URL + path, {
    method: options.method || 'GET',
    headers: {
      apikey: SERVICE_KEY,
      Authorization: 'Bearer ' + SERVICE_KEY,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error('DB HTTP ' + res.status + ' ' + detail.slice(0, 160))
  }
  return res.json()
}

// 文本内容安全检测（2.0）
async function checkText (openid, content) {
  const res = await cloud.openapi.security.msgSecCheck({
    openid,
    scene: SCENE_FORUM,
    version: 2,
    content
  })
  return { errCode: res.errCode || res.errcode || 0, errMsg: res.errMsg || res.errmsg || '' }
}

// 图片内容安全检测（2.0，media_url 需为公网可访问 URL）
async function checkImage (openid, mediaUrl) {
  const res = await cloud.openapi.security.imgSecCheck({
    openid,
    scene: SCENE_FORUM,
    version: 2,
    media_url: mediaUrl
  })
  return { errCode: res.errCode || res.errcode || 0, errMsg: res.errMsg || res.errmsg || '' }
}

async function getUser (openid) {
  const rows = await supabase('/rest/v1/wx_users?select=id,nickname,avatar_url&openid=eq.' + encodeURIComponent(openid))
  if (Array.isArray(rows) && rows[0] && rows[0].id) {
    return { id: rows[0].id, nickname: rows[0].nickname || '毛孩子家长', avatar_url: rows[0].avatar_url || '' }
  }
  // 未建 wx_users（游客降级）时归属共享游客档案
  return { id: FIXED_USER_ID, nickname: '毛孩子家长', avatar_url: '' }
}

exports.main = async (event = {}) => {
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) return { ok: false, error: '参数不完整：缺少 openid' }
  const op = event.op
  try {
    let data
    switch (op) {
      case 'checkText': {
        const content = String(event.content || '').trim()
        if (!content) return { ok: false, error: '文本不能为空' }
        const r = await checkText(OPENID, content)
        return { ok: r.errCode === 0, code: r.errCode, error: r.errCode === 0 ? '' : '文本检测未通过', detail: r.errMsg }
      }
      case 'checkImage': {
        const mediaUrl = String(event.mediaUrl || '').trim()
        if (!/^https?:\/\//.test(mediaUrl)) return { ok: false, error: '图片地址不合法' }
        const r = await checkImage(OPENID, mediaUrl)
        return { ok: r.errCode === 0, code: r.errCode, error: r.errCode === 0 ? '' : '图片检测未通过', detail: r.errMsg }
      }
      case 'createPost': {
        const content = String(event.content || '').trim().slice(0, CONTENT_MAX)
        if (!content) return { ok: false, error: '内容不能为空' }
        const textRes = await checkText(OPENID, content)
        if (textRes.errCode !== 0) {
          return { ok: false, code: textRes.errCode, error: '内容包含敏感信息，请修改后重试', detail: textRes.errMsg }
        }
        let imageUrl = String(event.imageUrl || '').trim()
        if (imageUrl && !/^https?:\/\//.test(imageUrl)) {
          return { ok: false, error: '图片地址不合法' }
        }
        if (imageUrl) {
          const imgRes = await checkImage(OPENID, imageUrl)
          if (imgRes.errCode !== 0) {
            return { ok: false, code: imgRes.errCode, error: '图片包含敏感信息，请更换后再试', detail: imgRes.errMsg }
          }
        }
        const user = await getUser(OPENID)
        const rows = await supabase('/rest/v1/posts', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: {
            user_id: user.id,
            nickname: user.nickname,
            content,
            image_url: imageUrl || null
          }
        })
        data = Array.isArray(rows) ? rows[0] : rows
        break
      }
      case 'getPosts':
        data = await supabase('/rest/v1/posts?select=*&order=created_at.desc&limit=50')
        break
      default:
        return { ok: false, error: '未知操作: ' + op }
    }
    return { ok: true, data }
  } catch (e) {
    // 内容安全接口异常（超时/风控/配额等）：拒绝发布，保证合规
    return { ok: false, error: '内容检测服务繁忙，请稍后再试', detail: e.message || '' }
  }
}
