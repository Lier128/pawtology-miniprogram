const CN_MOBILE_RE = /^1[3-9]\d{9}$/

export function isValidCnMobile (value) {
  return CN_MOBILE_RE.test(String(value ?? '').trim())
}

export function toE164 (value) {
  const v = String(value ?? '').trim()
  return isValidCnMobile(v) ? '+86' + v : null
}

export function maskPhone (value) {
  const v = String(value ?? '').trim().replace(/^\+86/, '')
  return v.length === 11 ? v.slice(0, 3) + '****' + v.slice(7) : v
}