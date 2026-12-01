import Taro from '@tarojs/taro'
import { request } from './request'
import { isGuest, currentUserId } from './auth'

const cloudCall = async (name, data) => {
  const res = await Taro.cloud.callFunction({ name, data })
  const r = res && res.result
  if (!r || r.ok === false) {
    const detail = (r && r.detail) ? ('（' + r.detail + '）') : ''
    throw new Error(((r && r.error) || '云函数调用失败') + detail)
  }
  return r.data
}

// 本地缓存秒开：5 分钟内优先返回缓存，后台刷新（对所有用户生效）
const CACHE_TTL = 300000
const cacheGet = async (key, fn) => {
  try {
    const cached = Taro.getStorageSync(key)
    if (cached && cached.t && Date.now() - cached.t < CACHE_TTL) return cached.v
  } catch (e) {}
  const v = await fn()
  try { Taro.setStorageSync(key, { t: Date.now(), v }) } catch (e) {}
  return v
}
const cacheClear = (...keys) => {
  try { keys.forEach((k) => Taro.removeStorageSync(k)) } catch (e) {}
}
// 强制刷新：清缓存后重新拉取并回写缓存
const cacheRefresh = async (key, fn) => {
  cacheClear(key)
  return cacheGet(key, fn)
}

const arr = (v) => (Array.isArray(v) ? v : [])
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})

const normalizePet = (p) => ({
  ...p,
  diseases: arr(p && p.diseases),
  personality: arr(p && p.personality),
  allergies: arr(p && p.allergies)
})

const normalizeHistory = (h) => ({
  ...h,
  food_names: arr(h && h.food_names),
  results: obj(h && h.results)
})

// 游客模式：匿名直连 Supabase REST（RLS 只开放固定 user_id）
const rest = {
  getPets: async () => ((await request('/rest/v1/pets?select=*&order=created_at.desc')) || []).map(normalizePet),
  getFoods: async () => (await request('/rest/v1/foods?select=*&order=name.asc')) || [],
  getHistory: async (petId, limit) => ((await request('/rest/v1/history?select=*&pet_id=eq.' + petId + '&order=checked_at.desc' + (limit ? '&limit=' + limit : ''))) || []).map(normalizeHistory),
  createPet: async (input) => {
    const d = await request({ url: '/rest/v1/pets', method: 'POST', data: { ...input, user_id: currentUserId() }, header: { Prefer: 'return=representation' } })
    return Array.isArray(d) ? d[0] : d
  },
  updatePet: async (id, input) => {
    const d = await request({ url: '/rest/v1/pets?id=eq.' + id, method: 'PATCH', data: input, header: { Prefer: 'return=representation' } })
    return Array.isArray(d) ? d[0] : d
  },
  updatePetAllergies: async (petId, allergies) => {
    const d = await request({
      url: '/rest/v1/pets?id=eq.' + petId,
      method: 'PATCH',
      data: { allergies: arr(allergies) },
      header: { Prefer: 'return=representation' }
    })
    return Array.isArray(d) ? d[0] : d
  },
  deletePet: async (id) => {
    await request({ url: '/rest/v1/pets?id=eq.' + id, method: 'DELETE' })
  },
  addHistory: async (petId, foodNames, results, kind) => {
    const d = await request({
      url: '/rest/v1/history',
      method: 'POST',
      data: { pet_id: petId, food_names: foodNames, results, user_id: currentUserId(), kind: kind || 'check' },
      header: { Prefer: 'return=representation' }
    })
    return Array.isArray(d) ? d[0] : d
  },
  getPosts: async () => (await request('/rest/v1/posts?select=*&order=created_at.desc&limit=50')) || [],
  // 游客模式：昵称/头像仅存本地
  updateProfile: async (input) => input
}

// 登录用户：云函数 data 代理（service role + 服务端取 user_id，客户端不传）
const cloudApi = {
  getPets: async () => ((await cloudCall('data', { op: 'getPets' })) || []).map(normalizePet),
  getFoods: () => cloudCall('data', { op: 'getFoods' }),
  getDashboard: () => cloudCall('data', { op: 'getDashboard' }),
  getHistory: async (petId, limit) => ((await cloudCall('data', { op: 'getHistory', petId, limit })) || []).map(normalizeHistory),
  createPet: (input) => cloudCall('data', { op: 'createPet', input }),
  updatePet: (id, input) => cloudCall('data', { op: 'updatePet', id, input }),
  deletePet: (id) => cloudCall('data', { op: 'deletePet', id }),
  addHistory: (petId, foodNames, results, kind) => cloudCall('data', { op: 'addHistory', petId, foodNames, results, kind: kind || 'check' }),
  updatePetAllergies: (petId, allergies) => cloudCall('data', { op: 'updatePetAllergies', petId, allergies }),
  updateProfile: (input) => cloudCall('data', { op: 'updateProfile', input }),
  getPosts: () => cloudCall('content-check', { op: 'getPosts' }),
  createPost: (content, imageUrl, circleId) => cloudCall('content-check', { op: 'createPost', content, imageUrl, circleId }),
  deletePost: (postId) => cloudCall('content-check', { op: 'deletePost', postId }),
  reportPost: (postId, reason) => cloudCall('content-check', { op: 'reportPost', postId, reason }),
  createCircle: (name) => cloudCall('content-check', { op: 'createCircle', name }),
  joinCircle: (inviteCode) => cloudCall('content-check', { op: 'joinCircle', inviteCode }),
  getMyCircles: () => cloudCall('content-check', { op: 'getMyCircles' }),
  getCirclePosts: (circleId) => cloudCall('content-check', { op: 'getCirclePosts', circleId }),
  leaveCircle: (circleId) => cloudCall('content-check', { op: 'leaveCircle', circleId }),
  getPostsByTag: (tag) => cloudCall('content-check', { op: 'getPostsByTag', tag }),
  getHotTags: () => cloudCall('content-check', { op: 'getHotTags' }),
  toggleLike: (postId) => cloudCall('content-check', { op: 'toggleLike', postId }),
  getComments: (postId) => cloudCall('content-check', { op: 'getComments', postId }),
  addComment: (postId, content) => cloudCall('content-check', { op: 'addComment', postId, content }),
  getPost: (postId) => cloudCall('content-check', { op: 'getPost', postId }),
  getReminders: (petId) => cloudCall('data', { op: 'getReminders', petId }),
  addReminder: (petId, input) => cloudCall('data', { op: 'addReminder', petId, ...input }),
  completeReminder: (id, lastDate) => cloudCall('data', { op: 'completeReminder', id, lastDate }),
  setReminderNotify: (id, enabled) => cloudCall('data', { op: 'setReminderNotify', id, enabled }),
  deleteReminder: (id) => cloudCall('data', { op: 'deleteReminder', id }),
  getMilestones: (petId) => cloudCall('data', { op: 'getMilestones', petId }),
  addMilestone: (petId, input) => cloudCall('data', { op: 'addMilestone', petId, ...input }),
  updateMilestone: (id, input) => cloudCall('data', { op: 'updateMilestone', id, ...input }),
  deleteMilestone: (id) => cloudCall('data', { op: 'deleteMilestone', id })
}

const useCloud = () => !!Taro.cloud

export function getPets () { return cacheGet('cache.pets', () => (useCloud() ? cloudApi.getPets() : rest.getPets())) }
export function getFoods () { return cacheGet('cache.foods', () => (useCloud() ? cloudApi.getFoods() : rest.getFoods())) }
// 首页合并接口：云模式一次返回全部；游客模式返回 null，由页面走原有分散请求
export function getDashboard () {
  if (!useCloud()) return Promise.resolve(null)
  return cacheGet('cache.dashboard', () => cloudApi.getDashboard())
}
export function getHistory (petId, limit) { return cacheGet('cache.history.' + petId + (limit ? '.' + limit : ''), () => (useCloud() ? cloudApi.getHistory(petId, limit) : rest.getHistory(petId, limit))) }
export async function createPet (input) { const r = await (useCloud() ? cloudApi.createPet(input) : rest.createPet(input)); cacheClear('cache.pets', 'cache.dashboard'); return r }
export async function updatePet (id, input) { const r = await (useCloud() ? cloudApi.updatePet(id, input) : rest.updatePet(id, input)); cacheClear('cache.pets', 'cache.dashboard'); return r }
export async function deletePet (id) { const r = await (useCloud() ? cloudApi.deletePet(id) : rest.deletePet(id)); cacheClear('cache.pets', 'cache.dashboard'); return r }
export async function addHistory (petId, foodNames, results, kind) { const r = await (useCloud() ? cloudApi.addHistory(petId, foodNames, results, kind) : rest.addHistory(petId, foodNames, results, kind)); cacheClear('cache.history.' + petId, 'cache.dashboard'); return r }
export function updateProfile (input) { return useCloud() ? cloudApi.updateProfile(input) : rest.updateProfile(input) }
export function getPosts (force) {
  const fn = () => (useCloud() ? cloudApi.getPosts() : rest.getPosts())
  return force ? cacheRefresh('cache.posts', fn) : cacheGet('cache.posts', fn)
}
// 发布动态必须经过内容安全检测：只走云函数，禁止游客直连写库
export async function createPost (content, imageUrl, circleId) {
  const r = await cloudApi.createPost(content, imageUrl, circleId)
  cacheClear('cache.posts')
  if (circleId) cacheClear('cache.circle.' + circleId)
  return r
}
export async function deletePost (postId) {
  const r = await cloudApi.deletePost(postId)
  cacheClear('cache.posts')
  if (r && r.circle_id) cacheClear('cache.circle.' + r.circle_id)
  return r
}
export function reportPost (postId, reason) {
  return cloudApi.reportPost(postId, reason)
}
// 圈子相关全部走云函数（成员校验 + 内容安全），禁止游客直连
export async function createCircle (name) { const r = await cloudApi.createCircle(name); cacheClear('cache.circles'); return r }
export async function joinCircle (inviteCode) { const r = await cloudApi.joinCircle(inviteCode); cacheClear('cache.circles'); return r }
export function getMyCircles (force) {
  const fn = () => cloudApi.getMyCircles()
  return force ? cacheRefresh('cache.circles', fn) : cacheGet('cache.circles', fn)
}
export function getCirclePosts (circleId, force) {
  const key = 'cache.circle.' + circleId
  const fn = () => cloudApi.getCirclePosts(circleId)
  return force ? cacheRefresh(key, fn) : cacheGet(key, fn)
}
export async function leaveCircle (circleId) { const r = await cloudApi.leaveCircle(circleId); cacheClear('cache.circles'); return r }
export function getPostsByTag (tag, force) {
  const key = 'cache.topic.' + tag
  const fn = () => cloudApi.getPostsByTag(tag)
  return force ? cacheRefresh(key, fn) : cacheGet(key, fn)
}
export function getHotTags () { return cloudApi.getHotTags() }
export async function toggleLike (postId) { const r = await cloudApi.toggleLike(postId); cacheClear('cache.posts'); return r }
export function getComments (postId) { return cloudApi.getComments(postId) }
export async function addComment (postId, content) { const r = await cloudApi.addComment(postId, content); cacheClear('cache.posts'); return r }
export function getPost (postId) { return cloudApi.getPost(postId) }
export function getReminders (petId) { return useCloud() ? cloudApi.getReminders(petId) : Promise.resolve([]) }
export async function addReminder (petId, input) { const r = await cloudApi.addReminder(petId, input); cacheClear('cache.dashboard'); return r }
export async function completeReminder (id, lastDate) {
  // 提醒只存在于云端（游客模式没有提醒），游客下静默返回 null
  if (!useCloud()) return null
  const r = await cloudApi.completeReminder(id, lastDate)
  cacheClear('cache.dashboard')
  return r
}
export async function deleteReminder (id) { const r = await cloudApi.deleteReminder(id); cacheClear('cache.dashboard'); return r }
// 订阅消息开关：用户同意/关闭订阅后回写 reminders.notify_enabled（游客模式没有提醒，静默返回 null）
export async function setReminderNotify (id, enabled) {
  if (!useCloud()) return null
  const r = await cloudApi.setReminderNotify(id, !!enabled)
  cacheClear('cache.dashboard')
  return r
}
// 专属忌口：写回 pets.allergies（数组），返回更新后的 pet
export async function updatePetAllergies (petId, allergies) {
  const list = Array.isArray(allergies) ? allergies : []
  const r = await (useCloud() ? cloudApi.updatePetAllergies(petId, list) : rest.updatePetAllergies(petId, list))
  cacheClear('cache.pets', 'cache.dashboard')
  return r
}
export function getMilestones (petId) { return cacheGet('cache.milestones.' + petId, () => cloudApi.getMilestones(petId)) }
export async function addMilestone (petId, input) { const r = await cloudApi.addMilestone(petId, input); cacheClear('cache.milestones.' + petId); return r }
export async function updateMilestone (id, input) { const r = await cloudApi.updateMilestone(id, input); if (r && r.pet_id) cacheClear('cache.milestones.' + r.pet_id); return r }
export async function deleteMilestone (id) { const r = await cloudApi.deleteMilestone(id); if (r && r.pet_id) cacheClear('cache.milestones.' + r.pet_id); return r }
