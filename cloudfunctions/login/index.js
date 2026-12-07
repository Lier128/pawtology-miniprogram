const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

// 云函数出口偶发 IPv6 不可达：优先 IPv4，避免 fetch failed
try { require('dns').setDefaultResultOrder('ipv4first') } catch (e) {}

const SUPABASE_URL = process.env.SUPABASE_URL
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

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
      // PATCH 命中 update 时 PostgREST 返回 204 + 空 body，不能直接 res.json()
      if (res.status === 204) return null
      const raw = await res.text()
      if (!raw) return null
      try { return JSON.parse(raw) } catch (e) { return null }
    } catch (e) {
      lastErr = e
      if (String(e && e.message).indexOf('DB HTTP') === 0) throw e
      const cause = e && e.cause ? (e.cause.code || e.cause.message || '') : ''
      console.log('[login] fetch attempt ' + attempt + ' failed: ' + (e && e.message) + ' cause=' + cause)
      if (attempt < 3) await new Promise((r) => setTimeout(r, 300 * attempt))
    }
  }
  throw lastErr
}

exports.main = async () => {
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) return { ok: false, error: 'no openid' }
  try {
    const rows = await supabase('/rest/v1/wx_users?select=*&openid=eq.' + encodeURIComponent(OPENID))
    const existing = Array.isArray(rows) && rows[0]
    let user = existing
    if (!user) {
      const created = await supabase('/rest/v1/wx_users', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: { openid: OPENID, nickname: '毛孩子家长' }
      })
      user = Array.isArray(created) && created[0]
      if (!user) throw new Error('创建用户失败')
    } else {
      await supabase('/rest/v1/wx_users?id=eq.' + user.id, {
        method: 'PATCH',
        body: { last_login_at: new Date().toISOString() }
      })
    }
    return {
      ok: true,
      data: { user_id: user.id, nickname: user.nickname || '毛孩子家长', avatar_url: user.avatar_url || '', isNew: !existing }
    }
  } catch (e) {
    return { ok: false, error: e.message || '登录失败' }
  }
}
