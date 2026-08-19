const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const FIXED_USER_ID = '00000000-0000-0000-0000-000000000000'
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
  if (res.status === 204) return null
  return res.json()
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
  if (!OPENID || !op) return { ok: false, error: '参数不完整' }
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
      case 'createPet':
        data = await firstRow(await supabase('/rest/v1/pets', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: { ...(event.input || {}), user_id: userId }
        }))
        break
      case 'updatePet':
        data = await firstRow(await supabase('/rest/v1/pets?id=eq.' + event.id, {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: event.input || {}
        }))
        break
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
          body: {
            pet_id: event.petId,
            user_id: userId,
            type: event.type || '其他',
            name: String(event.name || '').trim().slice(0, 30),
            last_date: event.lastDate,
            period_days: Number(event.periodDays) || 30
          }
        }))
        break
      case 'deleteReminder': {
        const rows = await supabase('/rest/v1/reminders?select=id&id=eq.' + event.id + '&user_id=eq.' + userId)
        if (!(Array.isArray(rows) && rows.length > 0)) return { ok: false, error: '提醒不存在' }
        await supabase('/rest/v1/reminders?id=eq.' + event.id, { method: 'DELETE' })
        data = { id: event.id }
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
    return { ok: false, error: e.message || '数据服务异常' }
  }
}
