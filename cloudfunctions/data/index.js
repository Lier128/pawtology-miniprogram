const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

// 云函数出口偶发 IPv6 不可达：优先 IPv4，避免 fetch failed
try { require('dns').setDefaultResultOrder('ipv4first') } catch (e) {}

const FIXED_USER_ID = '00000000-0000-0000-0000-000000000000'
const SUPABASE_URL = process.env.SUPABASE_URL
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

// 云函数默认跑在 UTC，产品的「今天」统一按北京时间（UTC+8）算，避免凌晨跨天
function todayStr () {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)
}

function isDateStr (s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
}

// allergies 是 jsonb 数组：只在「传了但不合法」时归零；没传就不动，避免误清空已有忌口
function withAllergies (input) {
  const body = { ...(input || {}) }
  if (body.allergies !== undefined) body.allergies = Array.isArray(body.allergies) ? body.allergies : []
  return body
}

// 新增提醒的请求体：notifyEnabled=true 时才写 notify_enabled 列（不传保持表默认 false，
// 旧客户端与 SQL 迁移执行前都安全）
function buildReminderBody (event, userId) {
  const body = {
    pet_id: event.petId,
    user_id: userId,
    type: event.type || '其他',
    name: String(event.name || '').trim().slice(0, 30),
    last_date: event.lastDate,
    period_days: Number(event.periodDays) || 30
  }
  if (event.notifyEnabled) body.notify_enabled = true
  return body
}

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
      console.log('[data] fetch attempt ' + attempt + ' failed: ' + (e && e.message) + ' cause=' + cause)
      if (attempt < 3) await new Promise((r) => setTimeout(r, 300 * attempt))
    }
  }
  throw lastErr
}

async function getUserId (openid) {
  const rows = await supabase('/rest/v1/wx_users?select=id&openid=eq.' + encodeURIComponent(openid))
  if (Array.isArray(rows) && rows[0] && rows[0].id) return rows[0].id
  // 当前为游客模式：未建 wx_users 时使用共享档案库（与线上 H5 一致）
  return FIXED_USER_ID
}

async function firstRow (res) {
  return Array.isArray(res) ? res[0] : res
}

// 昵称会展示在动态/评论作者栏，纳入内容安全检测（scene=1 资料）
async function checkNickname (openid, nickname) {
  try {
    const res = await cloud.openapi.security.msgSecCheck({
      openid,
      scene: 1,
      version: 2,
      content: nickname
    })
    const errCode = res.errCode || res.errcode || 0
    console.log('[data] msgSecCheck nickname errCode=' + errCode)
    return { errCode, errMsg: res.errMsg || res.errmsg || '' }
  } catch (e) {
    const ec = (e && (e.errCode || e.errcode)) || -1
    console.log('[data] msgSecCheck nickname error errCode=' + ec + ' msg=' + ((e && (e.errMsg || e.message)) || ''))
    return { errCode: ec, errMsg: (e && (e.errMsg || e.errmsg || e.message)) || '' }
  }
}

exports.main = async (event = {}) => {
  const { OPENID } = cloud.getWXContext()
  const op = event.op
  if (!op) return { ok: false, error: '参数不完整' }
  // 运维自检：无需 OPENID，验证云函数到 Supabase 的链路与各表连通性
  if (op === 'debugFoods' || op === 'debugSelfTest') {
    const checks = []
    const probe = async (name, path) => {
      const started = Date.now()
      try {
        const rows = await supabase(path)
        checks.push({ name, ok: true, count: Array.isArray(rows) ? rows.length : null, ms: Date.now() - started })
      } catch (e) {
        checks.push({ name, ok: false, ms: Date.now() - started, error: String((e && e.message) || e) })
      }
    }
    await probe('foods', '/rest/v1/foods?select=id')
    await probe('pets', '/rest/v1/pets?select=id&limit=5')
    await probe('posts', '/rest/v1/posts?select=id&limit=5')
    await probe('reminders', '/rest/v1/reminders?select=id&limit=5')
    await probe('milestones', '/rest/v1/milestones?select=id&limit=5')
    await probe('wx_users', '/rest/v1/wx_users?select=id&limit=1')
    return { ok: checks.every((c) => c.ok), debug: { supabaseUrl: SUPABASE_URL, checks } }
  }
  if (!OPENID) return { ok: false, error: '参数不完整' }
  console.log('[data] op=' + op + ' openid=' + String(OPENID).slice(0, 6) + '...')
  try {
    const userId = await getUserId(OPENID)
    if (!userId) return { ok: false, error: '未登录' }
    let data
    switch (op) {
      case 'getPets':
        data = await supabase('/rest/v1/pets?select=*&user_id=eq.' + userId + '&order=created_at.desc')
        break
      case 'getFoods':
        data = await supabase('/rest/v1/foods?select=*&order=name.asc')
        console.log('[data] getFoods rows=' + (Array.isArray(data) ? data.length : 'not-array'))
        break
      case 'getHistory':
        data = await supabase('/rest/v1/history?select=*&pet_id=eq.' + event.petId + '&order=checked_at.desc' + (event.limit ? '&limit=' + event.limit : ''))
        break
      case 'getDashboard': {
        // 首页合并接口：一次返回宠物、食物库、每只宠物的最近记录与健康提醒
        const pets = await supabase('/rest/v1/pets?select=*&user_id=eq.' + userId + '&order=created_at.desc')
        const foods = await supabase('/rest/v1/foods?select=*&order=name.asc')
        const historyMap = {}
        const remindersMap = {}
        await Promise.all((Array.isArray(pets) ? pets : []).map(async (p) => {
          historyMap[p.id] = await supabase('/rest/v1/history?select=*&pet_id=eq.' + p.id + '&order=checked_at.desc&limit=10').catch(() => [])
          remindersMap[p.id] = await supabase('/rest/v1/reminders?select=*&pet_id=eq.' + p.id + '&user_id=eq.' + userId + '&order=last_date.asc').catch(() => [])
        }))
        data = { pets: Array.isArray(pets) ? pets : [], foods: Array.isArray(foods) ? foods : [], historyMap, remindersMap }
        break
      }
      case 'createPet': {
        // 透传 allergies（v1.2 专属忌口）：传了就带上，没传交给表默认值 '[]'，
        // 这样在 SQL 迁移执行前，旧客户端仍能正常建档
        data = await firstRow(await supabase('/rest/v1/pets', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: { ...withAllergies(event.input), user_id: userId }
        }))
        break
      }
      case 'updatePet':
        data = await firstRow(await supabase('/rest/v1/pets?id=eq.' + event.id, {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: withAllergies(event.input)
        }))
        break
      case 'updatePetAllergies': {
        const allergies = Array.isArray(event.allergies)
          ? event.allergies.map((x) => String(x == null ? '' : x).trim()).filter(Boolean).slice(0, 20)
          : []
        data = await firstRow(await supabase('/rest/v1/pets?id=eq.' + event.petId + '&user_id=eq.' + userId, {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: { allergies }
        }))
        if (!data) return { ok: false, error: '宠物不存在' }
        break
      }
      case 'deletePet':
        await supabase('/rest/v1/pets?id=eq.' + event.id, { method: 'DELETE' })
        data = { id: event.id }
        break
      case 'addHistory':
        data = await firstRow(await supabase('/rest/v1/history', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: {
            pet_id: event.petId,
            food_names: event.foodNames || [],
            results: event.results || {},
            user_id: userId,
            kind: event.kind || 'check'
          }
        }))
        break
      case 'updateProfile':
        {
          const input = event.input || {}
          if (typeof input.nickname === 'string' && input.nickname.trim()) {
            const nr = await checkNickname(OPENID, input.nickname.trim().slice(0, 30))
            if (nr.errCode === 87014) {
              return { ok: false, error: '昵称包含敏感信息，请修改后重试', detail: nr.errMsg }
            }
            // 接口异常不阻断资料更新，避免登录/改名流程被误伤
          }
          data = await firstRow(await supabase('/rest/v1/wx_users?id=eq.' + userId, {
            method: 'PATCH',
            headers: { Prefer: 'return=representation' },
            body: input
          }))
        }
        break
      case 'getReminders':
        data = await supabase('/rest/v1/reminders?select=*&pet_id=eq.' + event.petId + '&user_id=eq.' + userId + '&order=last_date.asc')
        break
      case 'addReminder':
        data = await firstRow(await supabase('/rest/v1/reminders', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: buildReminderBody(event, userId)
        }))
        break
      case 'deleteReminder': {
        const rows = await supabase('/rest/v1/reminders?select=id&id=eq.' + event.id + '&user_id=eq.' + userId)
        if (!(Array.isArray(rows) && rows.length > 0)) return { ok: false, error: '提醒不存在' }
        await supabase('/rest/v1/reminders?id=eq.' + event.id, { method: 'DELETE' })
        data = { id: event.id }
        break
      }
      case 'completeReminder': {
        // 一键打卡：把 last_date 推到今天（客户端传合法 YYYY-MM-DD 时以客户端为准，保证 UI 与库一致）
        const lastDate = isDateStr(event.lastDate) ? event.lastDate : todayStr()
        const rows = await supabase('/rest/v1/reminders?select=id&id=eq.' + event.id + '&user_id=eq.' + userId)
        if (!(Array.isArray(rows) && rows.length > 0)) return { ok: false, error: '提醒不存在' }
        data = await firstRow(await supabase('/rest/v1/reminders?id=eq.' + event.id, {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: { last_date: lastDate }
        }))
        break
      }
      case 'setReminderNotify': {
        // 用户同意/关闭订阅消息后回写：关掉时顺手清掉上次推送时间，
        // 之后重新开启不会被「今天已推过」挡住
        const enabled = !!event.enabled
        const rows = await supabase('/rest/v1/reminders?select=id&id=eq.' + event.id + '&user_id=eq.' + userId)
        if (!(Array.isArray(rows) && rows.length > 0)) return { ok: false, error: '提醒不存在' }
        const body = { notify_enabled: enabled }
        if (!enabled) body.last_notified_at = null
        data = await firstRow(await supabase('/rest/v1/reminders?id=eq.' + event.id, {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body
        }))
        break
      }
      case 'getMilestones':
        data = await supabase('/rest/v1/milestones?select=*&pet_id=eq.' + event.petId + '&user_id=eq.' + userId + '&order=event_date.desc')
        break
      case 'addMilestone':
        data = await firstRow(await supabase('/rest/v1/milestones', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: {
            pet_id: event.petId,
            user_id: userId,
            title: String(event.title || '').trim().slice(0, 40),
            content: String(event.content || '').trim().slice(0, 500) || null,
            image_url: event.imageUrl || null,
            event_date: event.eventDate
          }
        }))
        break
      case 'updateMilestone': {
        const rows = await supabase('/rest/v1/milestones?select=id&id=eq.' + event.id + '&user_id=eq.' + userId)
        if (!(Array.isArray(rows) && rows.length > 0)) return { ok: false, error: '大事不存在' }
        const body = {}
        if (event.title !== undefined) body.title = String(event.title).trim().slice(0, 40)
        if (event.content !== undefined) body.content = String(event.content).trim().slice(0, 500) || null
        if (event.imageUrl !== undefined) body.image_url = event.imageUrl || null
        if (event.eventDate !== undefined) body.event_date = event.eventDate
        data = await firstRow(await supabase('/rest/v1/milestones?id=eq.' + event.id, {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body
        }))
        break
      }
      case 'deleteMilestone': {
        const rows = await supabase('/rest/v1/milestones?select=id,pet_id&id=eq.' + event.id + '&user_id=eq.' + userId)
        if (!(Array.isArray(rows) && rows.length > 0)) return { ok: false, error: '大事不存在' }
        await supabase('/rest/v1/milestones?id=eq.' + event.id, { method: 'DELETE' })
        data = { id: event.id, pet_id: rows[0].pet_id }
        break
      }
      default:
        return { ok: false, error: '未知操作: ' + op }
    }
    return { ok: true, data }
  } catch (e) {
    console.log('[data] ERROR op=' + op + ' msg=' + (e && e.message))
    return { ok: false, error: e.message || '数据服务异常' }
  }
}
