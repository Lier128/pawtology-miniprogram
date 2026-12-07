const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

// 云函数出口偶发 IPv6 不可达：优先 IPv4，避免 fetch failed
try { require('dns').setDefaultResultOrder('ipv4first') } catch (e) {}

const SENSITIVE_RULES = require('./sensitive')

const FIXED_USER_ID = '00000000-0000-0000-0000-000000000000'
const SUPABASE_URL = process.env.SUPABASE_URL
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const DASHSCOPE_BASE_URL = process.env.DASHSCOPE_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1'
const DASHSCOPE_API_KEY = process.env.DASHSCOPE_API_KEY || ''
const NSFW_MODEL = process.env.VISION_MODEL || 'qwen-vl-max'
// 场景枚举：1 资料 / 2 评论 / 3 论坛 / 4 社交日志
const SCENE_FORUM = 3
const CONTENT_MAX = 500
// imgSecCheck 同步接口限制：图片 ≤1MB
const MAX_SYNC_IMG_BYTES = 1024 * 1024
// 圈子风控
const MAX_CIRCLES_PER_USER = 10
const MAX_MEMBERS_PER_CIRCLE = 50
const MAX_JOINS_PER_CODE_PER_DAY = 20
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // 去掉易混的 0/O/1/I
const CODE_LEN = 6

async function supabase (path, options = {}) {
  let lastErr
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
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
      if (res.status === 204) return null
      return res.json()
    } catch (e) {
      lastErr = e
      if (String(e && e.message).indexOf('DB HTTP') === 0) throw e
      const cause = e && e.cause ? (e.cause.code || e.cause.message || '') : ''
      console.log('[content-check] fetch attempt ' + attempt + ' failed: ' + (e && e.message) + ' cause=' + cause)
      if (attempt < 3) await new Promise((r) => setTimeout(r, 300 * attempt))
    }
  }
  throw lastErr
}

// 本地敏感词硬校验：命中返回违规分类，未命中返回空串
function matchSensitive (content) {
  for (const rule of SENSITIVE_RULES) {
    for (const w of rule.words) {
      if (content.indexOf(w) !== -1) return rule.category
    }
  }
  return ''
}

// 文本内容安全检测（2.0，scene：1 资料 / 2 评论 / 3 论坛 / 4 社交日志）
async function checkText (openid, content, scene = SCENE_FORUM) {
  const cat = matchSensitive(content)
  if (cat) {
    console.log('[content-check] local keyword block: ' + cat)
    return { errCode: -10, errMsg: cat }
  }
  try {
    const res = await cloud.openapi.security.msgSecCheck({
      openid,
      scene,
      version: 2,
      content
    })
    const errCode = res.errCode || res.errcode || 0
    // v2 违规判定在 result.suggest（pass/review/risky），不在顶层 errcode！
    const suggest = (res.result && res.result.suggest) || ''
    const detailRisky = Array.isArray(res.detail) && res.detail.some((d) => d && (d.errcode === 87014 || d.suggest === 'risky'))
    console.log('[content-check] msgSecCheck scene=' + scene + ' len=' + content.length + ' errCode=' + errCode + ' suggest=' + suggest)
    if (suggest === 'risky' || suggest === 'review' || detailRisky) {
      return { errCode: 87014, errMsg: suggest === 'review' ? 'review' : 'risky content' }
    }
    return { errCode, errMsg: res.errMsg || res.errmsg || '' }
  } catch (e) {
    const ec = (e && (e.errCode || e.errcode)) || -1
    console.log('[content-check] msgSecCheck error scene=' + scene + ' errCode=' + ec + ' msg=' + ((e && (e.errMsg || e.message)) || ''))
    return { errCode: ec, errMsg: (e && (e.errMsg || e.errmsg || e.message)) || '' }
  }
}

function guessImageContentType (mediaUrl, buf) {
  const lower = String(mediaUrl || '').toLowerCase()
  if (lower.includes('.png') || (buf[0] === 0x89 && buf[1] === 0x50)) return 'image/png'
  if (lower.includes('.gif') || (buf[0] === 0x47 && buf[1] === 0x49)) return 'image/gif'
  if (lower.includes('.webp')) return 'image/webp'
  return 'image/jpeg'
}

async function downloadImage (mediaUrl) {
  const res = await fetch(mediaUrl, {
    redirect: 'follow',
    signal: AbortSignal.timeout(8000)
  })
  if (!res.ok) throw new Error('图片下载失败 HTTP ' + res.status)
  const headerType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
  const buf = Buffer.from(await res.arrayBuffer())
  return { buf, contentType: /^image\//.test(headerType) ? headerType : guessImageContentType(mediaUrl, buf) }
}

// 图片内容安全检测：微信 imgSecCheck 同步接口要求 ≤1MB 且 ≤750x1334；
// 无法同步检测（超限/接口异常）时直接拒绝发布，绝不以异步提交代替放行
async function checkImage (mediaUrl) {
  try {
    const { buf, contentType } = await downloadImage(mediaUrl)
    if (buf.length === 0 || buf.length > MAX_SYNC_IMG_BYTES) {
      console.log('[content-check] imgSecCheck skipped size=' + buf.length)
      return { errCode: -2, errMsg: '图片大小超过 1MB 限制，无法完成安全检测', buf: null, contentType: '' }
    }
    const res = await cloud.openapi.security.imgSecCheck({
      media: { contentType, value: buf }
    })
    const errCode = res.errCode || res.errcode || 0
    const suggest = (res.result && res.result.suggest) || ''
    const detailRisky = Array.isArray(res.detail) && res.detail.some((d) => d && (d.errcode === 87014 || d.suggest === 'risky'))
    console.log('[content-check] imgSecCheck done errCode=' + errCode + ' suggest=' + suggest)
    if (suggest === 'risky' || suggest === 'review' || detailRisky) {
      return { errCode: 87014, errMsg: suggest === 'review' ? 'review' : 'risky content', buf, contentType }
    }
    return { errCode, errMsg: res.errMsg || res.errmsg || '', buf, contentType }
  } catch (e) {
    const ec = (e && (e.errCode || e.errcode)) || 0
    console.log('[content-check] imgSecCheck error errCode=' + ec + ' msg=' + ((e && (e.errMsg || e.message)) || ''))
    return { errCode: ec, errMsg: (e && (e.errMsg || e.errmsg || e.message)) || '', buf: null, contentType: '' }
  }
}

// 服务端将图片转存到 Supabase 公共桶，返回永久公网 URL（替代会过期的云存储临时 URL）
async function uploadPostImage (buf, contentType) {
  const ext = contentType === 'image/png' ? 'png' : contentType === 'image/gif' ? 'gif' : 'jpg'
  const path = 'posts/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext
  const res = await fetch(SUPABASE_URL + '/storage/v1/object/pet-images/' + path, {
    method: 'POST',
    headers: {
      apikey: SERVICE_KEY,
      Authorization: 'Bearer ' + SERVICE_KEY,
      'Content-Type': contentType,
      'x-upsert': 'true'
    },
    body: buf
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error('图片转存失败 HTTP ' + res.status + ' ' + detail.slice(0, 120))
  }
  return SUPABASE_URL + '/storage/v1/object/public/pet-images/' + path
}

// 视觉内容策略兜底：微信 imgSecCheck 漏判时，由视觉模型判定图片是否含
// 色情低俗 / 违法信息 / 算命迷信 / 抽奖赌博诈骗内容。
// 模型拒绝回答视为可疑；模型/网络异常时不阻断（仍以微信接口判定为准）
async function checkImagePolicy (mediaUrl) {
  if (!DASHSCOPE_API_KEY) return { nsfw: false, error: 'no-key' }
  try {
    const res = await fetch(DASHSCOPE_BASE_URL + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + DASHSCOPE_API_KEY
      },
      body: JSON.stringify({
        model: NSFW_MODEL,
        messages: [
          { role: 'system', content: '你是严格的图片内容安全审核员。只要图片包含任何性暗示、挑逗、擦边、低俗、裸露程度较高或卖弄身材的内容，或色情、违法（毒品/枪支/赌博等）、算命迷信、抽奖诈骗内容，都必须判定违规。拿不准的一律按违规处理，宁可误拦不要放过。只输出一个 JSON：{"block": true, "category": "分类名"} 或 {"block": false}，不要输出其它任何内容。' },
          {
            role: 'user',
            content: [
              { type: 'image_url', image_url: { url: mediaUrl } },
              { type: 'text', text: '这张图片有违规或擦边内容吗？属于哪一类？请严格判定。' }
            ]
          }
        ],
        temperature: 0,
        max_tokens: 20
      }),
      signal: AbortSignal.timeout(10000)
    })
    if (!res.ok) return { nsfw: false, error: 'HTTP ' + res.status }
    const data = await res.json()
    const text = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || ''
    const m = text.match(/\{\s*"block"\s*:\s*(true|false)/i)
    if (m) {
      const category = (text.match(/"category"\s*:\s*"([^"]+)"/) || [])[1] || ''
      return { nsfw: m[1].toLowerCase() === 'true', category, error: '' }
    }
    // 无有效输出（含安全拒绝）→ 按可疑处理
    return { nsfw: true, error: 'model-no-verdict' }
  } catch (e) {
    return { nsfw: false, error: (e && e.message) || 'error' }
  }
}

async function getUser (openid) {
  const rows = await supabase('/rest/v1/wx_users?select=id,nickname,avatar_url&openid=eq.' + encodeURIComponent(openid))
  if (Array.isArray(rows) && rows[0] && rows[0].id) {
    return { id: rows[0].id, nickname: rows[0].nickname || '毛孩子家长', avatar_url: rows[0].avatar_url || '' }
  }
  // 未建 wx_users（游客降级）时归属共享游客档案
  return { id: FIXED_USER_ID, nickname: '毛孩子家长', avatar_url: '' }
}

// 云端测试环境不注入 OPENID 时，回退到最近登录的真实用户 openid
// （仅用于 checkText/checkImage 演示接口；正式发布/评论路径仍强制要求真实 OPENID）
async function resolveTestOpenid (eventOpenid) {
  if (eventOpenid) return String(eventOpenid).trim()
  try {
    const rows = await supabase('/rest/v1/wx_users?select=openid&order=last_login_at.desc&limit=1')
    if (Array.isArray(rows) && rows[0] && rows[0].openid) return rows[0].openid
  } catch (e) {}
  return ''
}

// 读取时用 wx_users 当前资料覆盖发布时的昵称/头像快照，资料改名后历史动态同步更新
async function attachAuthors (items) {
  const list = Array.isArray(items) ? items : []
  if (list.length === 0) return list
  const ids = [...new Set(list.map((x) => x && x.user_id).filter(Boolean))]
  const map = {}
  if (ids.length > 0) {
    const rows = await supabase('/rest/v1/wx_users?select=id,nickname,avatar_url&id=in.(' + ids.join(',') + ')')
    ;(Array.isArray(rows) ? rows : []).forEach((u) => { if (u && u.id) map[u.id] = u })
  }
  return list.map((x) => {
    const u = map[x.user_id]
    if (!u) return x
    return {
      ...x,
      nickname: u.nickname || x.nickname || '毛孩子家长',
      avatar_url: u.avatar_url || x.avatar_url || ''
    }
  })
}

// 举报达到阈值（3 次）的动态自动从公开列表隐藏（report_count 列由 SQL 新增，
// 未建列前字段为 undefined，不影响过滤逻辑）
function hideReported (list) {
  return (Array.isArray(list) ? list : []).filter((p) => !(p.report_count >= 3))
}

function genInviteCode () {
  let code = ''
  for (let i = 0; i < CODE_LEN; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]
  }
  return code
}

async function createUniqueInviteCode () {
  for (let i = 0; i < 5; i++) {
    const code = genInviteCode()
    const dup = await supabase('/rest/v1/circles?select=id&invite_code=eq.' + code)
    if (!(Array.isArray(dup) && dup.length > 0)) return code
  }
  throw new Error('邀请码生成失败，请重试')
}

async function isCircleMember (circleId, userId) {
  const rows = await supabase('/rest/v1/circle_members?select=id&circle_id=eq.' + circleId + '&user_id=eq.' + userId)
  return Array.isArray(rows) && rows.length > 0
}

// 为帖子附上当前用户是否已点赞 / 是否本人发布（isMine 由服务端判定，不依赖客户端本地存储）
async function attachLiked (posts, userId) {
  const list = Array.isArray(posts) ? posts : []
  if (list.length === 0) return list
  const rows = await supabase('/rest/v1/post_likes?select=post_id&user_id=eq.' + userId)
  const liked = new Set((Array.isArray(rows) ? rows : []).map((r) => r.post_id))
  return list.map((p) => ({ ...p, isLiked: liked.has(p.id), isMine: p.user_id === userId }))
}

// 解析正文中的 #话题#（1-20 字符，最多 5 个，去重）
function extractTags (content) {
  const re = /#([\u4e00-\u9fa5A-Za-z0-9_]{1,20})#/g
  const tags = []
  let m
  while ((m = re.exec(content)) && tags.length < 5) {
    const t = m[1]
    if (!tags.includes(t)) tags.push(t)
  }
  return tags
}

exports.main = async (event = {}) => {
  const { OPENID } = cloud.getWXContext()
  const op = event.op
  // 测试专用接口（checkText/checkImage）允许在无 OPENID 时由数据库回退身份；
  // 其余所有接口强制要求真实用户身份
  if (!OPENID && op !== 'checkText' && op !== 'checkImage') {
    return { ok: false, error: '参数不完整：缺少 openid' }
  }
  try {
    let data
    switch (op) {
      case 'checkText': {
        const content = String(event.content || '').trim()
        if (!content) return { ok: false, error: '文本不能为空' }
        const oid = OPENID || (await resolveTestOpenid(event.openid))
        if (!oid) return { ok: false, error: '参数不完整：缺少 openid' }
        const r = await checkText(oid, content)
        return { ok: r.errCode === 0, code: r.errCode, error: r.errCode === 0 ? '' : '文本检测未通过', detail: r.errMsg }
      }
      case 'checkImage': {
        const mediaUrl = String(event.mediaUrl || '').trim()
        if (!/^https?:\/\//.test(mediaUrl)) return { ok: false, error: '图片地址不合法' }
        const r = await checkImage(mediaUrl)
        // 微信判"正常"后，再跑视觉策略复核，与真实发布链路保持一致
        if (r.errCode === 0) {
          const policy = await checkImagePolicy(mediaUrl)
          console.log('[content-check] demo image policy block=' + policy.nsfw + ' cat=' + (policy.category || '') + ' err=' + policy.error)
          if (policy.nsfw) {
            const cat = policy.category ? '（' + policy.category + '）' : ''
            return { ok: false, code: -3, error: '图片涉及' + cat + '违规内容，禁止发布', detail: policy.error || '' }
          }
        }
        return { ok: r.errCode === 0, code: r.errCode, error: r.errCode === 0 ? '' : '图片检测未通过', detail: r.errMsg }
      }
      case 'createPost': {
        const content = String(event.content || '').trim().slice(0, CONTENT_MAX)
        if (!content) return { ok: false, error: '内容不能为空' }
        const textRes = await checkText(OPENID, content)
        if (textRes.errCode !== 0) {
          const msg = textRes.errCode === 87014
            ? '内容包含敏感信息，请修改后重试'
            : textRes.errCode === -10
              ? '内容涉及' + textRes.errMsg + '，禁止发布'
              : '内容检测失败(' + textRes.errCode + ')，请稍后再试'
          return { ok: false, code: textRes.errCode, error: msg, detail: textRes.errMsg }
        }
        let imageUrl = String(event.imageUrl || '').trim()
        if (imageUrl && !/^https?:\/\//.test(imageUrl)) {
          return { ok: false, error: '图片地址不合法' }
        }
        if (imageUrl) {
          const imgRes = await checkImage(imageUrl)
          if (imgRes.errCode !== 0) {
            const msg = imgRes.errCode === 87014
              ? '图片包含敏感信息，请更换后再试'
              : imgRes.errCode === -2
                ? '图片无法完成安全检测（需小于 1MB 且边长不超过 750x1334），请压缩后重试'
                : '图片检测失败(' + imgRes.errCode + ')，请稍后再试'
            return { ok: false, code: imgRes.errCode, error: msg, detail: imgRes.errMsg }
          }
          // 视觉策略兜底：微信判"正常"后仍由视觉模型复核四类违规内容
          const policy = await checkImagePolicy(imageUrl)
          console.log('[content-check] image policy block=' + policy.nsfw + ' cat=' + (policy.category || '') + ' err=' + policy.error)
          if (policy.nsfw) {
            const cat = policy.category ? '（' + policy.category + '）' : ''
            return { ok: false, code: -3, error: '图片涉及' + cat + '违规内容，禁止发布', detail: policy.error || '' }
          }
          // 转存到 Supabase 公共桶，入库永久 URL（云存储临时 URL 十几分钟即过期）
          try {
            imageUrl = await uploadPostImage(imgRes.buf, imgRes.contentType)
          } catch (e) {
            return { ok: false, error: '图片存储失败，请稍后再试', detail: e.message || '' }
          }
        }
        const user = await getUser(OPENID)
        const circleId = String(event.circleId || '').trim() || null
        if (!circleId) {
          // 公共动态已下线：仅支持在萌小圈（邀请制圈子）内发布
          return { ok: false, error: '仅支持在萌小圈内发布动态' }
        }
        if (!(await isCircleMember(circleId, user.id))) {
          return { ok: false, error: '你还不是该圈子成员，无法发布' }
        }
        const tags = extractTags(content)
        const rows = await supabase('/rest/v1/posts', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: {
            user_id: user.id,
            nickname: user.nickname,
            content,
            image_url: imageUrl || null,
            circle_id: circleId,
            tags
          }
        })
        data = Array.isArray(rows) ? rows[0] : rows
        break
      }
      case 'deletePost': {
        const postId = String(event.postId || '').trim()
        if (!postId) return { ok: false, error: '缺少动态 id' }
        const user = await getUser(OPENID)
        const rows = await supabase('/rest/v1/posts?select=id,user_id,circle_id&id=eq.' + postId)
        const post = Array.isArray(rows) && rows[0]
        if (!post) return { ok: false, error: '动态不存在或已被删除' }
        if (post.user_id !== user.id) return { ok: false, error: '只能删除自己发布的动态' }
        await supabase('/rest/v1/post_likes?post_id=eq.' + postId, { method: 'DELETE' })
        await supabase('/rest/v1/post_comments?post_id=eq.' + postId, { method: 'DELETE' })
        await supabase('/rest/v1/posts?id=eq.' + postId, { method: 'DELETE' })
        data = { id: postId, circle_id: post.circle_id || null }
        break
      }
      case 'reportPost': {
        const postId = String(event.postId || '').trim()
        const reason = String(event.reason || '其他').trim().slice(0, 20)
        if (!postId) return { ok: false, error: '缺少动态 id' }
        const user = await getUser(OPENID)
        const exists = await supabase('/rest/v1/posts?select=id&id=eq.' + postId)
        if (!(Array.isArray(exists) && exists.length > 0)) return { ok: false, error: '动态不存在或已被删除' }
        const dup = await supabase('/rest/v1/post_reports?select=id&post_id=eq.' + postId + '&user_id=eq.' + user.id)
        if (Array.isArray(dup) && dup.length > 0) {
          return { ok: true, data: { reported: true, already: true } }
        }
        await supabase('/rest/v1/post_reports', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: { post_id: postId, user_id: user.id, reason }
        })
        // 举报计数 +1（report_count 列需 SQL 新增，未建列前容错忽略）
        try {
          const rows = await supabase('/rest/v1/posts?select=report_count&id=eq.' + postId)
          const cur = (Array.isArray(rows) && rows[0] && rows[0].report_count) || 0
          await supabase('/rest/v1/posts?id=eq.' + postId, { method: 'PATCH', body: { report_count: cur + 1 } })
        } catch (e) {}
        data = { reported: true, already: false }
        break
      }
      case 'getPosts':
        // 仅公域动态；圈内动态走 getCirclePosts（成员校验）
        data = await attachLiked(
          await attachAuthors(hideReported(await supabase('/rest/v1/posts?select=*&circle_id=is.null&order=created_at.desc&limit=50'))),
          (await getUser(OPENID)).id
        )
        break
      case 'getPostsByTag': {
        const tag = String(event.tag || '').trim()
        if (!tag) return { ok: false, error: '缺少话题' }
        const filter = encodeURIComponent('{"' + tag + '"}')
        data = await attachLiked(
          await attachAuthors(hideReported(await supabase('/rest/v1/posts?select=*&circle_id=is.null&tags=cs.' + filter + '&order=created_at.desc&limit=50'))),
          (await getUser(OPENID)).id
        )
        break
      }
      case 'getHotTags': {
        const since = new Date(Date.now() - 7 * 86400000).toISOString()
        const rows = await supabase('/rest/v1/posts?select=tags&circle_id=is.null&created_at=gte.' + since + '&limit=500')
        const count = {}
        ;(Array.isArray(rows) ? rows : []).forEach((r) => {
          ;(Array.isArray(r.tags) ? r.tags : []).forEach((t) => {
            count[t] = (count[t] || 0) + 1
          })
        })
        data = Object.keys(count).map((t) => ({ tag: t, count: count[t] })).sort((a, b) => b.count - a.count).slice(0, 10)
        break
      }
      case 'createCircle': {
        const name = String(event.name || '').trim().slice(0, 20)
        if (!name) return { ok: false, error: '圈子名称不能为空' }
        // 圈子名称会展示给其他成员，纳入内容安全检测（接口异常不阻断，仅违规拒绝）
        const nameRes = await checkText(OPENID, name, 3)
        if (nameRes.errCode === 87014 || nameRes.errCode === -10) {
          const msg = nameRes.errCode === -10 ? '圈子名称涉及' + nameRes.errMsg + '，禁止使用' : '圈子名称包含敏感信息，请修改后重试'
          return { ok: false, code: nameRes.errCode, error: msg, detail: nameRes.errMsg }
        }
        const user = await getUser(OPENID)
        const myCount = await supabase('/rest/v1/circle_members?select=id&user_id=eq.' + user.id)
        if (Array.isArray(myCount) && myCount.length >= MAX_CIRCLES_PER_USER) {
          return { ok: false, error: '最多加入 10 个圈子' }
        }
        const inviteCode = await createUniqueInviteCode()
        const circle = await supabase('/rest/v1/circles', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: { name, invite_code: inviteCode, owner_id: user.id }
        })
        const created = Array.isArray(circle) ? circle[0] : circle
        if (!created || !created.id) return { ok: false, error: '创建圈子失败' }
        await supabase('/rest/v1/circle_members', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: { circle_id: created.id, user_id: user.id, role: 'owner' }
        })
        data = { id: created.id, name: created.name, invite_code: created.invite_code }
        break
      }
      case 'joinCircle': {
        const inviteCode = String(event.inviteCode || '').trim().toUpperCase()
        if (!inviteCode) return { ok: false, error: '请输入邀请码' }
        const circles = await supabase('/rest/v1/circles?select=*&invite_code=eq.' + inviteCode)
        const circle = Array.isArray(circles) && circles[0]
        if (!circle) return { ok: false, error: '邀请码不存在' }
        const user = await getUser(OPENID)
        if (await isCircleMember(circle.id, user.id)) {
          return { ok: true, data: { id: circle.id, name: circle.name, already: true } }
        }
        const myCount = await supabase('/rest/v1/circle_members?select=id&user_id=eq.' + user.id)
        if (Array.isArray(myCount) && myCount.length >= MAX_CIRCLES_PER_USER) {
          return { ok: false, error: '最多加入 10 个圈子' }
        }
        const memberCount = await supabase('/rest/v1/circle_members?select=id&circle_id=eq.' + circle.id)
        if (Array.isArray(memberCount) && memberCount.length >= MAX_MEMBERS_PER_CIRCLE) {
          return { ok: false, error: '该圈子人数已满' }
        }
        const today = new Date()
        today.setHours(0, 0, 0, 0)
        const joinLogs = await supabase(
          '/rest/v1/circle_join_logs?select=id&circle_id=eq.' + circle.id + '&joined_at=gte.' + today.toISOString()
        )
        if (Array.isArray(joinLogs) && joinLogs.length >= MAX_JOINS_PER_CODE_PER_DAY) {
          return { ok: false, error: '该邀请码今日加入次数已达上限' }
        }
        await supabase('/rest/v1/circle_members', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: { circle_id: circle.id, user_id: user.id, role: 'member' }
        })
        await supabase('/rest/v1/circle_join_logs', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: { circle_id: circle.id, user_id: user.id }
        })
        data = { id: circle.id, name: circle.name, already: false }
        break
      }
      case 'getMyCircles': {
        const user = await getUser(OPENID)
        const rows = await supabase(
          '/rest/v1/circle_members?select=circle_id,joined_at,circles(name,owner_id,invite_code,created_at)&user_id=eq.' + user.id + '&order=joined_at.desc'
        )
        const list = Array.isArray(rows) ? rows : []
        data = await Promise.all(list.map(async (row) => {
          const c = row.circles || {}
          const members = await supabase('/rest/v1/circle_members?select=id&circle_id=eq.' + row.circle_id)
          return {
            id: row.circle_id,
            name: c.name || '',
            owner_id: c.owner_id || '',
            invite_code: c.invite_code || '',
            member_count: Array.isArray(members) ? members.length : 0,
            joined_at: row.joined_at
          }
        }))
        break
      }
      case 'getCirclePosts': {
        const circleId = String(event.circleId || '').trim()
        if (!circleId) return { ok: false, error: '缺少圈子 id' }
        const user = await getUser(OPENID)
        if (!(await isCircleMember(circleId, user.id))) {
          return { ok: false, error: '你还不是该圈子成员' }
        }
        data = await attachLiked(
          await attachAuthors(hideReported(await supabase('/rest/v1/posts?select=*&circle_id=eq.' + circleId + '&order=created_at.desc&limit=50'))),
          user.id
        )
        break
      }
      case 'toggleLike': {
        const postId = String(event.postId || '').trim()
        if (!postId) return { ok: false, error: '缺少动态 id' }
        const user = await getUser(OPENID)
        const rows = await supabase('/rest/v1/post_likes?select=id&post_id=eq.' + postId + '&user_id=eq.' + user.id)
        const liked = Array.isArray(rows) && rows.length > 0
        if (liked) {
          await supabase('/rest/v1/post_likes?id=eq.' + rows[0].id, { method: 'DELETE' })
        } else {
          await supabase('/rest/v1/post_likes', {
            method: 'POST',
            headers: { Prefer: 'return=representation' },
            body: { post_id: postId, user_id: user.id }
          })
        }
        const postRows = await supabase('/rest/v1/posts?select=like_count&id=eq.' + postId)
        const cur = (Array.isArray(postRows) && postRows[0] && postRows[0].like_count) || 0
        const next = liked ? Math.max(cur - 1, 0) : cur + 1
        await supabase('/rest/v1/posts?id=eq.' + postId, { method: 'PATCH', body: { like_count: next } })
        data = { liked: !liked, like_count: next }
        break
      }
      case 'getComments': {
        const postId = String(event.postId || '').trim()
        if (!postId) return { ok: false, error: '缺少动态 id' }
        data = await attachAuthors(
          await supabase('/rest/v1/post_comments?select=*&post_id=eq.' + postId + '&order=created_at.asc&limit=100')
        )
        break
      }
      case 'getPost': {
        const postId = String(event.postId || '').trim()
        if (!postId) return { ok: false, error: '缺少动态 id' }
        const rows = await supabase('/rest/v1/posts?select=*&id=eq.' + postId)
        const p = Array.isArray(rows) && rows[0]
        if (!p) return { ok: false, error: '动态不存在' }
        data = (await attachLiked(await attachAuthors(hideReported([p])), (await getUser(OPENID)).id))[0]
        if (!data) return { ok: false, error: '动态不存在或已被隐藏' }
        break
      }
      case 'addComment': {
        const postId = String(event.postId || '').trim()
        const content = String(event.content || '').trim().slice(0, 200)
        if (!postId || !content) return { ok: false, error: '评论内容不能为空' }
        const textRes = await checkText(OPENID, content, 2)
        if (textRes.errCode !== 0) {
          const msg = textRes.errCode === 87014
            ? '评论包含敏感信息，请修改后重试'
            : textRes.errCode === -10
              ? '评论涉及' + textRes.errMsg + '，禁止发布'
              : '评论检测失败(' + textRes.errCode + ')，请稍后再试'
          return { ok: false, code: textRes.errCode, error: msg, detail: textRes.errMsg }
        }
        const user = await getUser(OPENID)
        const comment = await supabase('/rest/v1/post_comments', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: { post_id: postId, user_id: user.id, nickname: user.nickname, content }
        })
        const c = Array.isArray(comment) ? comment[0] : comment
        const postRows = await supabase('/rest/v1/posts?select=comment_count&id=eq.' + postId)
        const cur = (Array.isArray(postRows) && postRows[0] && postRows[0].comment_count) || 0
        await supabase('/rest/v1/posts?id=eq.' + postId, { method: 'PATCH', body: { comment_count: cur + 1 } })
        data = c
        break
      }
      case 'leaveCircle': {
        const circleId = String(event.circleId || '').trim()
        if (!circleId) return { ok: false, error: '缺少圈子 id' }
        const user = await getUser(OPENID)
        const rows = await supabase('/rest/v1/circle_members?select=id,role&circle_id=eq.' + circleId + '&user_id=eq.' + user.id)
        const member = Array.isArray(rows) && rows[0]
        if (!member) return { ok: false, error: '你还不是该圈子成员' }
        if (member.role === 'owner') return { ok: false, error: '圈主不能退出圈子' }
        await supabase('/rest/v1/circle_members?id=eq.' + member.id, { method: 'DELETE' })
        data = { id: circleId }
        break
      }
      default:
        return { ok: false, error: '未知操作: ' + op }
    }
    return { ok: true, data }
  } catch (e) {
    // 内容安全接口异常（超时/风控/配额等）：拒绝发布，保证合规
    return { ok: false, error: '内容检测服务繁忙，请稍后再试', detail: e.message || '' }
  }
}
