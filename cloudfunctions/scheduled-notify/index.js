const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

// 云函数出口偶发 IPv6 不可达：优先 IPv4，避免 fetch failed
try { require('dns').setDefaultResultOrder('ipv4first') } catch (e) {}

// ------------------------------------------------------------------ 配置
const SUPABASE_URL = process.env.SUPABASE_URL
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const REMIND_TMPL_ID = process.env.REMIND_TMPL_ID || ''
const GUEST_USER_ID = '00000000-0000-0000-0000-000000000000'

// 订阅消息模板字段：不同模板的字段名不一样（thing1 / time2 / date1 …）。
// 部署时若公众平台上的模板字段与默认不同，只改这三个环境变量即可，不用改代码；
// 值填 'none' 表示该模板没有这个字段，发送时会跳过。
const TMPL_KEY_ITEM = process.env.REMIND_TMPL_KEY_ITEM || 'thing1'
const TMPL_KEY_TIME = process.env.REMIND_TMPL_KEY_TIME || 'time2'
const TMPL_KEY_NOTE = process.env.REMIND_TMPL_KEY_NOTE || 'thing3'

// 未来 N 天内（含当天）到期才提醒
const NOTIFY_WINDOW_DAYS = 3
const DAY_MS = 24 * 3600 * 1000
const MAX_REMINDERS = 500

// ------------------------------------------------------------------ Supabase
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
      const raw = await res.text()
      if (!raw) return null
      try { return JSON.parse(raw) } catch (e) { return null }
    } catch (e) {
      lastErr = e
      if (String(e && e.message).indexOf('DB HTTP') === 0) throw e
      const cause = e && e.cause ? (e.cause.code || e.cause.message || '') : ''
      console.log('[notify] fetch attempt ' + attempt + ' failed: ' + (e && e.message) + ' cause=' + cause)
      if (attempt < 3) await new Promise((r) => setTimeout(r, 300 * attempt))
    }
  }
  throw lastErr
}

// 按 id 批量取（PostgREST 的 in.() 会拼进 URL，按 100 个一组避免 URL 过长）
async function fetchByIds (table, select, ids) {
  const rows = []
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100)
    const part = await supabase('/rest/v1/' + table + '?select=' + select + '&id=in.(' + chunk.join(',') + ')')
    if (Array.isArray(part)) rows.push(...part)
  }
  return rows
}

// ------------------------------------------------------------------ 日期（统一按北京时间 UTC+8）
function todayStr () {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)
}

function isDateStr (s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
}

// timestamptz → 北京时间 YYYY-MM-DD（用于判断「今天是否已推送过」）
function dateStrOf (iso) {
  const t = Date.parse(iso)
  if (isNaN(t)) return ''
  return new Date(t + 8 * 3600 * 1000).toISOString().slice(0, 10)
}

function addDays (dateStr, days) {
  const t = Date.parse(dateStr + 'T00:00:00Z')
  if (isNaN(t)) return ''
  return new Date(t + days * DAY_MS).toISOString().slice(0, 10)
}

function diffDays (fromStr, toStr) {
  const a = Date.parse(fromStr + 'T00:00:00Z')
  const b = Date.parse(toStr + 'T00:00:00Z')
  if (isNaN(a) || isNaN(b)) return NaN
  return Math.round((b - a) / DAY_MS)
}

function fmtCnDate (dateStr) {
  const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return String(dateStr || '')
  return m[1] + '年' + Number(m[2]) + '月' + Number(m[3]) + '日'
}

// ------------------------------------------------------------------ 订阅消息内容
function buildTmplData (petName, reminder, dueDate) {
  const data = {}
  const subject = String(((petName ? petName + ' · ' : '') + (reminder.name || reminder.type || '提醒'))).slice(0, 20)
  if (TMPL_KEY_ITEM !== 'none') data[TMPL_KEY_ITEM] = { value: subject }
  if (TMPL_KEY_TIME !== 'none') data[TMPL_KEY_TIME] = { value: fmtCnDate(dueDate) }
  if (TMPL_KEY_NOTE !== 'none') data[TMPL_KEY_NOTE] = { value: String('该带它去' + (reminder.type || '') + '了，别拖到过期').slice(0, 20) }
  return data
}

// 推送审计流水：best-effort，同 (reminder_id, notify_date) 已有记录就跳过（唯一索引兜底），
// 失败只记日志，不影响发送主流程与返回值
async function recordNotification (candidate, notifyDate) {
  try {
    const rows = await supabase(
      '/rest/v1/reminder_notifications?select=id&reminder_id=eq.' + candidate.id + '&notify_date=eq.' + notifyDate + '&limit=1'
    )
    if (Array.isArray(rows) && rows.length > 0) return
    await supabase('/rest/v1/reminder_notifications', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: {
        user_openid: candidate.openid,
        reminder_id: candidate.id,
        notify_date: notifyDate,
        sent: true
      }
    })
  } catch (e) {
    console.log('[notify] audit skipped reminder=' + candidate.id + ' msg=' + ((e && e.message) || ''))
  }
}

// ------------------------------------------------------------------ main
exports.main = async (event = {}) => {
  const dryRun = !!event.dryRun
  const today = isDateStr(event.today) ? event.today : todayStr()
  if (!REMIND_TMPL_ID && !dryRun) {
    return {
      ok: true,
      skipped: true,
      reason: 'REMIND_TMPL_ID 未配置（在云函数环境变量里填订阅消息模板 ID 后重试）',
      today
    }
  }
  if (!SUPABASE_URL || !SERVICE_KEY) {
    return { ok: false, error: 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 未配置' }
  }

  try {
    // 1) 所有开启推送的提醒
    const rows = await supabase('/rest/v1/reminders?select=*&notify_enabled=eq.true&limit=' + MAX_REMINDERS)
    const reminders = Array.isArray(rows) ? rows : []

    // 2) 批次取宠物名与 openid（reminders 只存 user_id，openid 在 wx_users 表）
    const petIds = [...new Set(reminders.map((r) => r.pet_id).filter(Boolean))]
    const userIds = [...new Set(reminders.map((r) => r.user_id).filter((id) => id && id !== GUEST_USER_ID))]
    const petNameMap = {}
    if (petIds.length > 0) {
      const pets = await fetchByIds('pets', 'id,name', petIds)
      for (const p of pets) petNameMap[p.id] = p.name || ''
    }
    const openidMap = {}
    if (userIds.length > 0) {
      const users = await fetchByIds('wx_users', 'id,openid', userIds)
      for (const u of users) {
        if (u && u.id && u.openid) openidMap[u.id] = u.openid
      }
    }

    // 3) 筛出「未来 3 天内及当日到期 + 今天还没推过」的记录
    const candidates = []
    let skippedNoOpenid = 0
    let skippedNotifiedToday = 0
    let skippedOutOfWindow = 0
    for (const r of reminders) {
      const lastDate = String(r.last_date == null ? '' : r.last_date).slice(0, 10)
      const periodDays = Number(r.period_days) || 0
      if (!isDateStr(lastDate) || periodDays <= 0) {
        skippedOutOfWindow++
        continue
      }
      const dueDate = addDays(lastDate, periodDays)
      const daysLeft = diffDays(today, dueDate)
      // 只提醒「今天到期」到「未来 3 天内」，已过期的历史记录不在这里轰炸
      if (!(daysLeft >= 0 && daysLeft <= NOTIFY_WINDOW_DAYS)) {
        skippedOutOfWindow++
        continue
      }
      const lastNotified = dateStrOf(r.last_notified_at)
      if (lastNotified && lastNotified === today) {
        skippedNotifiedToday++
        continue
      }
      const openid = openidMap[r.user_id]
      if (!openid) {
        // 游客（共享档案库 user_id）或没建过 wx_users 的用户，没有 openid，推不了
        skippedNoOpenid++
        continue
      }
      candidates.push({
        id: r.id,
        user_id: r.user_id,
        openid,
        pet_id: r.pet_id,
        petName: petNameMap[r.pet_id] || '',
        name: r.name || '',
        type: r.type || '',
        dueDate,
        daysLeft
      })
    }

    const base = {
      ok: true,
      today,
      windowDays: NOTIFY_WINDOW_DAYS,
      scanned: reminders.length,
      due: candidates.length,
      skippedNoOpenid,
      skippedNotifiedToday,
      skippedOutOfWindow
    }

    // 手动测试：只看待推列表，不真发
    if (dryRun) return { ...base, dryRun: true, candidates }

    // 4) 逐条发送；单条失败不影响其它条
    const results = []
    for (const c of candidates) {
      try {
        await cloud.openapi.subscribeMessage.send({
          touser: c.openid,
          page: 'pages/history/index?id=' + c.pet_id,
          lang: 'zh_CN',
          miniprogramState: process.env.MINIPROGRAM_STATE || 'formal',
          templateId: REMIND_TMPL_ID,
          data: buildTmplData(c.petName, c, c.dueDate)
        })
        await supabase('/rest/v1/reminders?id=eq.' + c.id, {
          method: 'PATCH',
          body: { last_notified_at: new Date().toISOString() }
        })
        results.push({ id: c.id, ok: true })
        console.log('[notify] sent reminder=' + c.id + ' user=' + String(c.user_id).slice(0, 6) + '...')
        await recordNotification(c, today)
      } catch (e) {
        const errCode = (e && (e.errCode || e.errcode)) || ''
        console.log('[notify] send failed reminder=' + c.id + ' errCode=' + errCode + ' msg=' + ((e && (e.errMsg || e.message)) || ''))
        results.push({ id: c.id, ok: false, errCode, error: (e && (e.errMsg || e.message)) || 'send failed' })
      }
    }

    return {
      ...base,
      sent: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      results
    }
  } catch (e) {
    console.log('[notify] ERROR ' + (e && e.message))
    return { ok: false, error: (e && e.message) || 'internal error' }
  }
}
