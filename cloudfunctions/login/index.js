const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const SUPABASE_URL = process.env.SUPABASE_URL
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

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
